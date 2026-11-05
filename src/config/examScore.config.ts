import { IGradeBand } from '../types/score.types';

export interface IExamScoreConfig {
  /**
   * Official LASUSTECH (NUC standard 6-band scale including E grade)
   */
  gradingBands: IGradeBand[];

  /**
   * Fallback reference Elo when a course question bank lacks questions
   */
  defaultRefElo: number;

  /**
   * Prior Elo assigned to students on unattempted topics
   */
  priorElo: number;

  /**
   * Minimum syllabus coverage ratio (0 to 1) required
   */
  minCoverageThreshold: number;

  /**
   * Minimum distinct topics required to be attempted (e.g. max(25% of topics, 2 distinct topics))
   */
  minDistinctTopicsThreshold: number;

  /**
   * Minimum questions attempted in a topic before that topic counts as "covered" toward syllabus coverage
   */
  minAttemptsPerCountedTopic: number;

  /**
   * Minimum total questions attempted across course required to produce a valid score
   */
  minQuestionAttemptsThreshold: number;

  /**
   * Confidence interval parameters (in marks, out of 100)
   */
  confidenceInterval: {
    baseMaxMargin: number;  // Initial maximum margin (e.g. ±20 marks)
    baseMinMargin: number;  // Irreducible minimum margin (e.g. ±3.5 marks)
    maxAllowedMargin: number; // Hard cap on confidence margin (e.g. 25 marks)
    coverageMultiplier: number; // Penalty weight for unattempted topics
  };

  /**
   * Exponential recency decay settings
   */
  recency: {
    halfLifeDays: number; // Attempts 21 days old have 50% relative weight
  };

  /**
   * Anti-cheat / Trust score penalty weighting
   */
  trustScore: {
    threshold: number;         // Trust scores below this (e.g. 80) get down-weighted
    lowTrustMultiplier: number; // Multiplier applied to questions from low-trust sessions
  };

  /**
   * Difficulty adjustment parameter
   * Adjusts topic Elo based on difficulty of questions attempted
   */
  difficultyAdjustmentWeight: number;

  /**
   * Course-specific topic weight overrides.
   * If a course code is listed here, its topics use these weights (auto-normalized to 1.0).
   * Otherwise, all topics in the course receive equal weight (1 / N).
   * Format: { [courseCode]: { [topicNameOrId]: relativeWeight } }
   */
  courseTopicWeights: Record<string, Record<string, number>>;
}

export const examScoreConfig: IExamScoreConfig = {
  gradingBands: [
    { minScore: 70, maxScore: 100, letter: 'A', gradePoint: 5.0, remark: 'Excellent' },
    { minScore: 60, maxScore: 69.99, letter: 'B', gradePoint: 4.0, remark: 'Very Good' },
    { minScore: 50, maxScore: 59.99, letter: 'C', gradePoint: 3.0, remark: 'Good' },
    { minScore: 45, maxScore: 49.99, letter: 'D', gradePoint: 2.0, remark: 'Fair' },
    { minScore: 40, maxScore: 44.99, letter: 'E', gradePoint: 1.0, remark: 'Pass' },
    { minScore: 0,  maxScore: 39.99, letter: 'F', gradePoint: 0.0, remark: 'Fail' },
  ],

  defaultRefElo: 1000,
  priorElo: 1000,
  minCoverageThreshold: 0.25, // 25% of topics
  minDistinctTopicsThreshold: 2, // At least 2 distinct topics
  minAttemptsPerCountedTopic: 3, // At least 3 questions answered in a topic to count as covered
  minQuestionAttemptsThreshold: 5, // At least 5 total questions across the course

  confidenceInterval: {
    baseMaxMargin: 20,
    baseMinMargin: 3.5,
    maxAllowedMargin: 25, // Strictly capped at ±25 marks
    coverageMultiplier: 1.5,
  },

  recency: {
    halfLifeDays: 21,
  },

  trustScore: {
    threshold: 80,
    lowTrustMultiplier: 0.5,
  },

  difficultyAdjustmentWeight: 0.15,

  courseTopicWeights: {},
};

/**
 * Resolves the LASUSTECH grade band for a numerical percentage score
 */
export function resolveGradeBand(score: number): IGradeBand {
  const clamped = Math.max(0, Math.min(100, score));
  const band = examScoreConfig.gradingBands.find(
    (b) => clamped >= b.minScore && clamped <= b.maxScore
  );
  return (
    band || {
      minScore: 0,
      maxScore: 39.99,
      letter: 'F',
      gradePoint: 0.0,
      remark: 'Fail',
    }
  );
}

/**
 * Resolves topic syllabus weights with course overrides or equal default
 */
export function getTopicWeights(
  courseCodeOrId?: string,
  topics?: Array<{ _id?: any; topicId?: any; name?: string }>
): Map<string, number> {
  const weightMap = new Map<string, number>();
  if (!topics || topics.length === 0) return weightMap;
  const n = topics.length;

  const courseOverrides = courseCodeOrId
    ? examScoreConfig.courseTopicWeights[courseCodeOrId]
    : undefined;

  if (courseOverrides && Object.keys(courseOverrides).length > 0) {
    let sum = 0;
    for (const topic of topics) {
      const idStr = ((topic as any)._id || (topic as any).topicId || topic).toString();
      const rawW = (topic.name && courseOverrides[topic.name]) || courseOverrides[idStr] || 1.0;
      sum += rawW;
    }
    for (const topic of topics) {
      const idStr = ((topic as any)._id || (topic as any).topicId || topic).toString();
      const rawW = (topic.name && courseOverrides[topic.name]) || courseOverrides[idStr] || 1.0;
      weightMap.set(idStr, sum > 0 ? rawW / sum : 1 / n);
    }
  } else {
    const equalWeight = 1 / n;
    for (const topic of topics) {
      const idStr = ((topic as any)._id || (topic as any).topicId || topic).toString();
      weightMap.set(idStr, equalWeight);
    }
  }
  return weightMap;
}
