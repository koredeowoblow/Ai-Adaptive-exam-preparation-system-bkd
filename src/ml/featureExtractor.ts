import { StudentFeatureVector } from './types';

export const FEATURE_NAMES = [
  'eloDelta',
  'logTopicAttempts',
  'recentTopicAccuracy',
  'sessionProgress',
  'missStreak',
  'leitnerDecay',
  'timeComplexityRatio',
];

export interface RawAttemptContext {
  studentElo: number;
  questionElo: number;
  topicAttempts: number;
  recentAnswers: boolean[];
  sessionItemIndex: number;
  totalSessionItems: number;
  missStreak: number;
  leitnerCard?: {
    lastReviewedAt?: Date;
    intervalDays?: number;
  };
  questionAvgAnswerTime?: number;
}

/**
 * Extracts normalized, numeric feature vector from raw attempt context.
 */
export function extractFeatures(ctx: RawAttemptContext): number[] {
  // 1. Elo Delta normalized by standard 400-point logistic scale
  const eloDelta = (ctx.studentElo - ctx.questionElo) / 400.0;

  // 2. Log-transformed practice volume
  const logTopicAttempts = Math.log(1.0 + Math.max(0, ctx.topicAttempts || 0));

  // 3. Recent topic accuracy (last 5 attempts)
  let recentTopicAccuracy = 0.5; // Neutral prior
  if (ctx.recentAnswers && ctx.recentAnswers.length > 0) {
    const window = ctx.recentAnswers.slice(-5);
    const correctCount = window.filter(Boolean).length;
    recentTopicAccuracy = correctCount / window.length;
  }

  // 4. Session progress [0, 1]
  const total = Math.max(1, ctx.totalSessionItems || 10);
  const sessionProgress = Math.min(1.0, Math.max(0.0, (ctx.sessionItemIndex || 0) / total));

  // 5. Consecutive miss streak capped at 5
  const missStreak = Math.min(5, Math.max(0, ctx.missStreak || 0));

  // 6. Leitner memory decay: 1 - exp(-t / S)
  let leitnerDecay = 0.0;
  if (ctx.leitnerCard && ctx.leitnerCard.lastReviewedAt) {
    const elapsedDays = Math.max(0, (Date.now() - new Date(ctx.leitnerCard.lastReviewedAt).getTime()) / (1000 * 86400));
    const stability = Math.max(1, ctx.leitnerCard.intervalDays || 1);
    leitnerDecay = 1.0 - Math.exp(-elapsedDays / stability);
  }

  // 7. Time complexity ratio against 30s benchmark
  const timeBenchmark = 30.0;
  const timeComplexityRatio = Math.min(3.0, Math.max(0.2, (ctx.questionAvgAnswerTime || timeBenchmark) / timeBenchmark));

  return [
    eloDelta,
    logTopicAttempts,
    recentTopicAccuracy,
    sessionProgress,
    missStreak,
    leitnerDecay,
    timeComplexityRatio,
  ];
}

