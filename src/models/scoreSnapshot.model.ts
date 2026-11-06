import { Schema, model } from 'mongoose';
import { IScoreSnapshotDocument } from '../types/score.types';

const TopicBreakdownSchema = new Schema(
  {
    topicId: { type: Schema.Types.ObjectId, ref: 'Topic', required: true },
    topicName: { type: String, required: true },
    weight: { type: Number, required: true },
    studentElo: { type: Number, required: true },
    predictedProbability: { type: Number, required: true },
    topicScore: { type: Number, required: true },
    confidence: { type: Number, required: true },
    questionsAttempted: { type: Number, default: 0 },
  },
  { _id: false }
);

const ScoreSnapshotSchema = new Schema<IScoreSnapshotDocument>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: 'PracticeSession',
      required: true,
      unique: true, // Idempotency: exact 1 snapshot per session
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      index: true,
    },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
      index: true,
    },
    predictedScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    confidenceRange: {
      min: { type: Number, required: true },
      max: { type: Number, required: true },
      margin: { type: Number, required: true },
    },
    gradeBand: {
      letter: { type: String, enum: ['A', 'B', 'C', 'D', 'E', 'F'], required: true },
      gradePoint: { type: Number, required: true },
      remark: { type: String, required: true },
    },
    status: {
      type: String,
      enum: ['VALID', 'INSUFFICIENT_DATA'],
      default: 'VALID',
    },
    coverage: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    topicBreakdown: [TopicBreakdownSchema],
    strongestTopics: [{ type: String }],
    weakestTopics: [{ type: String }],
    reconstructed: {
      type: Boolean,
      default: false,
    },
    isApproximate: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

ScoreSnapshotSchema.index({ studentId: 1, courseId: 1, createdAt: -1 });
ScoreSnapshotSchema.index({ studentId: 1, createdAt: -1 });

export const ScoreSnapshot = model<IScoreSnapshotDocument>(
  'ScoreSnapshot',
  ScoreSnapshotSchema
);

