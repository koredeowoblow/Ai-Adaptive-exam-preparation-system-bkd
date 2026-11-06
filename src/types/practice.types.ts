import { Document, Types } from 'mongoose';
import { SelectionStrategyName } from '../config/adaptive.config';

export type QuestionTypeMix = 'MIXED' | 'OBJECTIVE_ONLY' | 'THEORY_ONLY';

export interface ISubPartAnswer {
  partId: string;
  label?: string;
  writtenAnswer: string;
  score?: number; // 0-1
  marksAwarded?: number;
  maxMarks?: number;
  feedback?: string;
  rubricCriteriaMet?: string[];
  correct?: boolean;
}

export interface IPracticeAnswer {
  submissionId: string;
  questionId: Types.ObjectId;
  topicId: Types.ObjectId;
  difficulty: number;
  selectedAnswer?: string;
  writtenAnswer?: string; // For THEORY (combined or fallback)
  subPartAnswers?: ISubPartAnswer[]; // Structured multi-part answers
  correct?: boolean | null; // Optional, pending theory questions might not have it yet
  gradingStatus: 'PENDING' | 'GRADED' | 'FAILED' | 'SKIPPED';
  ratingApplied?: boolean;
  score?: number | null; // 0-1 score for theory questions
  feedback?: string; // AI grader feedback
  timeTaken?: number;
  answeredAt: Date;
  aiExplanation?: string;
  explanationStatus?: 'PENDING' | 'READY' | 'FAILED';
  flags?: string[];
  adaptiveDecision?: {
    strategy?: string;
    bucket?: string;
    targetElo?: number;
    reason?: string;
    flags?: string[];
  };
}

export type AntiCheatEventType = 
  | 'TAB_SWITCH' 
  | 'PASTE_DETECTED' 
  | 'FAST_ANSWER' 
  | 'DEVTOOLS_DETECTED' 
  | 'RIGHT_CLICK_BLOCKED' 
  | 'MULTIPLE_VOICES_DETECTED'
  | 'AI_PASTE_DETECTED'
  | 'UNNATURAL_TYPING_VELOCITY'
  | 'AI_HONEYPOT_TRIGGERED';

export interface IAntiCheatEvent {
  type: AntiCheatEventType;
  questionId?: Types.ObjectId;
  timestamp: Date;
  metadata?: any;
}

export interface IPracticeSession {
  studentId: Types.ObjectId;
  courseId: Types.ObjectId;
  startedAt: Date;
  endedAt?: Date;
  status: 'active' | 'PENDING_GRADING' | 'completed' | 'FAILED' | 'TERMINATED_BY_PROCTOR';
  currentQuestionId?: Types.ObjectId;
  currentQuestionStartedAt?: Date;
  questionsServed: IPracticeAnswer[];
  totalQuestions: number;
  questionsAnswered: number;
  correctAnswers: number;
  score: number | null;
  trustScore: number;
  antiCheatEvents: IAntiCheatEvent[];
  timeBudget?: number; // in seconds
  lateSubmission?: boolean;
  questionTypeMix?: QuestionTypeMix;
  mode?: 'quick' | 'mock' | 'diagnostic';
  strategy?: SelectionStrategyName;
  seed?: number | string;
  chunkSequence?: number;
  clampedMessage?: string; // Set when totalQuestions was clamped by the level cap
  isArchived?: boolean;
  archivedAt?: Date;
  isGradingPending?: boolean;
  gradingState?: string;
  proctorWarning?: string;
  proctorWarningAt?: Date;
  terminatedReason?: string;
}

export interface IPracticeSessionDocument extends IPracticeSession, Document {}

export interface StartSessionDTO {
  courseId: string;
  totalQuestions?: number;
  questionType?: QuestionTypeMix;
  mode?: 'quick' | 'mock' | 'diagnostic';
  strategy?: SelectionStrategyName;
  seed?: number | string;
}

export interface SubmitAnswerDTO {
  submissionId: string;
  questionId: string;
  selectedAnswer?: string;
  writtenAnswer?: string;
  subPartAnswers?: {
    partId: string;
    label?: string;
    writtenAnswer: string;
  }[];
  timeTaken?: number;
}

export interface SubmitBatchAnswersDTO {
  answers: {
    questionId: string;
    selectedAnswer?: string;
    writtenAnswer?: string;
    subPartAnswers?: {
      partId: string;
      label?: string;
      writtenAnswer: string;
    }[];
    timeTaken?: number;
  }[];
}

export interface LogAntiCheatEventDTO {
  events: {
    type: AntiCheatEventType;
    questionId?: string;
    timestamp: Date;
    metadata?: any;
  }[];
}
