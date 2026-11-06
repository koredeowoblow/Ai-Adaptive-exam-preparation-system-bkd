import mongoose from 'mongoose';
import { practiceService } from '../src/services/practice.service';
import { practiceRepository } from '../src/repositories/practice.repository';
import { questionRepository } from '../src/repositories/question.repository';
import { studentRepository } from '../src/repositories/student.repository';
import { adaptiveService } from '../src/services/adaptive.service';
import { masteryService } from '../src/services/mastery.service';
import { masteryRepository } from '../src/repositories/mastery.repository';
import { scoreService } from '../src/services/score.service';
import { reviewDeckService } from '../src/services/reviewDeck.service';
import { AdaptiveDecisionLog } from '../src/models/adaptiveDecisionLog.model';
import { PracticeSession } from '../src/models/practice.model';
import { adaptiveConfig } from '../src/config/adaptive.config';
import { processExamJob } from '../src/jobs/exam.job';

jest.mock('../src/repositories/practice.repository');
jest.mock('../src/repositories/question.repository');
jest.mock('../src/repositories/student.repository');
jest.mock('../src/services/adaptive.service');
jest.mock('../src/services/mastery.service');
jest.mock('../src/repositories/mastery.repository');
jest.mock('../src/services/score.service');
jest.mock('../src/services/reviewDeck.service');
jest.mock('../src/models/practice.model');
jest.mock('../src/models/adaptiveDecisionLog.model');

describe('Chunked Adaptive Serving, Rating Single-Update Proof & Hardening Integration Tests', () => {
  const studentId = new mongoose.Types.ObjectId().toString();
  const courseId = new mongoose.Types.ObjectId().toString();
  const sessionId = new mongoose.Types.ObjectId().toString();

  const topicA = new mongoose.Types.ObjectId().toString();
  const topicB = new mongoose.Types.ObjectId().toString();

  const ratings = [
    { topicId: topicA, eloRating: 1200, confidence: 0.5, lastAttemptedAt: new Date() },
    { topicId: topicB, eloRating: 1100, confidence: 0.5, lastAttemptedAt: new Date() },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (adaptiveService.processAnswer as jest.Mock).mockResolvedValue(undefined);
    (adaptiveService.processBatchAnswers as jest.Mock).mockResolvedValue(undefined);
    (reviewDeckService.getDueCards as jest.Mock).mockResolvedValue([]);
    (reviewDeckService.recordAnswerReview as jest.Mock).mockResolvedValue(undefined);
    (scoreService.recordSessionScoreSnapshot as jest.Mock).mockResolvedValue(undefined);
    (AdaptiveDecisionLog.insertMany as jest.Mock).mockResolvedValue([]);
  });

  describe('1. Full Multi-Chunk Realistic Flow & Intra-Sitting Adaptation', () => {
    it('adapts dynamically within a sitting across chunks (miss-streak, real config struggle threshold, rotation guard)', async () => {
      // Setup Chunk 1 items with known median answer time = 30s
      const chunk1Questions = [
        { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C1_Q1', correctAnswer: 'A', medianAnswerTime: 30 },
        { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C1_Q2', correctAnswer: 'B', medianAnswerTime: 30 },
        { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C1_Q3', correctAnswer: 'C', medianAnswerTime: 30 },
        { _id: new mongoose.Types.ObjectId(), topicId: topicB, eloRating: 950,  type: 'MULTIPLE_CHOICE', questionText: 'C1_Q4', correctAnswer: 'D', medianAnswerTime: 30 },
        { _id: new mongoose.Types.ObjectId(), topicId: topicB, eloRating: 950,  type: 'MULTIPLE_CHOICE', questionText: 'C1_Q5', correctAnswer: 'A', medianAnswerTime: 30 },
      ];

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
        const q = chunk1Questions.find((item) => item.topicId === topicId) || chunk1Questions[0];
        return Promise.resolve([q]);
      });
      (questionRepository.findManyByIds as jest.Mock).mockImplementation((ids: string[]) => {
        return Promise.resolve(chunk1Questions.filter((q) => ids.includes(q._id.toString())));
      });

      (studentRepository.findById as jest.Mock).mockResolvedValue({
        _id: studentId,
        level: '100L',
        nextExamDate: new Date(Date.now() + 30 * 86400000).toISOString(),
      });

      (adaptiveService.getStudentTopicRatings as jest.Mock).mockResolvedValue(ratings);
      (adaptiveService.selectPriorityTopic as jest.Mock).mockReturnValue(ratings[0]);
      (practiceRepository.findSessionsByStudentPaginated as jest.Mock).mockResolvedValue([]);

      const mockQuestionsServed: any[] = chunk1Questions.map((q) => ({
        submissionId: `sub_${q._id}`,
        questionId: q,
        topicId: q.topicId,
        difficulty: q.eloRating,
        gradingStatus: 'PENDING',
        flags: [],
        adaptiveDecision: {
          strategy: 'advanced_adaptive',
          bucket: 'optimal',
          targetElo: 1053,
        },
      }));

      const mockSessionDoc: any = {
        _id: sessionId,
        studentId,
        courseId,
        status: 'active',
        totalQuestions: 10,
        chunkSequence: 0,
        questionsServed: mockQuestionsServed,
        questionsAnswered: 0,
        antiCheatEvents: [],
        strategy: 'advanced_adaptive',
        seed: 'integration-seed-sitting',
        save: jest.fn().mockResolvedValue(true),
        toObject: function() { return JSON.parse(JSON.stringify(this)); },
      };

      (practiceRepository.findById as jest.Mock).mockResolvedValue(mockSessionDoc);
      (PracticeSession.findOneAndUpdate as jest.Mock).mockResolvedValue(mockSessionDoc);

      // Real struggle calculation from config:
      // expected = 30s. struggle = max(minStruggleSeconds: 60, expected * multiplier: 30 * 2.5 = 75) = 75s.
      // 90s strictly exceeds the real config threshold of 75s.
      const realConfigStruggleTime = Math.max(
        adaptiveConfig.timeSignals.struggle.minStruggleSeconds,
        30 * adaptiveConfig.timeSignals.struggle.multiplierOfExpected
      ) + 15; // 75s + 15s = 90s

      const chunk1Submission = {
        answers: [
          { questionId: chunk1Questions[0]._id.toString(), selectedAnswer: 'A', timeTaken: 25 },
          { questionId: chunk1Questions[1]._id.toString(), selectedAnswer: 'B', timeTaken: 20 },
          { questionId: chunk1Questions[2]._id.toString(), selectedAnswer: 'C', timeTaken: realConfigStruggleTime }, // STRUGGLE
          { questionId: chunk1Questions[3]._id.toString(), selectedAnswer: 'WrongOpt', timeTaken: 1.5 }, // GUESS
          { questionId: chunk1Questions[4]._id.toString(), selectedAnswer: 'WrongOpt', timeTaken: 20 },
        ],
      };

      const chunk2Questions = [
        { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 900, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q6', correctAnswer: 'B' },
        { _id: new mongoose.Types.ObjectId(), topicId: topicB, eloRating: 950, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q7', correctAnswer: 'C' },
        { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q8', correctAnswer: 'A' },
        { _id: new mongoose.Types.ObjectId(), topicId: topicB, eloRating: 950, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q9', correctAnswer: 'D' },
        { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q10', correctAnswer: 'B' },
      ];

      let chunk2Index = 0;
      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
        const q = chunk2Questions[chunk2Index % chunk2Questions.length];
        chunk2Index++;
        return Promise.resolve([q]);
      });

      const chunk1Response = await practiceService.submitChunkAnswers(studentId, sessionId, chunk1Submission);

      expect(mockSessionDoc.questionsAnswered).toBe(5);
      expect(chunk1Response.isCompleted).toBe(false);
      expect(chunk1Response.nextQuestions.length).toBe(5);

      const q3Served = mockSessionDoc.questionsServed.find((q: any) => q.questionId._id.toString() === chunk1Questions[2]._id.toString());
      expect(q3Served.flags).toContain('STRUGGLE');

      const q4Served = mockSessionDoc.questionsServed.find((q: any) => q.questionId._id.toString() === chunk1Questions[3]._id.toString());
      expect(q4Served.flags).toContain('GUESS');

      // Assert miss-streak triggered confidence builder on first question of chunk 2
      const firstChunk2Item = chunk1Response.nextQuestions[0];
      expect(firstChunk2Item.adaptiveDecision.bucket).toBe('confidence_builder');
      expect(firstChunk2Item.flags).toContain('CONFIDENCE_BUILDER');
      expect(firstChunk2Item.flags).toContain('MISS_STREAK_ACTIVE');

      // Submit Chunk 2 (all correct)
      (questionRepository.findManyByIds as jest.Mock).mockImplementation((ids: string[]) => {
        return Promise.resolve(chunk2Questions.filter((q) => ids.includes(q._id.toString())));
      });

      const chunk2Submission = {
        answers: chunk2Questions.map((q) => ({
          questionId: q._id.toString(),
          selectedAnswer: q.correctAnswer,
          timeTaken: 25,
        })),
      };

      const chunk2Response = await practiceService.submitChunkAnswers(studentId, sessionId, chunk2Submission);

      expect(chunk2Response.isCompleted).toBe(true);
      expect(mockSessionDoc.status).toBe('completed');
      expect(mockSessionDoc.questionsAnswered).toBe(10);
      expect(mockSessionDoc.score).toBe(80);
      expect(scoreService.recordSessionScoreSnapshot).toHaveBeenCalledWith(sessionId);
    });
  });

  describe('2. Rating Update Exactness Proof (Single Update & No Double Counting)', () => {
    it('uses real adaptiveService to prove MasteryRecord and Question Elo change exactly once by expected numerical delta (+32 / -32)', async () => {
      const q1Id = new mongoose.Types.ObjectId();

      const statefulMastery: any = {
        _id: new mongoose.Types.ObjectId(),
        studentId,
        courseId,
        topicId: topicA,
        eloRating: 1000,
        confidence: 0,
        questionsAttempted: 0,
        questionsCorrect: 0,
      };

      const statefulQuestion: any = {
        _id: q1Id,
        topicId: topicA,
        eloRating: 1000,
        exposureCount: 0,
        timesAnswered: 0,
        timesCorrect: 0,
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'A',
        questionText: 'Q1',
      };

      // Wire real AdaptiveService.processAnswer implementation
      const actualAdaptive = jest.requireActual('../src/services/adaptive.service').adaptiveService;
      (adaptiveService.processAnswer as jest.Mock).mockImplementation((...args) =>
        actualAdaptive.processAnswer.apply(actualAdaptive, args)
      );

      (masteryService.getOrCreateRecord as jest.Mock).mockResolvedValue(statefulMastery);
      (masteryRepository.incrementAnswerCounters as jest.Mock).mockImplementation(() => {
        statefulMastery.questionsAttempted++;
        return Promise.resolve();
      });
      (masteryRepository.updateEloConditionally as jest.Mock).mockImplementation((id, oldElo, newElo, conf) => {
        statefulMastery.eloRating = newElo;
        statefulMastery.confidence = conf;
        return Promise.resolve({ modifiedCount: 1 });
      });

      (questionRepository.findManyByIds as jest.Mock).mockResolvedValue([statefulQuestion]);
      (questionRepository.findByIdDirect as jest.Mock).mockImplementation((id) => {
        if (id.toString() === q1Id.toString()) return Promise.resolve(statefulQuestion);
        return Promise.resolve(null);
      });
      (questionRepository.updateEloConditionally as jest.Mock).mockImplementation((id, oldElo, newElo) => {
        if (id.toString() === q1Id.toString()) {
          statefulQuestion.eloRating = newElo;
          return Promise.resolve({ modifiedCount: 1 });
        }
        return Promise.resolve({ modifiedCount: 0 });
      });
      (questionRepository.incrementAnswerCounters as jest.Mock).mockResolvedValue(undefined);

      const mockSession: any = {
        _id: sessionId,
        studentId,
        courseId,
        status: 'active',
        startedAt: new Date(),
        totalQuestions: 1,
        chunkSequence: 0,
        antiCheatEvents: [],
        questionsServed: [
          { questionId: statefulQuestion, topicId: topicA, difficulty: 1000, gradingStatus: 'PENDING', flags: [] },
        ],
        save: jest.fn().mockResolvedValue(true),
        toObject: function() { return JSON.parse(JSON.stringify(this)); },
      };

      (practiceRepository.findById as jest.Mock).mockResolvedValue(mockSession);
      (PracticeSession.findOneAndUpdate as jest.Mock).mockImplementation((filter: any) => {
        if (filter?.questionsServed?.$elemMatch?.ratingApplied?.$ne === true) {
          const item = mockSession.questionsServed.find((q: any) => {
            const qId = (q.questionId?._id || q.questionId)?.toString();
            const targetId = filter.questionsServed.$elemMatch.questionId?.toString();
            return qId === targetId;
          });
          if (item && item.ratingApplied === true) {
            return Promise.resolve(null);
          }
        }
        return Promise.resolve(mockSession);
      });

      // Initial ratings: Student = 1000, Question = 1000
      expect(statefulMastery.eloRating).toBe(1000);
      expect(statefulQuestion.eloRating).toBe(1000);

      // Submit chunk with Q1 answered correctly
      // Expected math: P(expected) = 1/(1+10^0) = 0.50
      // Student: K = 64 (confidence < 0.3) -> delta = 64 * (1 - 0.50) = +32 -> new Elo = 1032
      // Question: K = 64 (exposure < 20) -> delta = 64 * ((1-1) - (1-0.50)) = -32 -> new Elo = 968
      await practiceService.submitChunkAnswers(studentId, sessionId, {
        answers: [{ questionId: q1Id.toString(), selectedAnswer: 'A', timeTaken: 20 }],
      });

      // Verify numerical rating updates changed by exact delta
      expect(statefulMastery.eloRating).toBe(1032);
      expect(statefulQuestion.eloRating).toBe(968);
      expect(mockSession.questionsServed[0].ratingApplied).toBe(true);
      expect(mockSession.questionsServed[0].gradingStatus).toBe('GRADED');

      // Now simulate exam.job running to finalize the session
      mockSession.status = 'PENDING_GRADING';
      const fakeJob = {
        data: {
          sessionId,
          studentId,
          answers: [{ questionId: q1Id.toString(), selectedAnswer: 'A', timeTaken: 20 }],
        },
      };

      await processExamJob(fakeJob);

      // Verify already-graded question is NOT re-processed into batchAdaptiveAnswers
      expect(adaptiveService.processBatchAnswers).not.toHaveBeenCalled();

      // Ratings must remain strictly at 1032 and 968 (no double counting!)
      expect(statefulMastery.eloRating).toBe(1032);
      expect(statefulQuestion.eloRating).toBe(968);

      // Simulate a BullMQ retry of the finalization job
      await processExamJob(fakeJob);
      expect(statefulMastery.eloRating).toBe(1032);
      expect(statefulQuestion.eloRating).toBe(968);
    });

    it('recovers cleanly when next-chunk selection throws and returns the next chunk on retry without re-applying ratings', async () => {
      const chunk1Q = { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1000, type: 'MULTIPLE_CHOICE' };
      const chunk2Q = { _id: new mongoose.Types.ObjectId(), topicId: topicB, eloRating: 950, type: 'MULTIPLE_CHOICE' };

      const mockSession: any = {
        _id: sessionId,
        studentId,
        courseId,
        status: 'active',
        totalQuestions: 2,
        chunkSequence: 1, // Already incremented by first attempt
        questionsAnswered: 1,
        antiCheatEvents: [],
        strategy: 'advanced_adaptive',
        questionsServed: [
          {
            submissionId: 'sub_1',
            questionId: chunk1Q,
            topicId: topicA,
            difficulty: 1000,
            selectedAnswer: 'A',
            gradingStatus: 'GRADED',
            ratingApplied: true, // Ratings already applied!
            correct: true,
            score: 1.0,
            flags: [],
          },
        ],
        save: jest.fn().mockResolvedValue(true),
        toObject: function() { return JSON.parse(JSON.stringify(this)); },
      };

      (practiceRepository.findById as jest.Mock).mockResolvedValue(mockSession);
      (PracticeSession.findOneAndUpdate as jest.Mock).mockImplementation((filter: any) => {
        if (filter?.questionsServed?.$elemMatch?.ratingApplied?.$ne === true) {
          const item = mockSession.questionsServed.find((q: any) => {
            const qId = (q.questionId?._id || q.questionId)?.toString();
            const targetId = filter.questionsServed.$elemMatch.questionId?.toString();
            return qId === targetId;
          });
          if (item && item.ratingApplied === true) {
            return Promise.resolve(null);
          }
        }
        return Promise.resolve(mockSession);
      });
      (questionRepository.findManyByIds as jest.Mock).mockResolvedValue([chunk1Q]);
      (questionRepository.findManyOptimalQuestions as jest.Mock).mockResolvedValue([chunk2Q]);
      (studentRepository.findById as jest.Mock).mockResolvedValue({ _id: studentId });
      (adaptiveService.getStudentTopicRatings as jest.Mock).mockResolvedValue(ratings);

      // Client retries submission with the same answer for chunk 1
      const retryResponse = await practiceService.submitChunkAnswers(studentId, sessionId, {
        answers: [{ questionId: chunk1Q._id.toString(), selectedAnswer: 'A', timeTaken: 20 }],
      });

      // Verify it recovers cleanly, does not throw 400/409, and serves the next chunk
      expect(retryResponse.isCompleted).toBe(false);
      expect(retryResponse.nextQuestions.length).toBe(1);
    });
  });

  describe('3. Production Seed Protection', () => {
    it('ignores client-supplied seed in production and sanitizes seed from response', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const qId = new mongoose.Types.ObjectId();
      const mockQ = { _id: qId, topicId: topicA, eloRating: 1000, type: 'MULTIPLE_CHOICE', questionText: 'Q_Seed' };

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockResolvedValue([mockQ]);
      (adaptiveService.getStudentTopicRatings as jest.Mock).mockResolvedValue(ratings);
      (studentRepository.findById as jest.Mock).mockResolvedValue({ _id: studentId });
      (practiceRepository.createSession as jest.Mock).mockImplementation((sId, cId, total, qServed, budget, mix, msg, mode, strat, seed) => {
        return Promise.resolve({
          _id: sessionId,
          studentId: sId,
          courseId: cId,
          seed,
          antiCheatEvents: [],
          questionsServed: qServed,
          toObject: () => ({ _id: sessionId, seed, antiCheatEvents: [], questionsServed: qServed }),
        });
      });

      const result = await practiceService.startSession(
        studentId,
        { courseId, totalQuestions: 1, seed: 'attacker-fixed-seed' } as any,
        { role: 'student', id: studentId }
      );

      // Verify the saved seed in DB was a fresh UUID, NOT the attacker's fixed seed
      const createCall = (practiceRepository.createSession as jest.Mock).mock.calls[0];
      const savedSeed = createCall[9]; // 10th argument is seed
      expect(savedSeed).not.toBe('attacker-fixed-seed');
      expect(savedSeed).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

      // Verify response does not leak seed to the client
      expect(result.session.seed).toBeUndefined();

      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('4. Hardening & Security of POST /practice-sessions/:id/submit-chunk', () => {
    it('rejects submission if session does not belong to the authenticated student (403)', async () => {
      const foreignStudentId = new mongoose.Types.ObjectId().toString();
      (practiceRepository.findById as jest.Mock).mockResolvedValue({
        _id: sessionId,
        studentId: foreignStudentId, // Foreign student!
        status: 'active',
      });

      await expect(
        practiceService.submitChunkAnswers(studentId, sessionId, {
          answers: [{ questionId: new mongoose.Types.ObjectId().toString(), selectedAnswer: 'A' }],
        })
      ).rejects.toThrow('Forbidden');
    });

    it('rejects submission if session is not active (400)', async () => {
      (practiceRepository.findById as jest.Mock).mockResolvedValue({
        _id: sessionId,
        studentId,
        status: 'completed', // Not active
      });

      await expect(
        practiceService.submitChunkAnswers(studentId, sessionId, {
          answers: [{ questionId: new mongoose.Types.ObjectId().toString(), selectedAnswer: 'A' }],
        })
      ).rejects.toThrow('Cannot submit answers to a completed session');
    });

    it('rejects resubmission when all served questions are already answered (400)', async () => {
      (practiceRepository.findById as jest.Mock).mockResolvedValue({
        _id: sessionId,
        studentId,
        status: 'active',
        questionsServed: [
          { questionId: new mongoose.Types.ObjectId(), selectedAnswer: 'A', gradingStatus: 'GRADED' },
        ],
      });

      await expect(
        practiceService.submitChunkAnswers(studentId, sessionId, {
          answers: [{ questionId: new mongoose.Types.ObjectId().toString(), selectedAnswer: 'A' }],
        })
      ).rejects.toThrow('Current chunk has already been submitted');
    });

    it('rejects answers that do not belong to the active unanswered chunk (400)', async () => {
      const activeQId = new mongoose.Types.ObjectId();
      const foreignQId = new mongoose.Types.ObjectId();

      (practiceRepository.findById as jest.Mock).mockResolvedValue({
        _id: sessionId,
        studentId,
        status: 'active',
        questionsServed: [
          { questionId: activeQId, selectedAnswer: undefined, gradingStatus: 'PENDING' },
        ],
      });

      await expect(
        practiceService.submitChunkAnswers(studentId, sessionId, {
          answers: [{ questionId: foreignQId.toString(), selectedAnswer: 'A' }], // Foreign question!
        })
      ).rejects.toThrow('Submitted answers must strictly match currently served unanswered questions');
    });

    it('rejects invalid or negative timeTaken (400)', async () => {
      const activeQId = new mongoose.Types.ObjectId();
      (practiceRepository.findById as jest.Mock).mockResolvedValue({
        _id: sessionId,
        studentId,
        status: 'active',
        questionsServed: [
          { questionId: activeQId, selectedAnswer: undefined, gradingStatus: 'PENDING' },
        ],
      });

      await expect(
        practiceService.submitChunkAnswers(studentId, sessionId, {
          answers: [{ questionId: activeQId.toString(), selectedAnswer: 'A', timeTaken: -5 }],
        })
      ).rejects.toThrow('Invalid timeTaken');
    });

    it('rejects concurrent chunk submissions using atomic sequence CAS (409)', async () => {
      const activeQId = new mongoose.Types.ObjectId();
      (practiceRepository.findById as jest.Mock).mockResolvedValue({
        _id: sessionId,
        studentId,
        status: 'active',
        chunkSequence: 0,
        questionsServed: [
          { questionId: activeQId, selectedAnswer: undefined, gradingStatus: 'PENDING' },
        ],
      });

      // Simulate atomic findOneAndUpdate failing because concurrent request incremented chunkSequence
      (PracticeSession.findOneAndUpdate as jest.Mock).mockResolvedValue(null);

      await expect(
        practiceService.submitChunkAnswers(studentId, sessionId, {
          answers: [{ questionId: activeQId.toString(), selectedAnswer: 'A', timeTaken: 10 }],
        })
      ).rejects.toThrow('Concurrent chunk submission detected or chunk already processed');
    });

    it('strips correct answers, explanations, and model answers from response to prevent cheating', async () => {
      const activeQId = new mongoose.Types.ObjectId();
      const nextQId = new mongoose.Types.ObjectId();

      const activeQ = {
        _id: activeQId,
        topicId: topicA,
        eloRating: 1000,
        type: 'MULTIPLE_CHOICE',
        questionText: 'Active Q',
        correctAnswer: 'SECRET_ANSWER',
        explanation: 'SECRET_EXPLANATION',
      };

      const nextQ = {
        _id: nextQId,
        topicId: topicA,
        eloRating: 1000,
        type: 'MULTIPLE_CHOICE',
        questionText: 'Next Q',
        correctAnswer: 'SECRET_NEXT_ANSWER',
        explanation: 'SECRET_NEXT_EXPLANATION',
      };

      const mockDoc: any = {
        _id: sessionId,
        studentId,
        courseId,
        status: 'active',
        totalQuestions: 2,
        chunkSequence: 0,
        seed: 'secret-seed-value',
        antiCheatEvents: [{ type: 'DEVTOOLS_DETECTED' }],
        questionsServed: [
          { questionId: activeQ, selectedAnswer: undefined, gradingStatus: 'PENDING', flags: [] },
        ],
        save: jest.fn().mockResolvedValue(true),
        toObject: function() { return JSON.parse(JSON.stringify(this)); },
      };

      (practiceRepository.findById as jest.Mock).mockResolvedValue(mockDoc);
      (PracticeSession.findOneAndUpdate as jest.Mock).mockResolvedValue(mockDoc);
      (questionRepository.findManyByIds as jest.Mock).mockResolvedValue([activeQ]);
      (questionRepository.findManyOptimalQuestions as jest.Mock).mockResolvedValue([nextQ]);
      (studentRepository.findById as jest.Mock).mockResolvedValue({ _id: studentId });
      (adaptiveService.getStudentTopicRatings as jest.Mock).mockResolvedValue(ratings);

      const response = await practiceService.submitChunkAnswers(studentId, sessionId, {
        answers: [{ questionId: activeQId.toString(), selectedAnswer: 'A', timeTaken: 10 }],
      });

      // Verify response does not leak seed or antiCheatEvents
      expect(response.session.seed).toBeUndefined();
      expect(response.session.antiCheatEvents).toBeUndefined();

      // Verify next question does NOT leak correct answer or explanation
      const nextQObj = response.nextQuestions[0].question || response.nextQuestions[0].questionId;
      expect(nextQObj.correctAnswer).toBeUndefined();
      expect(nextQObj.explanation).toBeUndefined();
    });
  });
});
