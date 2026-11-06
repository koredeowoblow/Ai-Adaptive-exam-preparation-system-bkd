import { Schema, model, Document, Types } from 'mongoose';
import { SelectionStrategyName, AdaptiveBucket } from '../types/adaptive.types';

export interface IAdaptiveDecisionLogDocument extends Document {
  sessionId?: Types.ObjectId;
  studentId: Types.ObjectId;
  courseId: Types.ObjectId;
  questionId: Types.ObjectId;
  topicId: Types.ObjectId;
  strategy: SelectionStrategyName;
  bucket: AdaptiveBucket;
  studentElo: number;
  targetElo: number;
  questionElo: number;
  mode: 'quick' | 'mock' | 'diagnostic';
  flags: string[];
  reason: string;
  timestamp: Date;
  createdAt: Date;
  updatedAt: Date;
}

export const AdaptiveDecisionLogSchema = new Schema<IAdaptiveDecisionLogDocument>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: 'PracticeSession', index: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    topicId: { type: Schema.Types.ObjectId, ref: 'Topic', required: true },
    strategy: {
      type: String,
      enum: ['random', 'baseline_elo', 'advanced_adaptive', 'oracle_p_target'],
      required: true,
    },
    bucket: {
      type: String,
      enum: ['optimal', 'above', 'explore', 'confidence_builder', 'leitner_review', 'random'],
      required: true,
    },
    studentElo: { type: Number, required: true },
    targetElo: { type: Number, required: true },
    questionElo: { type: Number, required: true },
    mode: {
      type: String,
      enum: ['quick', 'mock', 'diagnostic'],
      required: true,
    },
    flags: [{ type: String }],
    reason: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
);

AdaptiveDecisionLogSchema.index({ studentId: 1, createdAt: -1 });
AdaptiveDecisionLogSchema.index({ sessionId: 1, createdAt: 1 });

export const AdaptiveDecisionLog = model<IAdaptiveDecisionLogDocument>(
  'AdaptiveDecisionLog',
  AdaptiveDecisionLogSchema
);
