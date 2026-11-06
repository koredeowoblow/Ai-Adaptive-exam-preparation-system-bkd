import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import app from '../src/app';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env';
import { Student } from '../src/models/student.model';
import { Course } from '../src/models/course.model';
import { Topic } from '../src/models/topic.model';
import { Department } from '../src/models/department.model';
import { PracticeSession } from '../src/models/practice.model';
import { ScoreSnapshot } from '../src/models/scoreSnapshot.model';
import { AdaptiveDecisionLog } from '../src/models/adaptiveDecisionLog.model';
import { MasteryRecord } from '../src/models/mastery.model';
import { ReviewCard } from '../src/models/reviewDeck.model';
import { Question } from '../src/models/question.model';
import { streakService } from '../src/services/streak.service';

describe('Milestone 3: Student Experience Backend Integration Tests', () => {
  let studentA: any;
  let studentB: any;
  let tokenA: string;
  let tokenB: string;
  let dept: any;
  let course: any;
  let topic1: any;
  let topic2: any;
  let q1: any;
  let q2: any;

  beforeAll(async () => {
    dept = await Department.create({
      name: 'Computer Engineering',
      createdBy: new Types.ObjectId(),
    });

    course = await Course.create({
      code: 'CPE402',
      title: 'Digital Signal Processing',
      departmentId: dept._id,
      level: 400,
    });

    topic1 = await Topic.create({
      name: 'Fourier Transforms',
      courseId: course._id,
      order: 1,
    });

    topic2 = await Topic.create({
      name: 'IIR Filters',
      courseId: course._id,
      order: 2,
    });

    q1 = await Question.create({
      topicId: topic1._id,
      questionText: 'What is the DTFT of an impulse sequence delta[n]?',
      type: 'MULTIPLE_CHOICE',
      correctAnswer: 'A',
      options: [{ id: 'A', text: '1' }, { id: 'B', text: '0' }],
      eloRating: 1000,
    });

    q2 = await Question.create({
      topicId: topic2._id,
      questionText: 'Which filter type exhibits poles within the unit circle?',
      type: 'MULTIPLE_CHOICE',
      correctAnswer: 'B',
      options: [{ id: 'A', text: 'Unstable IIR' }, { id: 'B', text: 'Stable IIR' }],
      eloRating: 1050,
    });

    studentA = await Student.create({
      name: 'Ayomide Adeyemi',
      email: 'ayomide@lasustech.edu.ng',
      passwordHash: 'hash123',
      departmentId: dept._id,
      level: '400L',
      enrolledCourseIds: [course._id],
      targetScore: 75,
      targetGrade: 'A',
    });

    studentB = await Student.create({
      name: 'Babatunde Bello',
      email: 'babatunde@lasustech.edu.ng',
      passwordHash: 'hash123',
      departmentId: dept._id,
      level: '400L',
      enrolledCourseIds: [course._id],
    });

    tokenA = jwt.sign({ id: studentA._id.toString(), email: studentA.email, role: 'student' }, env.JWT_SECRET, { expiresIn: '1h' });
    tokenB = jwt.sign({ id: studentB._id.toString(), email: studentB.email, role: 'student' }, env.JWT_SECRET, { expiresIn: '1h' });
  });

  describe('1. GET /api/v1/practice-sessions/:id/summary', () => {
    let sessionA: any;

    beforeAll(async () => {
      // Create completed practice session for Student A
      sessionA = await PracticeSession.create({
        studentId: studentA._id,
        courseId: course._id,
        status: 'completed',
        mode: 'quick',
        totalQuestions: 2,
        questionsAnswered: 2,
        correctAnswers: 2,
        score: 100,
        questionsServed: [
          {
            submissionId: 'sub_1',
            questionId: q1._id,
            topicId: topic1._id,
            difficulty: 1000,
            selectedAnswer: 'A',
            gradingStatus: 'GRADED',
            ratingApplied: true,
            correct: true,
            score: 1.0,
          },
          {
            submissionId: 'sub_2',
            questionId: q2._id,
            topicId: topic2._id,
            difficulty: 1050,
            selectedAnswer: 'B',
            gradingStatus: 'GRADED',
            ratingApplied: true,
            correct: true,
            score: 1.0,
          },
        ],
      });

      // Create previous baseline snapshot
      await ScoreSnapshot.create({
        sessionId: new Types.ObjectId(),
        studentId: studentA._id,
        courseId: course._id,
        predictedScore: 68.0,
        confidenceRange: { min: 62.0, max: 74.0, margin: 6.0 },
        gradeBand: { letter: 'B', gradePoint: 4.0, remark: 'Very Good' },
        status: 'VALID',
        coverage: 0.8,
        topicBreakdown: [],
        createdAt: new Date(Date.now() - 3600000),
      });

      // Create current session snapshot
      await ScoreSnapshot.create({
        sessionId: sessionA._id,
        studentId: studentA._id,
        courseId: course._id,
        predictedScore: 73.5,
        confidenceRange: { min: 68.5, max: 78.5, margin: 5.0 },
        gradeBand: { letter: 'A', gradePoint: 5.0, remark: 'Excellent' },
        status: 'VALID',
        coverage: 0.9,
        topicBreakdown: [],
      });
    });

    it('returns score change, predicted score, grade band, and topics improved for session owner', async () => {
      const res = await request(app)
        .get(`/api/v1/practice-sessions/${sessionA._id}/summary`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      const data = res.body.data;
      expect(data.predictedScore).toBe(73.5);
      expect(data.gradeBand.letter).toBe('A');
      expect(data.scoreDelta).toBe(5.5); // 73.5 - 68.0 = +5.5 marks
      expect(data.accuracy).toBe(100);
      expect(data.topicsImproved.length).toBeGreaterThan(0);
      expect(data.feedback).toContain('Outstanding performance');
    });

    it('enforces IDOR: Student B is forbidden (403) from viewing Student A session summary', async () => {
      const res = await request(app)
        .get(`/api/v1/practice-sessions/${sessionA._id}/summary`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(403);

      expect(res.body.success).toBe(false);
    });
  });

  describe('2. PUT /api/v1/students/target-score & GET /api/v1/students/target-progress', () => {
    it('updates student target score and grade preferences', async () => {
      const res = await request(app)
        .put('/api/v1/students/target-score')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          targetScore: 80,
          targetGrade: 'A',
          targetExamDate: '2026-12-15',
        })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.targetScore).toBe(80);
      expect(res.body.data.targetGrade).toBe('A');
    });

    it('rejects invalid target score outside 0-100 range with 400', async () => {
      await request(app)
        .put('/api/v1/students/target-score')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ targetScore: 120 })
        .expect(400);
    });

    it('computes marks remaining to target and score progress history', async () => {
      const res = await request(app)
        .get('/api/v1/students/target-progress')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      const data = res.body.data;
      expect(data.targetScore).toBe(80);
      expect(data.currentScore).toBe(73.5);
      expect(data.marksRemaining).toBe(6.5); // 80 - 73.5 = 6.5 marks
      expect(data.targetReached).toBe(false);
      expect(data.history.length).toBeGreaterThan(0);
      expect(data.recommendation).toBeDefined();
    });
  });

  describe('3. GET /api/v1/study-plans/daily', () => {
    beforeAll(async () => {
      // Seed weak mastery for Fourier Transforms (Elo 950 vs IIR Filters 1100)
      await MasteryRecord.create({
        studentId: studentA._id,
        courseId: course._id,
        topicId: topic1._id,
        eloRating: 950,
      });

      await MasteryRecord.create({
        studentId: studentA._id,
        courseId: course._id,
        topicId: topic2._id,
        eloRating: 1100,
      });

      // Seed a due Leitner card
      await ReviewCard.create({
        studentId: studentA._id,
        courseId: course._id,
        topicId: topic1._id,
        questionId: q1._id,
        box: 1,
        nextReviewDate: new Date(Date.now() - 3600000), // Due in the past
      });
    });

    it('resolves weak topic, due flashcards, and structured 20-min daily checklist', async () => {
      const res = await request(app)
        .get('/api/v1/study-plans/daily')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      const data = res.body.data;
      expect(data.estimatedMinutes).toBe(20);
      expect(data.weakTopic.topicId.toString()).toBe(topic1._id.toString()); // Identified 950 Elo topic
      expect(data.dueReviewCardsCount).toBe(1);
      expect(data.recommendedSession.timeBudgetSeconds).toBe(1200);
      expect(data.checklist.length).toBe(3);
    });
  });

  describe('4. GET /api/v1/students/streak-and-milestones', () => {
    beforeAll(async () => {
      await streakService.recordActivity(studentA._id.toString());
    });

    it('returns active study streak and unlocked milestone badges', async () => {
      const res = await request(app)
        .get('/api/v1/students/streak-and-milestones')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      const data = res.body.data;
      expect(data.streak.current).toBeGreaterThanOrEqual(1);
      expect(data.stats.completedSessions).toBeGreaterThanOrEqual(1);
      expect(data.milestones.find((m: any) => m.id === 'first_session').unlocked).toBe(true);
    });
  });

  describe('5. GET /api/v1/practice-sessions/:id/decision-log', () => {
    let sessionWithDecisions: any;

    beforeAll(async () => {
      sessionWithDecisions = await PracticeSession.create({
        studentId: studentA._id,
        courseId: course._id,
        status: 'active',
        mode: 'quick',
        strategy: 'advanced_adaptive',
        chunkSequence: 1,
        totalQuestions: 2,
        questionsServed: [],
      });

      await AdaptiveDecisionLog.create({
        sessionId: sessionWithDecisions._id,
        studentId: studentA._id,
        courseId: course._id,
        questionId: q1._id,
        topicId: topic1._id,
        strategy: 'advanced_adaptive',
        bucket: 'optimal',
        studentElo: 1000,
        targetElo: 853,
        questionElo: 1000,
        mode: 'quick',
        flags: ['PRIMARY_TARGET'],
        reason: 'Selected optimal difficulty for 70% target success rate',
      });
    });

    it('returns full selection decisions and audit metrics for the session owner', async () => {
      const res = await request(app)
        .get(`/api/v1/practice-sessions/${sessionWithDecisions._id}/decision-log`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      const data = res.body.data;
      expect(data.totalDecisions).toBe(1);
      expect(data.bucketBreakdown.optimal).toBe(1);
      expect(data.decisions[0].bucket).toBe('optimal');
      expect(data.decisions[0].targetElo).toBe(853);
    });

    it('enforces IDOR: Student B cannot view Student A decision log (403)', async () => {
      const res = await request(app)
        .get(`/api/v1/practice-sessions/${sessionWithDecisions._id}/decision-log`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(403);

      expect(res.body.success).toBe(false);
    });
  });
});
