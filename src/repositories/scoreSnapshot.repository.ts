import { Types } from 'mongoose';
import { ScoreSnapshot } from '../models/scoreSnapshot.model';
import { IScoreSnapshotDocument, GradeLetter } from '../types/score.types';

export class ScoreSnapshotRepository {
  /**
   * Saves a score snapshot idempotently.
   * If a snapshot for this sessionId already exists, updates it without throwing duplicate key errors.
   */
  async saveSnapshot(data: {
    sessionId: string | Types.ObjectId;
    studentId: string | Types.ObjectId;
    courseId: string | Types.ObjectId;
    predictedScore: number;
    confidenceRange: { min: number; max: number; margin: number };
    gradeBand: { letter: GradeLetter; gradePoint: number; remark: string };
    status: 'VALID' | 'INSUFFICIENT_DATA';
    coverage: number;
    topicBreakdown: any[];
    strongestTopics: string[];
    weakestTopics: string[];
    reconstructed?: boolean;
    isApproximate?: boolean;
  }): Promise<IScoreSnapshotDocument> {
    const sessionObjectId = new Types.ObjectId(data.sessionId.toString());
    const studentObjectId = new Types.ObjectId(data.studentId.toString());
    const courseObjectId = new Types.ObjectId(data.courseId.toString());

    return ScoreSnapshot.findOneAndUpdate(
      { sessionId: sessionObjectId },
      {
        $set: {
          studentId: studentObjectId,
          courseId: courseObjectId,
          predictedScore: data.predictedScore,
          confidenceRange: data.confidenceRange,
          gradeBand: data.gradeBand,
          status: data.status,
          coverage: data.coverage,
          topicBreakdown: data.topicBreakdown,
          strongestTopics: data.strongestTopics,
          weakestTopics: data.weakestTopics,
          reconstructed: data.reconstructed === true,
          isApproximate: data.isApproximate === true,
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
        setDefaultsOnInsert: true,
      }
    );
  }

  async findBySessionId(sessionId: string | Types.ObjectId) {
    return ScoreSnapshot.findOne({ sessionId: new Types.ObjectId(sessionId.toString()) });
  }

  async findLatestByStudentAndCourse(
    studentId: string | Types.ObjectId,
    courseId: string | Types.ObjectId
  ) {
    return ScoreSnapshot.findOne({
      studentId: new Types.ObjectId(studentId.toString()),
      courseId: new Types.ObjectId(courseId.toString()),
    }).sort({ createdAt: -1 });
  }

  async findHistoryByStudent(
    studentId: string | Types.ObjectId,
    courseId?: string | Types.ObjectId,
    limit: number = 20
  ) {
    const filter: any = { studentId: new Types.ObjectId(studentId.toString()) };
    if (courseId) {
      filter.courseId = new Types.ObjectId(courseId.toString());
    }
    return ScoreSnapshot.find(filter)
      .populate('courseId', 'title code')
      .sort({ createdAt: -1 })
      .limit(limit);
  }
}

export const scoreSnapshotRepository = new ScoreSnapshotRepository();

