import { Request, Response } from 'express';
import { scoreService } from '../services/score.service';
import { scoreSnapshotRepository } from '../repositories/scoreSnapshot.repository';
import { sendResponse } from '../utils/sendResponse';

export class ScoreController {
  /**
   * GET /scores/me
   * Returns predicted exam score breakdown, confidence intervals, and topic diagnostics.
   * If ?courseId=... is supplied, focuses on that subject.
   * Otherwise returns overall predicted score and all enrolled subject breakdowns.
   */
  getMyScores = async (req: Request, res: Response) => {
    // @ts-ignore
    const studentId = req.user.id || req.user._id;
    const courseId = req.query.courseId as string | undefined;

    if (courseId) {
      const subjectResult = await scoreService.calculateSubjectScore(studentId, courseId);
      const history = await scoreSnapshotRepository.findHistoryByStudent(studentId, courseId, 10);
      return sendResponse(res, 200, 'Subject predicted score retrieved successfully', {
        ...subjectResult,
        recentSnapshots: history,
      });
    }

    const overallResult = await scoreService.calculateOverallScore(studentId);
    const history = await scoreSnapshotRepository.findHistoryByStudent(studentId, undefined, 10);

    return sendResponse(res, 200, 'Student predicted exam scores retrieved successfully', {
      ...overallResult,
      recentSnapshots: history,
    });
  };

  /**
   * GET /scores/history
   * Returns timestamped ScoreSnapshot records for charting student score evolution over time.
   */
  getScoreHistory = async (req: Request, res: Response) => {
    // @ts-ignore
    const studentId = req.user.id || req.user._id;
    const courseId = req.query.courseId as string | undefined;
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));

    // Build-on-read reconciliation: lazily generate any missing snapshots for completed sessions
    await scoreService.reconcileMissingSnapshots(studentId, courseId).catch(() => {});

    const history = await scoreSnapshotRepository.findHistoryByStudent(studentId, courseId, limit);

    return sendResponse(res, 200, 'Score snapshot history retrieved successfully', {
      history,
      total: history.length,
    });
  };
}

export const scoreController = new ScoreController();

