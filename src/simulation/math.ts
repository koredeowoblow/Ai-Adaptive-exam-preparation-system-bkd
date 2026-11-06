import { LearningModelType } from './types';

/**
 * Standard Box-Muller transform for sampling from N(mean, stdDev^2)
 * using an existing seedable PRNG returning U(0, 1).
 */
export function sampleNormal(prng: () => number, mean: number, stdDev: number): number {
  let u1 = prng();
  let u2 = prng();
  // Guard against log(0)
  while (u1 <= 1e-12) u1 = prng();
  while (u2 <= 1e-12) u2 = prng();

  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z0 * stdDev;
}

/**
 * LogNormal sampling: X = exp(mu + sigma * Z)
 */
export function sampleLogNormal(prng: () => number, meanLog: number, sdLog: number): number {
  const norm = sampleNormal(prng, meanLog, sdLog);
  return Math.exp(norm);
}

/**
 * 2-Parameter Logistic (2PL) response probability with guessing floor c
 * on the 400-point Elo scale:
 *
 * P(correct) = c + (1 - c) / (1 + 10^(-a * (theta - b) / 400))
 */
export function calculateResponseProbability(
  trueAbility: number,
  itemDifficulty: number,
  itemDiscrimination: number = 1.0,
  guessingFloor: number = 0.0
): number {
  const exponent = -itemDiscrimination * (trueAbility - itemDifficulty) / 400.0;
  // Guard against extreme exponent overflow/underflow
  const clampedExp = Math.max(-10, Math.min(10, exponent));
  const raschProb = 1.0 / (1.0 + Math.pow(10.0, clampedExp));
  const finalProb = guessingFloor + (1.0 - guessingFloor) * raschProb;
  return Math.max(0.001, Math.min(0.999, finalProb));
}

/**
 * Computes latent true ability learning gain Delta theta per attempt
 * under the 3 pre-registered learning models:
 *
 * 1. INDEPENDENT_DIFFICULTY: Constant gain regardless of question difficulty
 * 2. PEAK_50_PERCENT: Inverted-U gain peaking near P(success) = 0.50
 * 3. ZONE_PROXIMAL_DEV: Peak learning in ZPD near P(success) = 0.70
 */
export function calculateLearningGain(
  model: LearningModelType,
  probability: number,
  isCorrect: boolean,
  baseRate: number = 8.0
): number {
  const outcomeMultiplier = isCorrect ? 1.0 : 0.5;

  switch (model) {
    case 'INDEPENDENT_DIFFICULTY':
      return baseRate * outcomeMultiplier;

    case 'PEAK_50_PERCENT': {
      // 4 * P * (1 - P) equals 1.0 at P = 0.50 and decays smoothly to 0 at P=0 or P=1
      const bell = 4.0 * probability * (1.0 - probability);
      return baseRate * bell * outcomeMultiplier;
    }

    case 'ZONE_PROXIMAL_DEV': {
      // Gaussian tuning centered at P = 0.70 with bandwidth sigma = 0.20
      const diff = (probability - 0.70) / 0.20;
      const zpdFactor = Math.exp(-0.5 * diff * diff);
      return baseRate * zpdFactor * outcomeMultiplier;
    }

    default:
      return baseRate * outcomeMultiplier;
  }
}

