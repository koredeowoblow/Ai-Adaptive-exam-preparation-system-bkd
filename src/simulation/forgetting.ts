/**
 * Topic-Level Forgetting & Spaced Repetition Retention Model
 *
 * Implements:
 * 1. Exponential forgetting between study sessions toward baseline prior:
 *    theta(t + dt) = theta_prior + (theta(t) - theta_prior) * exp(-lambda * dt)
 * 2. Leitner review attenuation: topics with actively reviewed Leitner cards
 *    experience attenuated decay (forgetting rate reduced by up to 60%).
 * 3. 14-day delayed retention evaluation on a dedicated held-out question bank.
 */

export interface ForgettingConfig {
  decayPerDay: number;            // e.g. 0.015 (~1.5% decay of gained ability per day)
  leitnerDecayReduction: number;  // e.g. 0.50 (50% reduction in decay rate for reviewed topics)
  priorTheta: number;             // 1000
}

export const defaultForgettingConfig: ForgettingConfig = {
  decayPerDay: 0.015,
  leitnerDecayReduction: 0.50,
  priorTheta: 1000,
};

/**
 * Applies exponential decay to true latent ability over elapsed time dt (in days),
 * optionally attenuated if the topic was reinforced via spaced repetition review.
 */
export function applyTopicForgetting(
  currentTheta: number,
  daysElapsed: number,
  hasLeitnerReview: boolean,
  config: ForgettingConfig = defaultForgettingConfig
): number {
  if (daysElapsed <= 0) return currentTheta;

  const effectiveRate = hasLeitnerReview
    ? config.decayPerDay * (1.0 - config.leitnerDecayReduction)
    : config.decayPerDay;

  const retentionFactor = Math.exp(-effectiveRate * daysElapsed);
  const gainAbovePrior = currentTheta - config.priorTheta;

  if (gainAbovePrior <= 0) {
    return currentTheta; // No forgetting if at or below prior
  }

  return config.priorTheta + gainAbovePrior * retentionFactor;
}

