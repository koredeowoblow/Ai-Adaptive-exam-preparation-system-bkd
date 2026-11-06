import { Types, Document } from 'mongoose';

export type GradeLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export interface IGradeBand {
  minScore: number;
  maxScore: number;
  letter: GradeLetter;
  gradePoint: number;
  remark: string;
}

export interface ITopicScoreDetail {
  topicId: string;
  topicName: string;
  weight: number;
  studentElo: number;
  refElo: number;
  predictedProbability: number; // P(correct)
  topicScore: number;          // 0 to 100
  confidence: number;          // 0 to 1
  uncertainty: number;         // 1 - confidence
  questionsAttempted: number;
  questionsCorrect: number;
}

export interface ISubjectScoreResult {
  courseId: string;
  courseTitle?: string;
  courseCode?: string;
  predictedScore: number | null;
  confidenceRange: {
    min: number;
    max: number;
    margin: number;
  } | null;
  gradeBand: IGradeBand | null;
  status: 'VALID' | 'INSUFFICIENT_DATA';
  coverage: number; // 0 to 1
  totalTopics: number;
  attemptedTopics: number;
  refElo: number;
  strongestTopics: Array<{ topicId: string; name: string; score: number }>;
  weakestTopics: Array<{ topicId: string; name: string; score: number }>;
  topicBreakdown: ITopicScoreDetail[];
  message?: string;
}

export interface IStudentOverallScoreResult {
  studentId: string;
  overallScore: number | null;
  confidenceRange: {
    min: number;
    max: number;
    margin: number;
  } | null;
  gradeBand: IGradeBand | null;
  status: 'VALID' | 'INSUFFICIENT_DATA';
  subjectScores: ISubjectScoreResult[];
  lastCalculatedAt: Date;
}

export interface IScoreSnapshotDocument extends Document {
  sessionId: Types.ObjectId;
  studentId: Types.ObjectId;
  courseId: Types.ObjectId;
  predictedScore: number;
  confidenceRange: {
    min: number;
    max: number;
    margin: number;
  };
  gradeBand: {
    letter: GradeLetter;
    gradePoint: number;
    remark: string;
  };
  status: 'VALID' | 'INSUFFICIENT_DATA';
  coverage: number;
  topicBreakdown: Array<{
    topicId: Types.ObjectId;
    topicName: string;
    weight: number;
    studentElo: number;
    predictedProbability: number;
    topicScore: number;
    confidence: number;
    questionsAttempted: number;
  }>;
  strongestTopics: string[];
  weakestTopics: string[];
  reconstructed?: boolean;
  isApproximate?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

