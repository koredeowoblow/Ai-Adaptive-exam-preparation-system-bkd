/**
 * Type definitions for In-Process TypeScript ML Engine
 */

export interface StudentFeatureVector {
  eloDelta: number;             // (studentElo - questionElo) / 400
  logTopicAttempts: number;     // ln(1 + topicAttempts)
  recentTopicAccuracy: number;  // Accuracy over last 5 attempts in topic [0, 1]
  sessionProgress: number;      // Current item position / total session items [0, 1]
  missStreak: number;           // Consecutive misses immediately prior [0, 5]
  leitnerDecay: number;         // Ebbinghaus memory decay [0, 1]
  timeComplexityRatio: number;  // avgAnswerTime / 30.0
}

export interface TrainingOptions {
  learningRate?: number;        // Default: 0.05
  l2Lambda?: number;            // L2 regularization strength, default: 0.01
  maxEpochs?: number;           // Default: 300
  tolerance?: number;           // Early stopping loss delta, default: 1e-5
  batchSize?: number;           // Default: 32
  verbose?: boolean;
}

export interface ModelMetrics {
  logLoss: number;
  accuracy: number;
  aucRoc: number;
  brierScore: number;
  sampleCount: number;
  positiveRate: number;
}

export interface SerializedModel {
  featureNames: string[];
  weights: number[];
  bias: number;
  trainingMetrics?: ModelMetrics;
  trainedAt: string;
}

