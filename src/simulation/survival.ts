/**
 * Survival Analysis & Non-Parametric Statistics for Adaptive Engine Simulation
 *
 * Implements:
 * 1. Kaplan-Meier estimator S(t) for time-to-mastery
 * 2. Restricted Mean Survival Time (RMST) with right-censoring at tau = itemBudget
 * 3. Bootstrap 95% Confidence Intervals (BCa / percentile) over student cohorts
 */

export interface StudentMasteryEvent {
  studentId: string;
  itemsAnswered: number;
  mastered: boolean;
  timeToMastery: number; // item number where mastery occurred, or tau if censored
}

export interface KaplanMeierPoint {
  time: number;
  survivalProbability: number; // S(t): fraction not yet mastered
  cumulativeMastery: number;    // F(t) = 1 - S(t): fraction mastered
  atRiskCount: number;
  eventCount: number;
}

export interface SurvivalMetrics {
  completionFraction: number;
  restrictedMeanTimeToMastery: number; // RMST(tau) in items
  tauHorizon: number;                  // Censoring horizon (e.g. 200 items)
  kaplanMeierCurve: KaplanMeierPoint[];
}

/**
 * Computes the Kaplan-Meier product-limit estimator and RMST(tau).
 */
export function computeKaplanMeier(
  events: StudentMasteryEvent[],
  tau: number = 200
): SurvivalMetrics {
  const n = events.length;
  if (n === 0) {
    return {
      completionFraction: 0,
      restrictedMeanTimeToMastery: tau,
      tauHorizon: tau,
      kaplanMeierCurve: [{ time: 0, survivalProbability: 1.0, cumulativeMastery: 0, atRiskCount: 0, eventCount: 0 }],
    };
  }

  // Cap observation time at tau
  const clampedEvents = events.map((e) => ({
    time: Math.min(tau, e.timeToMastery),
    mastered: e.mastered && e.timeToMastery <= tau,
  }));

  // Count completions
  const completedCount = clampedEvents.filter((e) => e.mastered).length;
  const completionFraction = Math.round((completedCount / n) * 1000) / 1000;

  // Group events by distinct time
  const timeMap = new Map<number, { events: number; censored: number }>();
  for (const e of clampedEvents) {
    if (!timeMap.has(e.time)) {
      timeMap.set(e.time, { events: 0, censored: 0 });
    }
    const entry = timeMap.get(e.time)!;
    if (e.mastered) {
      entry.events++;
    } else {
      entry.censored++;
    }
  }

  const distinctTimes = Array.from(timeMap.keys()).sort((a, b) => a - b);

  let currentS = 1.0;
  let atRisk = n;
  const kmCurve: KaplanMeierPoint[] = [
    { time: 0, survivalProbability: 1.0, cumulativeMastery: 0.0, atRisk: n, eventCount: 0 } as any,
  ];

  let rmstArea = 0.0;
  let prevTime = 0.0;

  for (const t of distinctTimes) {
    const { events: d_j, censored: c_j } = timeMap.get(t)!;

    // Add rectangle under S(t) from prevTime to t
    rmstArea += currentS * (t - prevTime);
    prevTime = t;

    if (atRisk > 0 && d_j > 0) {
      currentS = currentS * (1.0 - d_j / atRisk);
    }

    kmCurve.push({
      time: t,
      survivalProbability: Math.round(currentS * 10000) / 10000,
      cumulativeMastery: Math.round((1.0 - currentS) * 10000) / 10000,
      atRiskCount: atRisk,
      eventCount: d_j,
    });

    atRisk -= (d_j + c_j);
  }

  // Add remaining tail area from last event time up to tau
  if (prevTime < tau) {
    rmstArea += currentS * (tau - prevTime);
    kmCurve.push({
      time: tau,
      survivalProbability: Math.round(currentS * 10000) / 10000,
      cumulativeMastery: Math.round((1.0 - currentS) * 10000) / 10000,
      atRiskCount: atRisk,
      eventCount: 0,
    });
  }

  return {
    completionFraction,
    restrictedMeanTimeToMastery: Math.round(rmstArea * 10) / 10,
    tauHorizon: tau,
    kaplanMeierCurve: kmCurve,
  };
}

/**
 * Computes non-parametric 95% bootstrap confidence interval over student observations.
 */
export function computeBootstrapCI(
  values: number[],
  numResamples: number = 1000,
  prng: () => number = Math.random
): { mean: number; ciLower: number; ciUpper: number } {
  const n = values.length;
  if (n === 0) return { mean: 0, ciLower: 0, ciUpper: 0 };
  if (n === 1) return { mean: values[0], ciLower: values[0], ciUpper: values[0] };

  const originalMean = values.reduce((s, v) => s + v, 0) / n;
  const resampleMeans: number[] = [];

  for (let b = 0; b < numResamples; b++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(prng() * n);
      sum += values[idx];
    }
    resampleMeans.push(sum / n);
  }

  resampleMeans.sort((a, b) => a - b);
  const lowIdx = Math.floor(numResamples * 0.025);
  const highIdx = Math.floor(numResamples * 0.975);

  return {
    mean: Math.round(originalMean * 100) / 100,
    ciLower: Math.round(resampleMeans[lowIdx] * 100) / 100,
    ciUpper: Math.round(resampleMeans[highIdx] * 100) / 100,
  };
}

