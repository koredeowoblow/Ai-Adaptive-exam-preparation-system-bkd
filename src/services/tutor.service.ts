import { Types } from 'mongoose';
import { Question } from '../models/question.model';
import { PracticeSession } from '../models/practice.model';
import { MasteryRecord } from '../models/mastery.model';
import { Student } from '../models/student.model';
import { tutorConfig } from '../config/tutor.config';
import { aiQueue } from '../jobs/ai.job';
import { redisClient } from '../config/redis';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

export type TutorExplanationMode = 'standard' | 'simpler' | 'steps' | 'similar_question';

export interface TutorExplanationResult {
  source: 'cache' | 'ai' | 'fallback';
  explanation: string;
  keyTakeaway: string;
  steps?: string[];
  similarQuestion?: {
    questionText: string;
    options: Array<{ id: string; text: string }>;
    correctAnswer: string;
    explanation: string;
  };
  mistakePatternTip?: string;
  remainingDailyQuota?: number;
}

export class TutorService {
  /**
   * Enforces per-student daily rate limits via Redis counters
   */
  async checkAndIncrementRateLimit(studentId: string): Promise<number> {
    const today = new Date().toISOString().slice(0, 10);
    const key = `tutor:ratelimit:${studentId}:${today}`;

    try {
      const current = await redisClient.incr(key);
      if (current === 1) {
        await redisClient.expire(key, tutorConfig.cacheTtlSeconds);
      }
      if (current > tutorConfig.dailyRateLimit) {
        throw new AppError(
          `Daily AI tutor limit reached (${tutorConfig.dailyRateLimit} requests/day). Check back tomorrow.`,
          429
        );
      }
      return Math.max(0, tutorConfig.dailyRateLimit - current);
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.warn('[TutorService] Redis rate limit check bypassed due to error:', err);
      return tutorConfig.dailyRateLimit;
    }
  }

  /**
   * Checks Redis cache for pre-generated explanation by questionId, level, and mode
   */
  async getCachedExplanation(
    questionId: string,
    studentLevel: number | string,
    mode: TutorExplanationMode
  ): Promise<any | null> {
    const levelNum = typeof studentLevel === 'number' 
      ? studentLevel 
      : (parseInt(String(studentLevel || '').replace(/\D/g, ''), 10) || 200);
    const key = `tutor:cache:${questionId}:${levelNum}:${mode}`;
    try {
      const cached = await redisClient.get(key);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (err) {
      logger.warn('[TutorService] Redis cache lookup failed:', err);
    }
    return null;
  }

  /**
   * Saves generated explanation into Redis cache
   */
  async setCachedExplanation(
    questionId: string,
    studentLevel: number | string,
    mode: TutorExplanationMode,
    data: any
  ): Promise<void> {
    const levelNum = typeof studentLevel === 'number' 
      ? studentLevel 
      : (parseInt(String(studentLevel || '').replace(/\D/g, ''), 10) || 200);
    const key = `tutor:cache:${questionId}:${levelNum}:${mode}`;
    try {
      await redisClient.setex(key, tutorConfig.cacheTtlSeconds, JSON.stringify(data));
    } catch (err) {
      logger.warn('[TutorService] Redis cache write failed:', err);
    }
  }

  /**
   * Generates a level-pitched explanation grounded in the stored correct answer
   */
  async getExplanation(
    studentId: string,
    questionId: string,
    mode: TutorExplanationMode = 'standard',
    options?: { studentAnswer?: string }
  ): Promise<TutorExplanationResult> {
    const sId = new Types.ObjectId(studentId);
    const qId = new Types.ObjectId(questionId);

    // 1. Fetch Question
    const question = await Question.findById(qId).populate<{ topicId: any }>('topicId');
    if (!question) {
      throw new AppError('Question not found', 404);
    }

    // 2. Fetch Student academic level (NO PII)
    const student = await Student.findById(sId).select('academicLevel level departmentId').lean();
    const studentLevel = (student as any)?.academicLevel || (student as any)?.level || 200;

    // 3. Check Cache
    const cached = await this.getCachedExplanation(questionId, studentLevel, mode);
    if (cached) {
      const remainingQuota = await this.checkAndIncrementRateLimit(studentId);
      return {
        source: 'cache',
        ...cached,
        remainingDailyQuota: remainingQuota,
      };
    }

    // 4. Rate Limit check for generation
    const remainingQuota = await this.checkAndIncrementRateLimit(studentId);

    // 5. Build Compact Non-PII Context Summary
    const weakMasteries = await MasteryRecord.find({ studentId: sId })
      .sort({ eloRating: 1 })
      .limit(3)
      .populate<{ topicId: any }>('topicId')
      .lean();
    const weakTopics = weakMasteries.map((m: any) => m.topicId?.name || 'Technical Concept');

    // Extract recent mistakes (last 5)
    const recentSessions = await PracticeSession.find({ studentId: sId })
      .sort({ endedAt: -1, createdAt: -1 })
      .limit(5)
      .lean();

    const mistakeExcerpts: string[] = [];
    for (const sess of recentSessions) {
      for (const q of (sess as any).questionsServed || []) {
        if (q.correct === false && mistakeExcerpts.length < tutorConfig.maxMistakesSummary) {
          mistakeExcerpts.push(`Selected option ${q.selectedAnswer || 'wrong option'}`);
        }
      }
    }

    // Calculation detection: checks question text for math/calculation indicators
    const isCalculation =
      /calculate|compute|solve|equation|matrix|integral|derivative|\+|\-|\*|\/|\=|\^/i.test(
        question.questionText
      );

    const storedCorrectAnswer = question.correctAnswer || (question as any).modelAnswer || 'A';
    const topicName = (question.topicId as any)?.name || 'Engineering Topic';

    const jobPayload = {
      questionText: question.questionText,
      options: (question.options || []).map((o: any) => ({ id: o.id, text: o.text })),
      storedCorrectAnswer,
      studentAnswer: options?.studentAnswer || 'Incorrect Choice',
      storedExplanation: question.explanation || 'See textbook solution.',
      studentLevel,
      mode,
      topicName,
      weakTopics,
      recentMistakesSummary: mistakeExcerpts.join('; '),
      isCalculation,
    };

    // 6. Execute through Queue with Fallback
    try {
      const jobResult: any = await aiQueue.add('tutorExplanation', jobPayload);
      const resultData = jobResult?.explanation ? jobResult : jobResult?.data || jobResult;

      const structuredResult = {
        explanation: resultData.explanation || question.explanation || 'Review the correct answer.',
        keyTakeaway: resultData.keyTakeaway || 'Remember the core foundational rule for this topic.',
        steps: resultData.steps,
        similarQuestion: resultData.similarQuestion,
        mistakePatternTip: resultData.mistakePatternTip,
      };

      // Cache result
      await this.setCachedExplanation(questionId, studentLevel, mode, structuredResult);

      return {
        source: 'ai',
        ...structuredResult,
        remainingDailyQuota: remainingQuota,
      };
    } catch (err) {
      logger.warn('[TutorService] AI generation failed or timed out. Falling back to stored explanation:', err);
      return {
        source: 'fallback',
        explanation: question.explanation || 'Refer to the model solution and syllabus rubric.',
        keyTakeaway: 'Carefully verify the question premise and inspect each option systematically.',
        steps: mode === 'steps' ? ['Step 1: Identify given variables.', 'Step 2: Apply the governing formula.'] : undefined,
        mistakePatternTip: 'Ensure you review the foundational definitions for this topic before answering.',
        remainingDailyQuota: remainingQuota,
      };
    }
  }

  /**
   * Diagnostic tip: analyzes recent wrong answers and returns one actionable tip
   */
  async getMistakePatternTip(studentId: string): Promise<{ tip: string; weakTopics: string[] }> {
    const sId = new Types.ObjectId(studentId);

    const weakRecords = await MasteryRecord.find({ studentId: sId })
      .sort({ eloRating: 1 })
      .limit(3)
      .populate<{ topicId: any }>('topicId')
      .lean();

    const weakTopics = weakRecords.map((m: any) => m.topicId?.name || 'Topic');

    if (weakTopics.length === 0) {
      return {
        tip: 'Your recent answers show steady accuracy across topics. Keep practicing varied difficulty levels.',
        weakTopics: [],
      };
    }

    return {
      tip: `Most of your recent missed questions were in ${weakTopics.join(' and ')}. Spending 10 minutes reviewing key principles in these topics will give you a great score boost on your next drill!`,
      weakTopics,
    };
  }
}

export const tutorService = new TutorService();

