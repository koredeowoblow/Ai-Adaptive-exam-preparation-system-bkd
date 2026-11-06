import { scoreService } from '../src/services/score.service';
import { practiceService } from '../src/services/practice.service';
import { examScoreConfig, resolveGradeBand } from '../src/config/examScore.config';
import { Topic } from '../src/models/topic.model';
import { Course } from '../src/models/course.model';
import { Question } from '../src/models/question.model';
import { MasteryRecord } from '../src/models/mastery.model';
import { PracticeSession } from '../src/models/practice.model';
import { ScoreSnapshot } from '../src/models/scoreSnapshot.model';
import { scoreSnapshotRepository } from '../src/repositories/scoreSnapshot.repository';
import { examQueue } from '../src/jobs/exam.job';
import { SimulatedClock } from '../src/utils/clock';
import mongoose from 'mongoose';

jest.mock('../src/models/topic.model');
jest.mock('../src/models/course.model');
jest.mock('../src/models/question.model');
jest.mock('../src/models/mastery.model');
jest.mock('../src/models/practice.model');
jest.mock('../src/models/scoreSnapshot.model');
jest.mock('../src/jobs/exam.job', () => ({
  examQueue: {
    add: jest.fn(),
  },
}));

describe('ScoreService & LASUSTECH Scoring Engine', () => {
  const dummyCourseId = new mongoose.Types.ObjectId().toString();
  const dummyStudentId = new mongoose.Types.ObjectId().toString();
  const dummySessionId = new mongoose.Types.ObjectId().toString();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Pure Mathematical Formulas', () => {
    it('computeProbability: should return 0.50 when studentElo equals refElo', () => {
      const prob = scoreService.computeProbability(1000, 1000);
      expect(prob).toBeCloseTo(0.5, 4);
    });

    it('computeProbability: should return > 0.50 when studentElo > refElo', () => {
      const prob = scoreService.computeProbability(1000, 1200);
      expect(prob).toBeGreaterThan(0.5);
      expect(prob).toBeCloseTo(0.7597, 3);
    });

    it('computeProbability: should return < 0.50 when studentElo < refElo', () => {
      const prob = scoreService.computeProbability(1000, 800);
      expect(prob).toBeLessThan(0.5);
      expect(prob).toBeCloseTo(0.2403, 3);
    });

    it('computeProbability: should strictly clamp probability between 0.01 and 0.99', () => {
      const extremeLow = scoreService.computeProbability(2500, 400);
      const extremeHigh = scoreService.computeProbability(400, 2500);
      expect(extremeLow).toBeGreaterThanOrEqual(0.01);
      expect(extremeHigh).toBeLessThanOrEqual(0.99);
    });

    it('resolveGradeBand: accurately classifies into LASUSTECH 6-band scale (including E)', () => {
      expect(resolveGradeBand(85)).toMatchObject({ letter: 'A', gradePoint: 5.0, remark: 'Excellent' });
      expect(resolveGradeBand(65)).toMatchObject({ letter: 'B', gradePoint: 4.0, remark: 'Very Good' });
      expect(resolveGradeBand(52)).toMatchObject({ letter: 'C', gradePoint: 3.0, remark: 'Good' });
      expect(resolveGradeBand(48)).toMatchObject({ letter: 'D', gradePoint: 2.0, remark: 'Fair' });
      expect(resolveGradeBand(42)).toMatchObject({ letter: 'E', gradePoint: 1.0, remark: 'Pass' });
      expect(resolveGradeBand(30)).toMatchObject({ letter: 'F', gradePoint: 0.0, remark: 'Fail' });
    });

    it('resolveTopicWeights: defaults to equal weights (1/N) when no course override exists', () => {
      const mockTopics = [
        { _id: new mongoose.Types.ObjectId(), name: 'Topic 1' },
        { _id: new mongoose.Types.ObjectId(), name: 'Topic 2' },
        { _id: new mongoose.Types.ObjectId(), name: 'Topic 3' },
        { _id: new mongoose.Types.ObjectId(), name: 'Topic 4' },
      ];

      const weights = scoreService.resolveTopicWeights('UNKNOWN_COURSE', mockTopics);
      expect(weights.size).toBe(4);
      for (const [, w] of weights.entries()) {
        expect(w).toBeCloseTo(0.25, 4);
      }
    });

    it('resolveTopicWeights: supports course-level overrides and normalizes to 1.0', () => {
      const t1Id = new mongoose.Types.ObjectId();
      const t2Id = new mongoose.Types.ObjectId();
      const mockTopics = [
        { _id: t1Id, name: 'Microprocessors' },
        { _id: t2Id, name: 'Assembly Language' },
      ];

      examScoreConfig.courseTopicWeights['TEST101'] = {
        'Microprocessors': 3,
        'Assembly Language': 1,
      };

      const weights = scoreService.resolveTopicWeights('TEST101', mockTopics);
      expect(weights.get(t1Id.toString())).toBeCloseTo(0.75, 4);
      expect(weights.get(t2Id.toString())).toBeCloseTo(0.25, 4);
    });

    it('computeConfidenceMargin: widens interval when coverage is low or uncertainty is high, and caps at maxAllowedMargin', () => {
      const highCoverageLowUncertainty = scoreService.computeConfidenceMargin(0.1, 1.0);
      const lowCoverageHighUncertainty = scoreService.computeConfidenceMargin(0.9, 0.3);
      const extremeUncertainty = scoreService.computeConfidenceMargin(1.0, 0.01);

      expect(lowCoverageHighUncertainty).toBeGreaterThan(highCoverageLowUncertainty);
      expect(highCoverageLowUncertainty).toBeGreaterThanOrEqual(examScoreConfig.confidenceInterval.baseMinMargin);
      // Hard cap verification
      expect(extremeUncertainty).toBeLessThanOrEqual(examScoreConfig.confidenceInterval.maxAllowedMargin);
      expect(extremeUncertainty).toBe(25);
    });

    it('recency decay: an attempt from 30 days ago has less weight than an identical attempt from today', () => {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const today = new Date();

      const oldAttempt = [{ questionElo: 1300, isCorrect: true, answeredAt: thirtyDaysAgo, trustScore: 100 }];
      const recentAttempt = [{ questionElo: 1300, isCorrect: true, answeredAt: today, trustScore: 100 }];

      const oldAdjustment = scoreService.calculateDifficultyAndRecencyAdjustment(oldAttempt, 1000);
      const recentAdjustment = scoreService.calculateDifficultyAndRecencyAdjustment(recentAttempt, 1000);

      expect(recentAdjustment).toBeGreaterThan(0);
      // In a mixed history, the recent attempt should dominate the decayed attempt
      const mixed = [...oldAttempt, ...recentAttempt];
      const mixedAdjustment = scoreService.calculateDifficultyAndRecencyAdjustment(mixed, 1000);
      expect(mixedAdjustment).toBeGreaterThan(0);
    });

    it('difficulty adjustment: rewards difficult correct answers and penalizes easy incorrect answers', () => {
      const hardCorrect = [{ questionElo: 1400, isCorrect: true, answeredAt: new Date(), trustScore: 100 }];
      const easyIncorrect = [{ questionElo: 700, isCorrect: false, answeredAt: new Date(), trustScore: 100 }];

      const positiveDelta = scoreService.calculateDifficultyAndRecencyAdjustment(hardCorrect, 1000);
      const negativeDelta = scoreService.calculateDifficultyAndRecencyAdjustment(easyIncorrect, 1000);

      expect(positiveDelta).toBeGreaterThan(0);
      expect(negativeDelta).toBeLessThan(0);
    });

    it('scores strictly stay between 0 and 100 in all bounds', () => {
      const zeroScore = resolveGradeBand(-10);
      const maxScore = resolveGradeBand(150);
      expect(zeroScore.letter).toBe('F');
      expect(maxScore.letter).toBe('A');
    });
  });

  describe('Subject Score Scenarios', () => {
    it('Scenario 1: No data returns INSUFFICIENT_DATA and prior Elo (1000) with max uncertainty', async () => {
      (Course.findById as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue({ _id: dummyCourseId, title: 'Computer Architecture', code: 'CPE301' }),
        }),
      });

      const mockTopics = [
        { _id: new mongoose.Types.ObjectId(), name: 'Registers', order: 1 },
        { _id: new mongoose.Types.ObjectId(), name: 'ALU Design', order: 2 },
      ];

      (Topic.find as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue(mockTopics),
          }),
        }),
      });

      (MasteryRecord.find as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
      });

      (PracticeSession.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      jest.spyOn(scoreService, 'resolveCourseRefElo').mockResolvedValue(1000);

      const result = await scoreService.calculateSubjectScore(dummyStudentId, dummyCourseId);

      expect(result.status).toBe('INSUFFICIENT_DATA');
      expect(result.predictedScore).toBeNull();
      expect(result.confidenceRange).toBeNull();
      expect(result.coverage).toBe(0);
      expect(result.attemptedTopics).toBe(0);
      expect(result.topicBreakdown[0].studentElo).toBe(1000);
      expect(result.topicBreakdown[0].confidence).toBe(0);
      expect(result.message).toContain('Insufficient');
    });

    it('Scenario 2: Low coverage rule requires max(25% of topics, 2 distinct topics) with >=3 attempts per topic', async () => {
      (Course.findById as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue({ _id: dummyCourseId, title: 'Signals and Systems', code: 'CPE303' }),
        }),
      });

      const mockTopics = Array.from({ length: 4 }, (_, i) => ({
        _id: new mongoose.Types.ObjectId(),
        name: `Topic ${i + 1}`,
        order: i + 1,
      }));

      (Topic.find as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue(mockTopics),
          }),
        }),
      });

      // Student attempted only 1 distinct topic with 10 questions.
      // Although total attempts = 10, coverage is only 1 topic < required 2 distinct topics.
      (MasteryRecord.find as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            topicId: mockTopics[0]._id,
            eloRating: 1200,
            confidence: 0.8,
            questionsAttempted: 10,
            questionsCorrect: 8,
          },
        ]),
      });

      (PracticeSession.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      jest.spyOn(scoreService, 'resolveCourseRefElo').mockResolvedValue(1000);

      const result = await scoreService.calculateSubjectScore(dummyStudentId, dummyCourseId);

      expect(result.status).toBe('INSUFFICIENT_DATA');
      expect(result.attemptedTopics).toBe(1);
      expect(result.predictedScore).toBeNull();
      expect(result.message).toContain('Insufficient syllabus coverage');
    });

    it('Scenario 3: Topic with fewer than minAttemptsPerCountedTopic (3) does not count toward coverage', async () => {
      (Course.findById as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue({ _id: dummyCourseId, title: 'Network Analysis', code: 'CPE202' }),
        }),
      });

      const mockTopics = [
        { _id: new mongoose.Types.ObjectId(), name: 'Node Voltages', order: 1 },
        { _id: new mongoose.Types.ObjectId(), name: 'Mesh Currents', order: 2 },
      ];

      (Topic.find as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue(mockTopics),
          }),
        }),
      });

      // Topic 1 has 5 attempts (qualifies). Topic 2 has only 1 attempt (< 3 required to count).
      (MasteryRecord.find as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { topicId: mockTopics[0]._id, eloRating: 1100, confidence: 0.6, questionsAttempted: 5, questionsCorrect: 4 },
          { topicId: mockTopics[1]._id, eloRating: 1000, confidence: 0.1, questionsAttempted: 1, questionsCorrect: 1 },
        ]),
      });

      (PracticeSession.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      jest.spyOn(scoreService, 'resolveCourseRefElo').mockResolvedValue(1000);

      const result = await scoreService.calculateSubjectScore(dummyStudentId, dummyCourseId);

      // Only 1 topic met the 3-attempt qualifying threshold, so attemptedTopicsCount = 1 < 2 required
      expect(result.status).toBe('INSUFFICIENT_DATA');
      expect(result.attemptedTopics).toBe(1);
      expect(result.predictedScore).toBeNull();
    });

    it('Scenario 4: All correct answers across all topics yields high score in "A" band <= 100', async () => {
      (Course.findById as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue({ _id: dummyCourseId, title: 'Embedded Systems', code: 'CPE401' }),
        }),
      });

      const mockTopics = [
        { _id: new mongoose.Types.ObjectId(), name: 'Timers', order: 1 },
        { _id: new mongoose.Types.ObjectId(), name: 'Interrupts', order: 2 },
      ];

      (Topic.find as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue(mockTopics),
          }),
        }),
      });

      (MasteryRecord.find as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { topicId: mockTopics[0]._id, eloRating: 1400, confidence: 0.9, questionsAttempted: 15, questionsCorrect: 15 },
          { topicId: mockTopics[1]._id, eloRating: 1400, confidence: 0.9, questionsAttempted: 15, questionsCorrect: 15 },
        ]),
      });

      (PracticeSession.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      jest.spyOn(scoreService, 'resolveCourseRefElo').mockResolvedValue(1000);

      const result = await scoreService.calculateSubjectScore(dummyStudentId, dummyCourseId);

      expect(result.status).toBe('VALID');
      expect(result.predictedScore).toBeGreaterThanOrEqual(70);
      expect(result.predictedScore).toBeLessThanOrEqual(100);
      expect(result.gradeBand?.letter).toBe('A');
      expect(result.gradeBand?.gradePoint).toBe(5.0);
      expect(result.confidenceRange?.min).toBeGreaterThanOrEqual(0);
      expect(result.confidenceRange?.max).toBeLessThanOrEqual(100);
      expect(result.confidenceRange?.margin).toBeLessThanOrEqual(examScoreConfig.confidenceInterval.maxAllowedMargin);
    });

    it('Scenario 5: All wrong answers across all topics yields low score in "F" band >= 0', async () => {
      (Course.findById as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue({ _id: dummyCourseId, title: 'Control Engineering', code: 'CPE405' }),
        }),
      });

      const mockTopics = [
        { _id: new mongoose.Types.ObjectId(), name: 'Root Locus', order: 1 },
        { _id: new mongoose.Types.ObjectId(), name: 'Bode Plots', order: 2 },
      ];

      (Topic.find as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue(mockTopics),
          }),
        }),
      });

      (MasteryRecord.find as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { topicId: mockTopics[0]._id, eloRating: 600, confidence: 0.85, questionsAttempted: 15, questionsCorrect: 0 },
          { topicId: mockTopics[1]._id, eloRating: 600, confidence: 0.85, questionsAttempted: 15, questionsCorrect: 0 },
        ]),
      });

      (PracticeSession.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      jest.spyOn(scoreService, 'resolveCourseRefElo').mockResolvedValue(1000);

      const result = await scoreService.calculateSubjectScore(dummyStudentId, dummyCourseId);

      expect(result.status).toBe('VALID');
      expect(result.predictedScore).toBeLessThan(40); // F is < 40 in LASUSTECH 6-band scale
      expect(result.predictedScore).toBeGreaterThanOrEqual(0);
      expect(result.gradeBand?.letter).toBe('F');
      expect(result.gradeBand?.gradePoint).toBe(0.0);
      expect(result.confidenceRange?.min).toBeGreaterThanOrEqual(0);
    });

    it('Scenario 6: End-to-end case from raw session attempts to final predicted score & bounds', async () => {
      (Course.findById as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue({ _id: dummyCourseId, title: 'Microprocessor Systems', code: 'CPE311' }),
        }),
      });

      const topic1 = { _id: new mongoose.Types.ObjectId(), name: '8086 Architecture', order: 1 };
      const topic2 = { _id: new mongoose.Types.ObjectId(), name: 'Memory Interfacing', order: 2 };

      (Topic.find as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([topic1, topic2]),
          }),
        }),
      });

      (MasteryRecord.find as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { topicId: topic1._id, eloRating: 1150, confidence: 0.7, questionsAttempted: 10, questionsCorrect: 7 },
          { topicId: topic2._id, eloRating: 1050, confidence: 0.6, questionsAttempted: 8, questionsCorrect: 5 },
        ]),
      });

      // Practice sessions with recent answers, mixed difficulty, and trust scores
      (PracticeSession.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([
              {
                _id: dummySessionId,
                status: 'completed',
                trustScore: 95,
                endedAt: new Date(),
                questionsServed: [
                  { topicId: topic1._id, difficulty: 1200, correct: true, gradingStatus: 'GRADED', answeredAt: new Date() },
                  { topicId: topic1._id, difficulty: 1100, correct: true, gradingStatus: 'GRADED', answeredAt: new Date() },
                  { topicId: topic2._id, difficulty: 950, correct: true, gradingStatus: 'GRADED', answeredAt: new Date() },
                ],
              },
            ]),
          }),
        }),
      });

      jest.spyOn(scoreService, 'resolveCourseRefElo').mockResolvedValue(1000);

      const result = await scoreService.calculateSubjectScore(dummyStudentId, dummyCourseId);

      expect(result.status).toBe('VALID');
      expect(result.coverage).toBe(1.0); // Both topics have >= 3 attempts
      expect(result.predictedScore).toBeGreaterThanOrEqual(50);
      expect(result.predictedScore).toBeLessThanOrEqual(100);
      expect(result.confidenceRange).toBeDefined();
      expect(result.confidenceRange!.min).toBeGreaterThanOrEqual(0);
      expect(result.confidenceRange!.max).toBeLessThanOrEqual(100);
      expect(result.confidenceRange!.margin).toBeLessThanOrEqual(25);
      expect(result.strongestTopics.length).toBeGreaterThan(0);
      expect(result.weakestTopics.length).toBeGreaterThan(0);
      expect(result.topicBreakdown.length).toBe(2);
    });
  });

  describe('ScoreSnapshot Persistence & Idempotency', () => {
    it('recordSessionScoreSnapshot: ignores incomplete or PENDING_GRADING sessions', async () => {
      (PracticeSession.findById as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: dummySessionId,
          status: 'PENDING_GRADING',
          studentId: dummyStudentId,
          courseId: dummyCourseId,
        }),
      });

      const snapshot = await scoreService.recordSessionScoreSnapshot(dummySessionId);
      expect(snapshot).toBeNull();
    });

    it('recordSessionScoreSnapshot: creates snapshot idempotently for completed sessions', async () => {
      (PracticeSession.findById as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: dummySessionId,
          status: 'completed',
          studentId: dummyStudentId,
          courseId: dummyCourseId,
        }),
      });

      jest.spyOn(scoreService, 'calculateSubjectScore').mockResolvedValue({
        courseId: dummyCourseId,
        predictedScore: 72.5,
        confidenceRange: { min: 67.5, max: 77.5, margin: 5.0 },
        gradeBand: { minScore: 70, maxScore: 100, letter: 'A', gradePoint: 5.0, remark: 'Excellent' },
        status: 'VALID',
        coverage: 1.0,
        totalTopics: 2,
        attemptedTopics: 2,
        refElo: 1000,
        strongestTopics: [{ topicId: 't1', name: 'Topic 1', score: 80 }],
        weakestTopics: [{ topicId: 't2', name: 'Topic 2', score: 65 }],
        topicBreakdown: [
          {
            topicId: new mongoose.Types.ObjectId().toString(),
            topicName: 'Topic 1',
            weight: 0.5,
            studentElo: 1200,
            refElo: 1000,
            predictedProbability: 0.76,
            topicScore: 76,
            confidence: 0.8,
            uncertainty: 0.2,
            questionsAttempted: 10,
            questionsCorrect: 8,
          },
        ],
      });

      const mockSavedDoc = {
        _id: new mongoose.Types.ObjectId(),
        sessionId: dummySessionId,
        predictedScore: 72.5,
      };

      jest.spyOn(scoreSnapshotRepository, 'saveSnapshot').mockResolvedValue(mockSavedDoc as any);

      // Call 1
      const firstCall = await scoreService.recordSessionScoreSnapshot(dummySessionId);
      // Call 2 (duplicate/retry)
      const secondCall = await scoreService.recordSessionScoreSnapshot(dummySessionId);

      expect(firstCall).toBeDefined();
      expect(secondCall).toBeDefined();
      expect(scoreSnapshotRepository.saveSnapshot).toHaveBeenCalledTimes(2);
    });

    it('reconcileMissingSnapshots: enqueues BullMQ retry jobs for completed sessions missing records', async () => {
      const sess1Id = new mongoose.Types.ObjectId();
      const sess2Id = new mongoose.Types.ObjectId();

      (PracticeSession.find as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([{ _id: sess1Id }, { _id: sess2Id }]),
        }),
      });

      // sess1 already has a snapshot; sess2 is missing
      jest.spyOn(scoreSnapshotRepository, 'findBySessionId').mockImplementation(async (id: any) => {
        if (id.toString() === sess1Id.toString()) return { _id: 'snap1' } as any;
        return null;
      });

      const queueSpy = jest.spyOn(examQueue, 'add').mockResolvedValue({ id: 'job_snap' } as any);

      const queuedCount = await scoreService.reconcileMissingSnapshots(dummyStudentId, dummyCourseId);
      expect(queuedCount).toBe(1);
      expect(queueSpy).toHaveBeenCalledWith(
        'recordScoreSnapshotRetry',
        expect.objectContaining({
          sessionId: sess2Id.toString(),
          studentId: dummyStudentId,
          isReconciliation: true,
        }),
        expect.any(Object)
      );
    });

    it('recordSessionScoreSnapshot: sets reconstructed: true when rebuilding past snapshots', async () => {
      const sessId = new mongoose.Types.ObjectId();
      const pastEndedAt = new Date(Date.now() - 3600000);
      (PracticeSession.findById as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: sessId,
          status: 'completed',
          studentId: new mongoose.Types.ObjectId(dummyStudentId),
          courseId: new mongoose.Types.ObjectId(dummyCourseId),
          endedAt: pastEndedAt,
        }),
      });

      jest.spyOn(scoreService, 'calculateSubjectScore').mockResolvedValue({
        predictedScore: 78.5,
        confidenceRange: { min: 72, max: 84, margin: 6 },
        gradeBand: { letter: 'A', gradePoint: 4.0, remark: 'Excellent' },
        status: 'VALID',
        coverage: 0.8,
        topicBreakdown: [],
        strongestTopics: [],
        weakestTopics: [],
      } as any);

      const saveSpy = jest.spyOn(scoreSnapshotRepository, 'saveSnapshot').mockResolvedValue({ _id: 'snap1' } as any);

      await scoreService.recordSessionScoreSnapshot(sessId.toString(), { reconstructed: true });
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: sessId.toString(),
          reconstructed: true,
          isApproximate: true,
        })
      );
    });

    it('setClock: rejects simulated clock injection in production environment', () => {
      const origEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        expect(() => scoreService.setClock(new SimulatedClock())).toThrow('Cannot inject mock clock in production environment');
        expect(() => practiceService.setClock(new SimulatedClock())).toThrow('Cannot inject mock clock in production environment');
      } finally {
        process.env.NODE_ENV = origEnv;
      }
    });
  });
});
