import { Types } from 'mongoose';
import { Topic } from '../models/topic.model';
import { Course } from '../models/course.model';
import { Question } from '../models/question.model';
import { MasteryRecord } from '../models/mastery.model';
import { PracticeSession } from '../models/practice.model';
import { Student } from '../models/student.model';
import { scoreSnapshotRepository } from '../repositories/scoreSnapshot.repository';
import {
  examScoreConfig,
  resolveGradeBand,
} from '../config/examScore.config';
import {
  ISubjectScoreResult,
  IStudentOverallScoreResult,
  ITopicScoreDetail,
  IScoreSnapshotDocument,
} from '../types/score.types';
import { AppError } from '../utils/AppError';
import { examQueue } from '../jobs/exam.job';
import { IClock, systemClock } from '../utils/clock';

export class ScoreService {
  private clock: IClock = systemClock;

  setClock(clock: IClock) {
    if (process.env.NODE_ENV === 'production') {
      throw new AppError('Cannot inject mock clock in production environment', 403);
    }
    this.clock = clock;
  }

  getClock(): IClock {
    return this.clock;
  }
  /**
   * Probability formula based on the Bradley-Terry / Elo logistic model.
   *
   * Plain Language Explanation:
   * Compares the student's estimated mastery (studentElo) against the exam reference
   * standard (refElo). If a student's Elo equals the course reference Elo, they have a
   * 50% probability of passing that question standard. Every 400 Elo points of difference
   * represents a 10-fold difference in odds.
   *
   * Formula:
   *   P(correct) = 1 / (1 + 10^((refElo - studentElo) / 400))
   */
  computeProbability(refElo: number, studentElo: number): number {
    const eloDifference = (refElo - studentElo) / 400;
    const probability = 1 / (1 + Math.pow(10, eloDifference));
    // Clamp between 0.01 and 0.99 to avoid extreme edge singularities
    return Math.max(0.01, Math.min(0.99, probability));
  }

  /**
   * Calculates the confidence interval half-width (margin of error).
   *
   * Plain Language Explanation:
   * The margin of error reflects how uncertain we are about the student's true exam score.
   * Uncertainty is driven by two factors:
   *   1. Per-topic uncertainty (1 - confidence), which starts high and shrinks as questions are answered.
   *   2. Syllabus coverage (attempted topics / total topics). Low coverage penalizes certainty heavily.
   *
   * As coverage approaches 100% and per-topic sample sizes increase, the interval shrinks
   * toward the irreducible minimum margin (e.g. ±3.5 marks).
   */
  computeConfidenceMargin(weightedUncertainty: number, coverage: number): number {
    const { baseMaxMargin, baseMinMargin, coverageMultiplier } = examScoreConfig.confidenceInterval;

    const safeCoverage = Math.max(0.01, Math.min(1.0, coverage));
    // Penalty term increases as coverage drops below 1.0
    const coveragePenalty = coverageMultiplier * ((1 - safeCoverage) / safeCoverage);

    const rawMargin =
      baseMinMargin +
      (baseMaxMargin - baseMinMargin) * weightedUncertainty * (1 + coveragePenalty * 0.5);

    // Bounded between minMargin and maximum allowed margin cap (default 25)
    const maxCap = examScoreConfig.confidenceInterval.maxAllowedMargin || 25;
    return Math.max(baseMinMargin, Math.min(maxCap, Math.round(rawMargin * 10) / 10));
  }

  /**
   * Computes the course reference Elo (refElo) from the median Elo of questions in that course.
   * If the question bank is small or uncalibrated, falls back to defaultRefElo (1000).
   */
  async resolveCourseRefElo(courseId: string | Types.ObjectId): Promise<number> {
    try {
      const topics = await Topic.find({ courseId }).select('_id');
      const topicIds = topics.map((t) => t._id);

      if (topicIds.length === 0) return examScoreConfig.defaultRefElo;

      const questions = await Question.find({ topicId: { $in: topicIds } })
        .select('eloRating')
        .lean();

      if (!questions || questions.length === 0) {
        return examScoreConfig.defaultRefElo;
      }

      const ratings = questions
        .map((q) => q.eloRating || examScoreConfig.defaultRefElo)
        .sort((a, b) => a - b);

      const mid = Math.floor(ratings.length / 2);
      const median =
        ratings.length % 2 !== 0 ? ratings[mid] : (ratings[mid - 1] + ratings[mid]) / 2;

      return Math.round(median);
    } catch {
      return examScoreConfig.defaultRefElo;
    }
  }

  /**
   * Resolves syllabus weights for all topics in a course.
   *
   * Plain Language:
   * Defaults to equal weighting (1 / N for N topics). If an administrator or config
   * overrides the weights for a particular course, those weights are normalized to sum to 1.0.
   */
  resolveTopicWeights(
    courseCode: string | undefined,
    topics: Array<{ _id: any; name: string }>
  ): Map<string, number> {
    const weightMap = new Map<string, number>();
    const n = topics.length;

    if (n === 0) return weightMap;

    const courseOverrides = courseCode
      ? examScoreConfig.courseTopicWeights[courseCode]
      : undefined;

    if (courseOverrides && Object.keys(courseOverrides).length > 0) {
      let sum = 0;
      for (const topic of topics) {
        const rawW =
          courseOverrides[topic.name] ||
          courseOverrides[topic._id.toString()] ||
          1.0;
        sum += rawW;
      }

      for (const topic of topics) {
        const rawW =
          courseOverrides[topic.name] ||
          courseOverrides[topic._id.toString()] ||
          1.0;
        weightMap.set(topic._id.toString(), sum > 0 ? rawW / sum : 1 / n);
      }
    } else {
      // Default: equal weighting across syllabus topics
      const equalWeight = 1 / n;
      for (const topic of topics) {
        weightMap.set(topic._id.toString(), equalWeight);
      }
    }

    return weightMap;
  }

  /**
   * Applies difficulty adjustment and exponential recency decay to fine-tune
   * a topic's student Elo rating based on recent performance.
   *
   * Plain Language:
   * - Exponential Decay: An attempt made yesterday gives more relevant current ability
   *   information than one made 30 days ago. Decay factor = e^(-lambda * deltaDays).
   * - Difficulty Adjustment: Getting a hard question right gives a positive bonus;
   *   missing an easy question gives a penalty.
   * - Trust Score: Questions answered in sessions flagged for suspicious activity (e.g. fast answer,
   *   tab switching) have their weights reduced by lowTrustMultiplier (e.g. 50%).
   */
  calculateDifficultyAndRecencyAdjustment(
    recentAnswersInTopic: Array<{
      questionElo: number;
      isCorrect: boolean;
      answeredAt: Date;
      trustScore: number;
    }>,
    refElo: number
  ): number {
    if (!recentAnswersInTopic || recentAnswersInTopic.length === 0) {
      return 0;
    }

    const now = this.clock.now().getTime();
    const halfLifeDays = examScoreConfig.recency.halfLifeDays;
    const lambda = Math.LN2 / halfLifeDays; // Continuous exponential decay rate

    let totalWeight = 0;
    let weightedDeltaSum = 0;

    for (const item of recentAnswersInTopic) {
      const deltaDays = Math.max(0, (now - new Date(item.answeredAt).getTime()) / (1000 * 60 * 60 * 24));
      const recencyWeight = Math.exp(-lambda * deltaDays);

      const trustMultiplier =
        item.trustScore < examScoreConfig.trustScore.threshold
          ? examScoreConfig.trustScore.lowTrustMultiplier
          : 1.0;

      const attemptWeight = recencyWeight * trustMultiplier;

      // Difference between question difficulty and course reference, discounted if low trust.
      // Answering questions above reference correctly provides a positive bonus;
      // missing questions (especially below reference) imposes a negative penalty.
      const rawDelta = item.isCorrect
        ? Math.max(0, item.questionElo - refElo)
        : Math.min(-20, item.questionElo - refElo);

      const difficultyDelta = rawDelta * trustMultiplier;

      weightedDeltaSum += attemptWeight * difficultyDelta;
      totalWeight += attemptWeight;
    }

    if (totalWeight <= 0) return 0;

    const avgDifficultyAdjustment = (weightedDeltaSum / totalWeight) * examScoreConfig.difficultyAdjustmentWeight;

    // Bound the adjustment to ±150 Elo points to preserve stability
    return Math.max(-150, Math.min(150, Math.round(avgDifficultyAdjustment)));
  }

  /**
   * Computes the predicted exam score and diagnostic breakdown for a single subject/course.
   */
  async calculateSubjectScore(
    studentId: string,
    courseId: string,
    options?: { asOfDate?: Date }
  ): Promise<ISubjectScoreResult> {
    const studentObjectId = new Types.ObjectId(studentId);
    const courseObjectId = new Types.ObjectId(courseId);

    const [course, topics, masteryRecords, refElo] = await Promise.all([
      Course.findById(courseObjectId).select('title code').lean(),
      Topic.find({ courseId: courseObjectId }).select('_id name order').sort({ order: 1 }).lean(),
      MasteryRecord.find({ studentId: studentObjectId, courseId: courseObjectId }).lean(),
      this.resolveCourseRefElo(courseObjectId),
    ]);

    if (!course) {
      throw new AppError('Course not found', 404);
    }

    const totalTopics = topics.length;

    // Edge case: course has no topics defined
    if (totalTopics === 0) {
      return {
        courseId,
        courseTitle: course.title,
        courseCode: course.code,
        predictedScore: null,
        confidenceRange: null,
        gradeBand: null,
        status: 'INSUFFICIENT_DATA',
        coverage: 0,
        totalTopics: 0,
        attemptedTopics: 0,
        refElo,
        strongestTopics: [],
        weakestTopics: [],
        topicBreakdown: [],
        message: 'No syllabus topics configured for this course',
      };
    }

    // Fetch recent answers from completed practice sessions for difficulty/recency tuning
    // If asOfDate is provided (e.g. for snapshot reconstruction), restrict to sessions completed by that time
    const sessionFilter: any = {
      studentId: studentObjectId,
      courseId: courseObjectId,
      status: 'completed',
    };
    if (options?.asOfDate) {
      sessionFilter.endedAt = { $lte: options.asOfDate };
    }

    const completedSessions = await PracticeSession.find(sessionFilter)
      .sort({ endedAt: -1 })
      .limit(10)
      .lean();

    // Map completed session answers by topic
    const answersByTopic = new Map<string, Array<{ questionElo: number; isCorrect: boolean; answeredAt: Date; trustScore: number }>>();

    for (const session of completedSessions) {
      const sessionTrust = session.trustScore ?? 100;
      for (const served of session.questionsServed || []) {
        if (served.gradingStatus === 'GRADED' && served.topicId && served.correct !== undefined && served.correct !== null) {
          const tId = served.topicId.toString();
          if (!answersByTopic.has(tId)) {
            answersByTopic.set(tId, []);
          }
          answersByTopic.get(tId)!.push({
            questionElo: served.difficulty || examScoreConfig.priorElo,
            isCorrect: !!served.correct,
            answeredAt: served.answeredAt || session.endedAt || session.startedAt || new Date(),
            trustScore: sessionTrust,
          });
        }
      }
    }

    // Resolve topic weights
    const topicWeightMap = this.resolveTopicWeights(course.code, topics);

    let attemptedTopicsCount = 0;
    let totalQuestionsAttemptedAcrossCourse = 0;
    let weightedProbabilitySum = 0;
    let weightedUncertaintySum = 0;

    const topicBreakdown: ITopicScoreDetail[] = [];

    const masteryMap = new Map(masteryRecords.map((m) => [m.topicId.toString(), m]));

    for (const topic of topics) {
      const topicIdStr = topic._id.toString();
      const weight = topicWeightMap.get(topicIdStr) || 1 / totalTopics;
      const mastery = masteryMap.get(topicIdStr);

      const hasAttempts = !!mastery && (mastery.questionsAttempted || 0) > 0;

      let baseStudentElo: number;
      let confidence: number;
      let questionsAttempted = 0;
      let questionsCorrect = 0;

      if (hasAttempts) {
        questionsAttempted = mastery.questionsAttempted;
        questionsCorrect = mastery.questionsCorrect;
        totalQuestionsAttemptedAcrossCourse += questionsAttempted;

        // Count as covered only if student reached the minimum attempts per counted topic threshold
        if (questionsAttempted >= examScoreConfig.minAttemptsPerCountedTopic) {
          attemptedTopicsCount++;
        }

        baseStudentElo = mastery.eloRating || examScoreConfig.priorElo;
        confidence = mastery.confidence ?? (1 - Math.exp(-questionsAttempted / 10));
      } else {
        // Prior distribution for unattempted topics
        baseStudentElo = examScoreConfig.priorElo;
        confidence = 0;
      }

      // Apply difficulty adjustment & exponential recency decay
      const recentAnswers = answersByTopic.get(topicIdStr) || [];
      const diffAdjustment = this.calculateDifficultyAndRecencyAdjustment(recentAnswers, refElo);
      const effectiveStudentElo = baseStudentElo + diffAdjustment;

      // P(correct) = 1 / (1 + 10^((refElo - studentElo)/400))
      const predictedProbability = this.computeProbability(refElo, effectiveStudentElo);
      const topicScore = Math.round(predictedProbability * 1000) / 10; // 0.0 to 100.0

      const uncertainty = Math.max(0, 1 - confidence);

      weightedProbabilitySum += weight * predictedProbability;
      weightedUncertaintySum += weight * uncertainty;

      topicBreakdown.push({
        topicId: topicIdStr,
        topicName: topic.name,
        weight: Math.round(weight * 1000) / 1000,
        studentElo: Math.round(effectiveStudentElo),
        refElo,
        predictedProbability: Math.round(predictedProbability * 1000) / 1000,
        topicScore,
        confidence: Math.round(confidence * 100) / 100,
        uncertainty: Math.round(uncertainty * 100) / 100,
        questionsAttempted,
        questionsCorrect,
      });
    }

    const coverage = totalTopics > 0 ? attemptedTopicsCount / totalTopics : 0;

    // Requirement: require max(25% of topics, 2 distinct topics), capped at totalTopics
    const requiredTopicsByPercentage = Math.ceil(totalTopics * examScoreConfig.minCoverageThreshold);
    const requiredDistinctTopics = Math.min(
      totalTopics,
      Math.max(requiredTopicsByPercentage, examScoreConfig.minDistinctTopicsThreshold)
    );

    const isCoverageLow = attemptedTopicsCount < requiredDistinctTopics;
    const isAttemptsLow = totalQuestionsAttemptedAcrossCourse < examScoreConfig.minQuestionAttemptsThreshold;

    if (isCoverageLow || isAttemptsLow) {
      return {
        courseId,
        courseTitle: course.title,
        courseCode: course.code,
        predictedScore: null,
        confidenceRange: null,
        gradeBand: null,
        status: 'INSUFFICIENT_DATA',
        coverage: Math.round(coverage * 100) / 100,
        totalTopics,
        attemptedTopics: attemptedTopicsCount,
        refElo,
        strongestTopics: [],
        weakestTopics: [],
        topicBreakdown,
        message: isCoverageLow
          ? `Insufficient syllabus coverage (${attemptedTopicsCount}/${requiredDistinctTopics} qualifying topics). Answer at least ${examScoreConfig.minAttemptsPerCountedTopic} questions each across ${requiredDistinctTopics} distinct topics to predict exam score.`
          : `Insufficient practice data (${totalQuestionsAttemptedAcrossCourse} questions). Answer at least ${examScoreConfig.minQuestionAttemptsThreshold} questions to generate score prediction.`,
      };
    }

    // Subject score = sum(topicWeight * P) * 100
    const rawScore = weightedProbabilitySum * 100;
    const predictedScore = Math.max(0, Math.min(100, Math.round(rawScore * 10) / 10));

    // Confidence Interval - strictly clamped to [0, 100]
    const margin = this.computeConfidenceMargin(weightedUncertaintySum, coverage);
    const minRange = Math.max(0, Math.min(100, Math.round((predictedScore - margin) * 10) / 10));
    const maxRange = Math.max(0, Math.min(100, Math.round((predictedScore + margin) * 10) / 10));

    const gradeBand = resolveGradeBand(predictedScore);

    // Filter topics with actual student attempts for strong/weak rankings
    const attemptedTopicBreakdown = topicBreakdown.filter((t) => t.questionsAttempted > 0);
    const sortedTopics = [...attemptedTopicBreakdown].sort((a, b) => b.topicScore - a.topicScore);

    const strongestTopics = sortedTopics.slice(0, 3).map((t) => ({
      topicId: t.topicId,
      name: t.topicName,
      score: t.topicScore,
    }));

    const weakestTopics = [...sortedTopics].reverse().slice(0, 3).map((t) => ({
      topicId: t.topicId,
      name: t.topicName,
      score: t.topicScore,
    }));

    return {
      courseId,
      courseTitle: course.title,
      courseCode: course.code,
      predictedScore,
      confidenceRange: {
        min: minRange,
        max: maxRange,
        margin,
      },
      gradeBand,
      status: 'VALID',
      coverage: Math.round(coverage * 100) / 100,
      totalTopics,
      attemptedTopics: attemptedTopicsCount,
      refElo,
      strongestTopics,
      weakestTopics,
      topicBreakdown,
    };
  }

  /**
   * Computes predicted scores across all enrolled courses for a student,
   * yielding an overall predicted exam score and average confidence range.
   */
  async calculateOverallScore(studentId: string): Promise<IStudentOverallScoreResult> {
    const student = await Student.findById(studentId).select('enrolledCourseIds').lean();
    if (!student) {
      throw new AppError('Student not found', 404);
    }

    const enrolledCourseIds = (student.enrolledCourseIds || []).map((id: any) => id.toString());

    if (enrolledCourseIds.length === 0) {
      return {
        studentId,
        overallScore: null,
        confidenceRange: null,
        gradeBand: null,
        status: 'INSUFFICIENT_DATA',
        subjectScores: [],
        lastCalculatedAt: new Date(),
      };
    }

    const subjectScores = await Promise.all(
      enrolledCourseIds.map((cId: string) => this.calculateSubjectScore(studentId, cId))
    );

    const validScores = subjectScores.filter((s) => s.status === 'VALID' && s.predictedScore !== null);

    if (validScores.length === 0) {
      return {
        studentId,
        overallScore: null,
        confidenceRange: null,
        gradeBand: null,
        status: 'INSUFFICIENT_DATA',
        subjectScores,
        lastCalculatedAt: new Date(),
      };
    }

    const scoreSum = validScores.reduce((sum, s) => sum + (s.predictedScore || 0), 0);
    const overallScore = Math.max(0, Math.min(100, Math.round((scoreSum / validScores.length) * 10) / 10));

    const avgMargin =
      validScores.reduce((sum, s) => sum + (s.confidenceRange?.margin || 0), 0) /
      validScores.length;

    const minRange = Math.max(0, Math.min(100, Math.round((overallScore - avgMargin) * 10) / 10));
    const maxRange = Math.max(0, Math.min(100, Math.round((overallScore + avgMargin) * 10) / 10));

    const gradeBand = resolveGradeBand(overallScore);

    return {
      studentId,
      overallScore,
      confidenceRange: {
        min: minRange,
        max: maxRange,
        margin: Math.round(avgMargin * 10) / 10,
      },
      gradeBand,
      status: 'VALID',
      subjectScores,
      lastCalculatedAt: this.clock.now(),
    };
  }

  /**
   * Records a persistent ScoreSnapshot after a practice session completes and is fully graded.
   *
   * Plain Language & Idempotency:
   * Guarded to run only on fully completed sessions (status === 'completed', never PENDING_GRADING).
   * Uses unique index on sessionId with upsert to guarantee exact-once persistence.
   */
  async recordSessionScoreSnapshot(
    sessionId: string,
    options: { reconstructed?: boolean } = {}
  ): Promise<IScoreSnapshotDocument | null> {
    const session = await PracticeSession.findById(sessionId).lean();
    if (!session) return null;

    // Requirement: only create snapshot after session is fully graded
    if (session.status !== 'completed') {
      return null;
    }

    const studentId = session.studentId.toString();
    const courseId = session.courseId.toString();
    const sessionEndTime = session.endedAt || session.startedAt || new Date();

    const subjectScore = await this.calculateSubjectScore(studentId, courseId, {
      asOfDate: options.reconstructed ? sessionEndTime : undefined,
    });

    // If data is insufficient, we still record the snapshot with status INSUFFICIENT_DATA
    // or baseline values so progress tracking can note the session completion.
    const predictedScore = subjectScore.predictedScore ?? 50.0;
    const confidenceRange = subjectScore.confidenceRange ?? { min: 30, max: 70, margin: 20 };
    const gradeBand = subjectScore.gradeBand ?? { letter: 'F', gradePoint: 0.0, remark: 'Insufficient Data' };

    const topicBreakdown = subjectScore.topicBreakdown.map((t) => ({
      topicId: new Types.ObjectId(t.topicId),
      topicName: t.topicName,
      weight: t.weight,
      studentElo: t.studentElo,
      predictedProbability: t.predictedProbability,
      topicScore: t.topicScore,
      confidence: t.confidence,
      questionsAttempted: t.questionsAttempted,
    }));

    return scoreSnapshotRepository.saveSnapshot({
      sessionId,
      studentId,
      courseId,
      predictedScore,
      confidenceRange,
      gradeBand,
      status: subjectScore.status,
      coverage: subjectScore.coverage,
      topicBreakdown,
      strongestTopics: subjectScore.strongestTopics.map((s) => s.name),
      weakestTopics: subjectScore.weakestTopics.map((w) => w.name),
      reconstructed: options.reconstructed === true,
      isApproximate: options.reconstructed === true,
    });
  }

  /**
   * BullMQ-driven reconciliation: discovers completed sessions missing ScoreSnapshots
   * and enqueues them for asynchronous reconstruction.
   */
  async reconcileMissingSnapshots(studentId: string, courseId?: string): Promise<number> {
    const query: any = {
      studentId: new Types.ObjectId(studentId),
      status: 'completed',
    };
    if (courseId) {
      query.courseId = new Types.ObjectId(courseId);
    }
    const completedSessions = await PracticeSession.find(query).select('_id').lean();
    let queuedCount = 0;
    for (const sess of completedSessions) {
      const existing = await scoreSnapshotRepository.findBySessionId(sess._id.toString());
      if (!existing) {
        try {
          await examQueue.add(
            'recordScoreSnapshotRetry',
            { sessionId: sess._id.toString(), studentId, isReconciliation: true },
            { attempts: 3, backoff: { type: 'exponential', delay: 2000 } }
          );
          queuedCount++;
        } catch (err) {
          console.warn(`[ScoreService] Failed to enqueue snapshot reconciliation for session ${sess._id}:`, err);
        }
      }
    }
    return queuedCount;
  }
}

export const scoreService = new ScoreService();

