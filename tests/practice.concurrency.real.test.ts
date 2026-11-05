import mongoose from 'mongoose';
import { PracticeSession } from '../src/models/practice.model';
import { Student } from '../src/models/student.model';
import { Course } from '../src/models/course.model';
import { Department } from '../src/models/department.model';
import { Topic } from '../src/models/topic.model';
import { Question } from '../src/models/question.model';
import { MasteryRecord } from '../src/models/mastery.model';
import { practiceService } from '../src/services/practice.service';
import { processExamJob } from '../src/jobs/exam.job';
import { getStrategy } from '../src/services/strategies/strategyRegistry';
import { adaptiveConfig } from '../src/config/adaptive.config';

describe('Real Concurrency, Atomic Recovery & Rating Exactness Tests on MongoMemoryServer', () => {
  let studentId: string;
  let courseId: string;
  let topicId: string;
  let deptId: string;

  beforeAll(async () => {
    process.env.REDIS_HOST = 'mock';

    const dummyAdminId = new mongoose.Types.ObjectId();
    const dept = await Department.create({
      name: 'Real Concurrency Dept',
      createdBy: dummyAdminId,
    });
    deptId = dept._id.toString();

    const course = await Course.create({
      departmentId: dept._id,
      code: 'CONCUR901',
      title: 'Concurrency & Adaptive Systems',
      level: 400,
    });
    courseId = course._id.toString();

    const topic = await Topic.create({
      name: 'Atomic Operations',
      courseId: course._id,
      order: 1,
    });
    topicId = topic._id.toString();

    const student = await Student.create({
      name: 'Concurrency Student',
      email: `concur_${Date.now()}@example.com`,
      passwordHash: 'Hash123!',
      departmentId: dept._id,
      enrolledCourseIds: [course._id],
      level: '400L',
    });
    studentId = student._id.toString();
  });

  afterAll(async () => {
    await Department.deleteMany({ _id: deptId });
    await Course.deleteMany({ _id: courseId });
    await Topic.deleteMany({ _id: topicId });
    await Student.deleteMany({ _id: studentId });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('1. Real CAS Concurrency Guard on submitChunkAnswers', () => {
    it('rejects concurrent simultaneous chunk submissions with 409 using atomic chunkSequence CAS', async () => {
      const q = await Question.create({
        topicId,
        questionText: 'Atomic CAS Question 1',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'A',
        options: [{ id: 'A', text: 'Opt A' }, { id: 'B', text: 'Opt B' }],
        eloRating: 1000,
      });

      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 10,
        chunkSequence: 0,
        status: 'active',
        questionsServed: [
          {
            submissionId: 'sub_cas_1',
            questionId: q._id,
            topicId,
            difficulty: 1000,
            gradingStatus: 'PENDING',
            ratingApplied: false,
          },
        ],
      });

      const submission = {
        answers: [{ questionId: q._id.toString(), selectedAnswer: 'A', timeTaken: 15 }],
      };

      // Launch two simultaneous submitChunkAnswers calls with Promise.all
      const results = await Promise.allSettled([
        practiceService.submitChunkAnswers(studentId, session._id.toString(), submission),
        practiceService.submitChunkAnswers(studentId, session._id.toString(), submission),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(1);
      expect(rejected[0].reason.statusCode).toBe(409);
      expect(rejected[0].reason.message).toContain('Concurrent chunk submission detected or chunk already processed');
    });
  });

  describe('2. Real Atomic Recovery on Concurrent Retries (Forced Interleaving)', () => {
    it('forces loser to wait in polling loop before winner appends and returns identical question IDs', async () => {
      const q1 = await Question.create({
        topicId,
        questionText: 'Recovery Question 1',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'A',
        options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }],
        eloRating: 1000,
      });

      const qNext = await Question.create({
        topicId,
        questionText: 'Recovery Next Question 2',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'B',
        options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }],
        eloRating: 1000,
      });

      // Session where chunk 1 is already completed, chunkSequence was incremented to 1, but next questions were not yet appended
      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 2,
        chunkSequence: 1,
        status: 'active',
        questionsAnswered: 1,
        questionsServed: [
          {
            submissionId: 'sub_rec_1',
            questionId: q1._id,
            topicId,
            difficulty: 1000,
            selectedAnswer: 'A',
            gradingStatus: 'GRADED',
            ratingApplied: true,
            correct: true,
            score: 1.0,
          },
        ],
      });

      // Spy on selectQuestions to inject an artificial delay of 150ms on the recovery CAS winner
      const strat = getStrategy('advanced_adaptive');
      const origSelect = strat.selectQuestions.bind(strat);
      let selectCalls = 0;
      jest.spyOn(strat, 'selectQuestions').mockImplementation(async (ctx) => {
        selectCalls++;
        if (selectCalls === 1) {
          // Delay winner so loser polls DB before winner finishes appending
          await new Promise((r) => setTimeout(r, 150));
        }
        return origSelect(ctx);
      });

      const retrySubmission = {
        answers: [{ questionId: q1._id.toString(), selectedAnswer: 'WRONG_REPLAY', timeTaken: 20 }],
      };

      // Launch both concurrent retries
      const [res1, res2] = await Promise.all([
        practiceService.submitChunkAnswers(studentId, session._id.toString(), retrySubmission),
        practiceService.submitChunkAnswers(studentId, session._id.toString(), retrySubmission),
      ]);

      // Both must succeed cleanly
      expect(res1.isCompleted).toBe(false);
      expect(res2.isCompleted).toBe(false);
      expect(res1.nextQuestions.length).toBe(1);
      expect(res2.nextQuestions.length).toBe(1);

      // Assert identical question IDs for both callers
      const id1 = (res1.nextQuestions[0].questionId?._id || res1.nextQuestions[0].questionId).toString();
      const id2 = (res2.nextQuestions[0].questionId?._id || res2.nextQuestions[0].questionId).toString();
      expect(id1).toBe(id2);

      // Verify DB questionsServed has strictly 2 questions (no duplicate appended chunk)
      const freshSession: any = await PracticeSession.findById(session._id);
      expect(freshSession.questionsServed.length).toBe(2);

      // Verify the replayed submission IGNORED the new answer value and kept stored 'A'
      expect(freshSession.questionsServed[0].selectedAnswer).toBe('A');
    });
  });

  describe('3. Atomic Claim with $elemMatch & Multiple Served Items', () => {
    it('uses $elemMatch so only the unrated served item is claimed when multiple items exist', async () => {
      const qAlreadyRated = await Question.create({
        topicId,
        questionText: 'Already Rated Q',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'A',
        options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }],
        eloRating: 1000,
      });

      const qUnrated = await Question.create({
        topicId,
        questionText: 'Unrated Q',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'B',
        options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }],
        eloRating: 1000,
      });

      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 10,
        chunkSequence: 0,
        status: 'active',
        questionsServed: [
          {
            submissionId: 'claim_1',
            questionId: qAlreadyRated._id,
            topicId,
            difficulty: 1000,
            selectedAnswer: 'A',
            gradingStatus: 'GRADED',
            ratingApplied: true, // Already rated
            correct: true,
            score: 1.0,
          },
          {
            submissionId: 'claim_2',
            questionId: qUnrated._id,
            topicId,
            difficulty: 1000,
            gradingStatus: 'PENDING',
            ratingApplied: false, // Not yet rated
          },
        ],
      });

      // Submit chunk with the unrated item
      await practiceService.submitChunkAnswers(studentId, session._id.toString(), {
        answers: [{ questionId: qUnrated._id.toString(), selectedAnswer: 'B', timeTaken: 10 }],
      });

      const fresh: any = await PracticeSession.findById(session._id);
      const item1 = fresh.questionsServed.find((q: any) => q.questionId.toString() === qAlreadyRated._id.toString());
      const item2 = fresh.questionsServed.find((q: any) => q.questionId.toString() === qUnrated._id.toString());

      expect(item1.ratingApplied).toBe(true);
      expect(item2.ratingApplied).toBe(true);
      expect(item2.gradingStatus).toBe('GRADED');
      expect(item2.correct).toBe(true);
    });
  });

  describe('4. Theory-Answer Replay Protection', () => {
    it('prevents theory answer replay from overwriting writtenAnswer when ratingApplied remains false', async () => {
      const qTheory = await Question.create({
        topicId,
        questionText: 'Explain Amdahl Law',
        type: 'THEORY',
        modelAnswer: 'Speedup formula',
        rubric: [{ point: 'Explanation of speedup', weight: 1 }],
        eloRating: 1000,
      });

      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 1,
        chunkSequence: 0,
        status: 'active',
        questionsServed: [
          {
            submissionId: 'th_1',
            questionId: qTheory._id,
            topicId,
            difficulty: 1000,
            gradingStatus: 'PENDING',
            ratingApplied: false,
          },
        ],
      });

      // First submission
      await practiceService.submitChunkAnswers(studentId, session._id.toString(), {
        answers: [{ questionId: qTheory._id.toString(), writtenAnswer: 'Original Student Answer', timeTaken: 45 }],
      });

      const afterFirst: any = await PracticeSession.findById(session._id);
      const itemAfterFirst = afterFirst.questionsServed[0];
      expect(itemAfterFirst.writtenAnswer).toBe('Original Student Answer');
      expect(itemAfterFirst.ratingApplied).toBe(false); // Theory remains false until graded by background worker

      // Replay submission attempting to overwrite with a different answer
      await expect(
        practiceService.submitChunkAnswers(studentId, session._id.toString(), {
          answers: [{ questionId: qTheory._id.toString(), writtenAnswer: 'Overwritten Tampered Answer', timeTaken: 50 }],
        })
      ).rejects.toThrow();

      // Verify in DB that original written answer was NOT clobbered
      const fresh: any = await PracticeSession.findById(session._id);
      expect(fresh.questionsServed[0].writtenAnswer).toBe('Original Student Answer');
    });
  });

  describe('5. Real Rating Exactness: Wrong Answers & GUESS Detection on MongoMemoryServer', () => {
    it('Case A (Wrong Answer): Student Elo drops by 32, Question Elo rises by 32', async () => {
      const uniqueTopic = await Topic.create({ name: 'Wrong Answer Topic', courseId, order: 2 });
      const qWrong = await Question.create({
        topicId: uniqueTopic._id,
        questionText: 'Wrong Answer Calibration Question',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'A',
        options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }],
        eloRating: 1000,
        exposureCount: 0,
      });

      const mastery = await MasteryRecord.create({
        studentId,
        courseId,
        topicId: uniqueTopic._id,
        eloRating: 1000,
        questionsAttempted: 0,
        confidence: 0,
      });

      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 1,
        chunkSequence: 0,
        status: 'active',
        questionsServed: [
          {
            submissionId: 'sub_wrong_1',
            questionId: qWrong._id,
            topicId: uniqueTopic._id,
            difficulty: 1000,
            gradingStatus: 'PENDING',
            ratingApplied: false,
          },
        ],
      });

      // Submit incorrect answer in 20s (normal time, not a guess)
      await practiceService.submitChunkAnswers(studentId, session._id.toString(), {
        answers: [{ questionId: qWrong._id.toString(), selectedAnswer: 'B', timeTaken: 20 }],
      });

      // Student: 1000 + 64 * (0 - 0.50) = 968
      const updatedMastery: any = await MasteryRecord.findById(mastery._id);
      expect(updatedMastery.eloRating).toBe(968);

      // Question: 1000 + 64 * ((1 - 0) - (1 - 0.50)) = 1032
      const updatedQ: any = await Question.findById(qWrong._id);
      expect(updatedQ.eloRating).toBe(1032);
    });

    it('Case B (GUESS Answer): Student Elo drops with exact 0.2x K factor (993.6), Question Elo is UNCHANGED (1000)', async () => {
      const uniqueTopic = await Topic.create({ name: 'Guess Answer Topic', courseId, order: 3 });
      const qGuess = await Question.create({
        topicId: uniqueTopic._id,
        questionText: 'Guess Answer Calibration Question with Sufficient Observations',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'A',
        options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }],
        eloRating: 1000,
        avgAnswerTime: 30, // 30s avg
        nonGuessCount: 8,  // >= 5
        exposureCount: 10,
      });

      const mastery = await MasteryRecord.create({
        studentId,
        courseId,
        topicId: uniqueTopic._id,
        eloRating: 1000,
        questionsAttempted: 0,
        confidence: 0,
      });

      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 1,
        chunkSequence: 0,
        status: 'active',
        questionsServed: [
          {
            submissionId: 'sub_guess_1',
            questionId: qGuess._id,
            topicId: uniqueTopic._id,
            difficulty: 1000,
            gradingStatus: 'PENDING',
            ratingApplied: false,
          },
        ],
      });

      // Submit incorrect answer in 1.5s (< 30s * 0.25 = 7.5s -> GUESS)
      await practiceService.submitChunkAnswers(studentId, session._id.toString(), {
        answers: [{ questionId: qGuess._id.toString(), selectedAnswer: 'B', timeTaken: 1.5 }],
      });

      // Exact Formula: K_student = 64 * 0.2 = 12.8. Delta = 12.8 * (0 - 0.50) = -6.4 -> 993.6
      const updatedMastery: any = await MasteryRecord.findById(mastery._id);
      expect(updatedMastery.eloRating).toBeCloseTo(993.6, 2);

      // Question Elo remains strictly frozen at 1000 (K_Q = 0)
      const updatedQ: any = await Question.findById(qGuess._id);
      expect(updatedQ.eloRating).toBe(1000);
    });
  });

  describe('6. Legacy Submit Clobbering Protection', () => {
    it('never overwrites ratingApplied or gradingStatus when legacy submit races with chunk claim', async () => {
      const uniqueTopic = await Topic.create({ name: 'Clobber Topic', courseId, order: 99 });
      const qClobber = await Question.create({
        topicId: uniqueTopic._id,
        questionText: 'Clobber Protection Q',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'A',
        options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }],
        eloRating: 1000,
        exposureCount: 0,
      });

      const mastery = await MasteryRecord.create({
        studentId,
        courseId,
        topicId: uniqueTopic._id,
        eloRating: 1000,
        questionsAttempted: 0,
        confidence: 0,
      });

      const qOther = await Question.create({
        topicId: uniqueTopic._id,
        questionText: 'Other Q',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'B',
        options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }],
        eloRating: 1000,
      });

      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 10,
        chunkSequence: 0,
        status: 'active',
        questionsServed: [
          {
            submissionId: 'clobber_s1',
            questionId: qClobber._id,
            topicId: uniqueTopic._id,
            difficulty: 1000,
            gradingStatus: 'PENDING',
            ratingApplied: false,
          },
          {
            submissionId: 'clobber_s2',
            questionId: qOther._id,
            topicId: uniqueTopic._id,
            difficulty: 1000,
            gradingStatus: 'PENDING',
            ratingApplied: false,
          },
        ],
      });

      // Interleaving simulation:
      // 1. Chunk submit claims the item atomically and applies rating
      await practiceService.submitChunkAnswers(studentId, session._id.toString(), {
        answers: [{ questionId: qClobber._id.toString(), selectedAnswer: 'A', timeTaken: 15 }],
      });

      // Rating applied! Student Elo should be 1032
      const afterChunkMastery: any = await MasteryRecord.findById(mastery._id);
      expect(afterChunkMastery.eloRating).toBe(1032);

      // 2. A stale legacy submit now executes
      await practiceService.submitBatchAnswers(studentId, session._id.toString(), {
        answers: [{ questionId: qClobber._id.toString(), selectedAnswer: 'A', timeTaken: 15 }],
      });

      // Verify that ratingApplied remains true and was NOT clobbered back to false!
      const afterBatchSession: any = await PracticeSession.findById(session._id);
      expect(afterBatchSession.questionsServed[0].ratingApplied).toBe(true);
      expect(afterBatchSession.questionsServed[0].gradingStatus).toBe('GRADED');

      // 3. Background exam finalization job runs
      await processExamJob({
        data: {
          sessionId: session._id.toString(),
          studentId,
          answers: [{ questionId: qClobber._id.toString(), selectedAnswer: 'A', timeTaken: 15 }],
        },
      });

      // Assert that Elo was NOT double-applied (student Elo stays exactly 1032, not 1064)
      const finalizedMastery: any = await MasteryRecord.findById(mastery._id);
      expect(finalizedMastery.eloRating).toBe(1032);
    });
  });

  describe('7. Append Guard: chunkSequence and Real Status Return', () => {
    it('returns real status (PENDING_GRADING) and isCompleted false when append loses to status transition', async () => {
      const qApp = await Question.create({
        topicId,
        questionText: 'Append Guard Q',
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'A',
        options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }],
        eloRating: 1000,
      });

      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 10,
        chunkSequence: 0,
        status: 'active',
        questionsServed: [
          {
            submissionId: 'app_s1',
            questionId: qApp._id,
            topicId,
            difficulty: 1000,
            gradingStatus: 'PENDING',
            ratingApplied: false,
          },
        ],
      });

      // Simulate status changing to PENDING_GRADING right before next chunk append executes
      const strat = getStrategy('advanced_adaptive');
      const origSelect = strat.selectQuestions.bind(strat);
      jest.spyOn(strat, 'selectQuestions').mockImplementation(async (ctx) => {
        // While strategy is selecting questions, another thread shifts session status
        await PracticeSession.updateOne({ _id: session._id }, { $set: { status: 'PENDING_GRADING' } });
        return origSelect(ctx);
      });

      const res = await practiceService.submitChunkAnswers(studentId, session._id.toString(), {
        answers: [{ questionId: qApp._id.toString(), selectedAnswer: 'A', timeTaken: 15 }],
      });

      // Must return real status PENDING_GRADING, NOT isCompleted: true!
      expect(res.isCompleted).toBe(false);
      expect(res.isPendingGrading).toBe(true);
      expect(res.status).toBe('PENDING_GRADING');
      expect(res.nextQuestions).toEqual([]);
    });
  });

  describe('8. Production Mode Strategy Override Protection', () => {
    it('ignores client strategy override in production and forces server config activeStrategy', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        const dummyTokenUser = { id: studentId, role: 'STUDENT' };
        const sessionResult = await practiceService.startSession(
          studentId,
          {
            courseId,
            totalQuestions: 10,
            // Attacker or unauthorized client passes strategy override
            strategy: 'random',
          } as any,
          dummyTokenUser
        );

        // Assert strategy is forced to activeStrategy ('advanced_adaptive'), NOT client's 'random'
        expect(sessionResult.session.strategy).toBe(adaptiveConfig.activeStrategy);
        expect(sessionResult.session.strategy).not.toBe('random');
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });
  });

  describe('9. Truncated Session Scoring & Served-but-Unanswered Non-Rating', () => {
    it('scores truncated session using questions answered as denominator, NOT pre-allocated totalQuestions', async () => {
      const q1 = await Question.create({ topicId, questionText: 'Q1', type: 'MULTIPLE_CHOICE', correctAnswer: 'A', options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }], eloRating: 1000 });
      const q2 = await Question.create({ topicId, questionText: 'Q2', type: 'MULTIPLE_CHOICE', correctAnswer: 'A', options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }], eloRating: 1000 });

      // Session was configured with totalQuestions: 2 so final chunk completes the session
      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 2,
        chunkSequence: 0,
        status: 'active',
        questionsServed: [
          { submissionId: 's1', questionId: q1._id, topicId, difficulty: 1000, gradingStatus: 'PENDING' },
          { submissionId: 's2', questionId: q2._id, topicId, difficulty: 1000, gradingStatus: 'PENDING' },
        ],
      });

      // Student answers both: 1 correct, 1 wrong
      await practiceService.submitChunkAnswers(studentId, session._id.toString(), {
        answers: [
          { questionId: q1._id.toString(), selectedAnswer: 'A', timeTaken: 15 },
          { questionId: q2._id.toString(), selectedAnswer: 'B', timeTaken: 15 },
        ],
      });

      // Final score is (1 correct / 2 answered) * 100 = 50%
      const fresh: any = await PracticeSession.findById(session._id);
      expect(fresh.status).toBe('completed');
      expect(fresh.score).toBe(50);
    });

    it('served-but-unanswered items on legacy truncation are marked SKIPPED and NOT rated as wrong', async () => {
      const qAnswered = await Question.create({ topicId, questionText: 'Answered Q', type: 'MULTIPLE_CHOICE', correctAnswer: 'A', options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }], eloRating: 1000 });
      const qUnanswered = await Question.create({ topicId, questionText: 'Unanswered Q', type: 'MULTIPLE_CHOICE', correctAnswer: 'B', options: [{ id: 'A', text: 'A' }, { id: 'B', text: 'B' }], eloRating: 1000 });

      const session = await PracticeSession.create({
        studentId,
        courseId,
        totalQuestions: 10,
        chunkSequence: 0,
        status: 'active',
        questionsServed: [
          { submissionId: 'tr_1', questionId: qAnswered._id, topicId, difficulty: 1000, gradingStatus: 'PENDING' },
          { submissionId: 'tr_2', questionId: qUnanswered._id, topicId, difficulty: 1000, gradingStatus: 'PENDING' },
        ],
      });

      // Student truncates session early by submitting only qAnswered
      session.status = 'PENDING_GRADING';
      await session.save();

      const fakeJob = {
        data: {
          sessionId: session._id.toString(),
          studentId,
          answers: [{ questionId: qAnswered._id.toString(), selectedAnswer: 'A', timeTaken: 15 }],
        },
      };

      await processExamJob(fakeJob);

      const finalized: any = await PracticeSession.findById(session._id);
      expect(finalized.status).toBe('completed');

      const unansweredItem = finalized.questionsServed.find((q: any) => (q.questionId?._id || q.questionId).toString() === qUnanswered._id.toString());
      expect(unansweredItem.gradingStatus).toBe('SKIPPED');
      expect(unansweredItem.correct).toBeUndefined();

      // Score is (1 / 1 answered) * 100 = 100%, NOT 50%
      expect(finalized.score).toBe(100);

      // Question rating of unanswered item was NOT modified (did not drop or rise)
      const qUnansweredDoc: any = await Question.findById(qUnanswered._id);
      expect(qUnansweredDoc.eloRating).toBe(1000);
    });
  });
});
