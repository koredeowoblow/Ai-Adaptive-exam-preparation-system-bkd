import { SelectionStrategyName } from '../config/adaptive.config';

export type LearningModelType =
  | 'INDEPENDENT_DIFFICULTY'
  | 'PEAK_50_PERCENT'
  | 'ZONE_PROXIMAL_DEV';

export interface SimulationItemMeta {
  questionId: string;
  topicId: string;
  difficulty: number;     // b_i
  discrimination: number; // a_i
  guessingFloor: number;  // c_i
}

export interface SimulationStudentState {
  studentId: string;
  seed: number | string;
  arm: SelectionStrategyName;
  learningModel: LearningModelType;
  trueAbilities: Map<string, number>;    // topicId -> current true theta
  initialAbilities: Map<string, number>; // topicId -> initial true theta
  startedAboveMastery: boolean;
  masteryReachedAtItem: number | null;
  itemsAnswered: number;
  totalCorrect: number;
  observedAccuracy: number;
  impliedAccuracySum: number;
  meanImpliedAccuracy: number;
  sessionsCompleted: number;
  chunksCompleted: number;
}

export interface SimulationScheduleConfig {
  sessionsPerWeek: number;
  itemsPerSession: number;
  itemsPerChunk: number;
  daysBetweenSessions: number;
}

export interface PilotConfig {
  totalTargetAnswers: number; // e.g. 20,000
  seeds: number[];            // e.g. [42001, 42002, ...]
  arms: SelectionStrategyName[];
  learningModel: LearningModelType;
  guessingFloor: number;      // 0.0 or 0.25
  learningRate: number;       // eta, e.g. 8.0
  masteryThreshold: number;   // e.g. 1150
  masteryTopicsFraction: number; // e.g. 1.0 (all topics)
  schedule: SimulationScheduleConfig;
  concurrency: number;        // e.g. 8 parallel student streams
}

export interface PilotMetrics {
  totalAnswers: number;
  durationMs: number;
  answersPerSecond: number;
  memoryUsageMb: {
    heapUsed: number;
    heapTotal: number;
    rss: number;
  };
  randomArmMasteryFraction: number;
  randomArmMedianItemsToMastery: number | null;
  perArmSummary: Record<string, {
    studentsCount: number;
    totalAnswers: number;
    masteryFraction: number;
    restrictedMeanTimeToMastery: number;
    medianItemsToMastery: number | null;
    leitnerReviewItemsServed: number;
    startedAboveMasteryCount: number;
    meanObservedAccuracy: number;
    meanImpliedAccuracy: number;
    meanTrueGain: number;
    ciTrueGain?: { mean: number; ciLower: number; ciUpper: number };
    kaplanMeierCurve?: any[];
  }>;
}

