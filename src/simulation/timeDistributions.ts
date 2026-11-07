import { sampleLogNormal } from './math';

export interface TimeSignalEvaluationMetrics {
  totalMCQEvaluated: number;
  trueGuesses: number;
  flaggedGuesses: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  f1Score: number;
}

export interface SyntheticResponseTime {
  timeTakenSeconds: number;
  isTrueGuess: boolean;
  isTrueStruggle: boolean;
}

/**
 * Samples response time with realistic overlapping distributions:
 * 1. Per-student speed multiplier (fast readers vs slow deliberate readers)
 * 2. Honest answers with log-normal heavy tails
 * 3. Fast honest answers (mastery speed)
 * 4. Fast wild guesses (< 4 seconds)
 * 5. Slow stuck guesses (spent 30s before guessing randomly)
 */
export function sampleSyntheticResponseTime(
  prng: () => number,
  studentSpeedMultiplier: number,
  questionDifficulty: number,
  studentAbility: number,
  avgAnswerTime: number = 35
): SyntheticResponseTime {
  const thetaDiff = questionDifficulty - studentAbility;
  // Probability of guessing increases when item is far above student ability
  const guessProbability = Math.max(0.05, Math.min(0.40, 0.15 + (thetaDiff / 800.0) * 0.20));

  const isGuess = prng() < guessProbability;

  if (isGuess) {
    // 70% of guesses are fast impulse guesses (1 to 6s), 30% are slow stuck guesses (25 to 50s)
    const isFastGuess = prng() < 0.70;
    const timeTaken = isFastGuess
      ? Math.max(1, Math.round(1 + prng() * 5)) // 1 to 6s
      : Math.max(20, Math.round(25 + prng() * 25)); // 25 to 50s

    return {
      timeTakenSeconds: timeTaken,
      isTrueGuess: true,
      isTrueStruggle: timeTaken > 45,
    };
  }

  // Honest attempt: log-normal around question baseline scaled by student speed
  const medianTime = Math.max(15, avgAnswerTime * studentSpeedMultiplier);
  const sampleTime = sampleLogNormal(prng, Math.log(medianTime), 0.35);
  const finalTime = Math.max(3, Math.round(sampleTime));

  return {
    timeTakenSeconds: finalTime,
    isTrueGuess: false,
    isTrueStruggle: finalTime > (medianTime * 2.0),
  };
}

export function evaluateGuessAccuracy(
  observations: Array<{ flaggedGuess: boolean; trueGuess: boolean }>
): TimeSignalEvaluationMetrics {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const obs of observations) {
    if (obs.flaggedGuess && obs.trueGuess) tp++;
    else if (obs.flaggedGuess && !obs.trueGuess) fp++;
    else if (!obs.flaggedGuess && obs.trueGuess) fn++;
    else tn++;
  }

  const precision = (tp + fp) > 0 ? tp / (tp + fp) : 0;
  const recall = (tp + fn) > 0 ? tp / (tp + fn) : 0;
  const f1Score = (precision + recall) > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    totalMCQEvaluated: observations.length,
    trueGuesses: tp + fn,
    flaggedGuesses: tp + fp,
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    precision: Math.round(precision * 1000) / 1000,
    recall: Math.round(recall * 1000) / 1000,
    f1Score: Math.round(f1Score * 1000) / 1000,
  };
}

