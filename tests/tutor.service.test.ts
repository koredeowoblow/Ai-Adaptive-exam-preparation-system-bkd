import mongoose from 'mongoose';
import { tutorService } from '../src/services/tutor.service';
import { Question } from '../src/models/question.model';
import { Student } from '../src/models/student.model';
import { Course } from '../src/models/course.model';
import { Topic } from '../src/models/topic.model';
import { Department } from '../src/models/department.model';
import { aiQueue } from '../src/jobs/ai.job';
import { redisClient } from '../src/config/redis';
import { tutorConfig } from '../src/config/tutor.config';

describe('Milestone 2: LLM Tutor Layer Tests', () => {
  let studentId: string;
  let courseId: string;
  let topicId: string;
  let questionId: string;

  beforeAll(async () => {
    const dept = await Department.create({
      name: 'Tutor Test Dept',
      createdBy: new mongoose.Types.ObjectId(),
    });

    const course = await Course.create({
      code: 'TUT401',
      title: 'Tutor Engineering Test',
      departmentId: dept._id,
      level: 400,
    });
    courseId = course._id.toString();

    const topic = await Topic.create({
      name: 'Feedback Amplifiers',
      courseId: course._id,
      order: 1,
    });
    topicId = topic._id.toString();

    const student: any = await Student.create({
      name: 'Tutor Student',
      email: `tutor_student_${Date.now()}@test.edu`,
      passwordHash: 'hash123',
      departmentId: dept._id,
      roleIds: [],
      level: '400L',
      enrolledCourseIds: [course._id],
    });
    studentId = student._id.toString();

    const question = await Question.create({
      topicId: topic._id,
      questionText: 'Calculate the closed-loop voltage gain if open-loop gain A = 1000 and feedback factor beta = 0.09.',
      type: 'MULTIPLE_CHOICE',
      correctAnswer: 'A',
      explanation: 'Closed loop gain Af = A / (1 + A * beta) = 1000 / (1 + 90) = 10.99 (approx 11).',
      options: [
        { id: 'A', text: '11' },
        { id: 'B', text: '90' },
        { id: 'C', text: '100' },
        { id: 'D', text: '1000' },
      ],
      eloRating: 1100,
    });
    questionId = question._id.toString();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
  });

  it('1. Generates and returns AI tutor explanation grounded in stored correct answer', async () => {
    jest.spyOn(aiQueue, 'add').mockResolvedValueOnce({
      explanation: 'Using the negative feedback formula, Af = A / (1 + A * beta). Therefore, option A is mathematically correct.',
      keyTakeaway: 'Negative feedback stabilizes closed loop gain to approximately 1 / beta for large open-loop gains.',
      steps: ['Step 1: Compute 1 + A*beta = 91.', 'Step 2: Divide 1000 by 91 = 10.99.'],
      mistakePatternTip: 'Avoid confusing open loop gain with feedback desensitivity factor.',
    } as any);

    const result = await tutorService.getExplanation(studentId, questionId, 'steps');

    expect(result.source).toBe('ai');
    expect(result.explanation).toContain('option A is mathematically correct');
    expect(result.keyTakeaway).toBeDefined();
    expect(result.steps).toBeDefined();
    expect(result.steps?.length).toBe(2);
  });

  it('2. Cache Hit: returns cached explanation on second call without re-invoking AI queue', async () => {
    // Prime cache directly
    const cachedData = {
      explanation: 'Cached closed loop explanation.',
      keyTakeaway: 'Gain is stabilized.',
      steps: ['Cached Step 1'],
    };
    await tutorService.setCachedExplanation(questionId, 400, 'simpler', cachedData);

    const queueSpy = jest.spyOn(aiQueue, 'add');

    const result = await tutorService.getExplanation(studentId, questionId, 'simpler');

    expect(result.source).toBe('cache');
    expect(result.explanation).toBe('Cached closed loop explanation.');
    expect(queueSpy).not.toHaveBeenCalled();
  });

  it('3. Fallback: gracefully falls back to stored textbook explanation on queue error or timeout', async () => {
    jest.spyOn(aiQueue, 'add').mockRejectedValueOnce(new Error('AI Queue Timeout after 15000ms'));

    const result = await tutorService.getExplanation(studentId, questionId, 'standard');

    expect(result.source).toBe('fallback');
    expect(result.explanation).toContain('Closed loop gain Af = A / (1 + A * beta)');
    expect(result.keyTakeaway).toBeDefined();
  });

  it('4. Daily Rate Limit: throws 429 when daily rate limit quota is exceeded', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const key = `tutor:ratelimit:${studentId}:${today}`;

    // Set counter above daily limit
    await redisClient.set(key, (tutorConfig.dailyRateLimit + 1).toString());

    await expect(
      tutorService.getExplanation(studentId, questionId, 'standard')
    ).rejects.toThrow(/Daily AI tutor limit reached/);

    // Clean up key
    await redisClient.del(key);
  });

  it('5. Mistake Pattern Diagnostic: returns compact actionable tip from student mastery data', async () => {
    const diagnostic = await tutorService.getMistakePatternTip(studentId);
    expect(diagnostic).toBeDefined();
    expect(typeof diagnostic.tip).toBe('string');
    expect(diagnostic.tip.length).toBeGreaterThan(10);
  });
});

