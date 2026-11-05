import { Types } from 'mongoose';
import { SelectionStrategyName } from '../config/adaptive.config';
export { SelectionStrategyName };

export type AdaptiveBucket =
  | 'optimal'
  | 'above'
  | 'explore'
  | 'confidence_builder'
  | 'leitner_review'
  | 'random';

export interface IAdaptiveDecisionLogEntry {
  sessionId?: string;
  studentId: string;
  courseId: string;
  questionId: string;
  topicId: string;
  strategy: SelectionStrategyName;
  bucket: AdaptiveBucket;
  studentElo: number;
  targetElo: number;
  questionElo: number;
  mode: 'quick' | 'mock' | 'diagnostic';
  flags: string[];
  reason: string;
  timestamp: Date;
}

export interface QuestionSelectionContext {
  studentId: string;
  courseId: string;
  allowedTotal: number;
  objectiveCount: number;
  theoryCount: number;
  questionType: 'MIXED' | 'OBJECTIVE_ONLY' | 'THEORY_ONLY';
  mode: 'quick' | 'mock' | 'diagnostic';
  ratings: Array<{
    topicId: string;
    eloRating: number;
    confidence: number;
    lastAttemptedAt: Date;
  }>;
  recentExcludedIds: string[];
  recentExcludedTexts: string[];
  random?: () => number; // Seedable PRNG
  consecutiveMisses?: number;
  sessionId?: string;
  dueReviewCards?: any[];
  recentTopicHistory?: string[];
  countdownMode?: 'learning' | 'revision' | 'mock_suggestion';
  examDate?: Date | null;
}

export interface SelectedQuestionResult {
  question: any;
  decisionLog: IAdaptiveDecisionLogEntry;
}

export interface IQuestionSelectionStrategy {
  readonly name: SelectionStrategyName;
  selectQuestions(ctx: QuestionSelectionContext): Promise<SelectedQuestionResult[]>;
}
