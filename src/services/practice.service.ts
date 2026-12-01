import { practiceRepository, SessionQueryOptions } from '../repositories/practice.repository';
import { questionRepository } from '../repositories/question.repository';
import { adaptiveService } from './adaptive.service';
import { AppError } from '../utils/AppError';
import { StartSessionDTO, SubmitBatchAnswersDTO } from '../types/practice.types';
import { studentRepository } from '../repositories/student.repository';
import { courseService } from './course.service';
import { aiQueue } from '../jobs/ai.job';
import { examQueue } from '../jobs/exam.job';
import { getLevelConfig } from '../config/academicLevels';
import { PracticeSession } from '../models/practice.model';
import { ScoreSnapshot } from '../models/scoreSnapshot.model';
import { scoreService } from './score.service';
import { getStrategy } from './strategies/strategyRegistry';
import { createPRNG } from '../utils/prng';
import { AdaptiveDecisionLog } from '../models/adaptiveDecisionLog.model';
import { QuestionSelectionContext } from '../types/adaptive.types';
import { adaptiveConfig, SelectionStrategyName } from '../config/adaptive.config';
import { reviewDeckService } from './reviewDeck.service';
import { Student } from '../models/student.model';
import { IClock, systemClock } from '../utils/clock';
import crypto from 'crypto';

export function resolveServerStrategy(
  studentId: string,
  clientStrategy?: string
): SelectionStrategyName {
  // Test and simulation path: allow explicit strategy if provided
  if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'simulation') {
    if (clientStrategy && ['random', 'baseline_elo', 'advanced_adaptive', 'oracle_p_target'].includes(clientStrategy)) {
      return clientStrategy as SelectionStrategyName;
    }
  }

  // Server-side per-student strategy assignment from config (for A/B pilot)
  const pilot = adaptiveConfig.abPilot;
  if (pilot?.enabled) {
    if (pilot.studentOverrides && pilot.studentOverrides[studentId]) {
      return pilot.studentOverrides[studentId];
    }
    if (pilot.strategyWeights && pilot.strategyWeights.length > 0) {
      let hash = 0;
      for (let i = 0; i < studentId.length; i++) {
        hash = (hash << 5) - hash + studentId.charCodeAt(i);
        hash |= 0;
      }
      const totalWeight = pilot.strategyWeights.reduce((s, w) => s + w.weight, 0);
      const mod = Math.abs(hash) % totalWeight;
      let cum = 0;
      for (const sw of pilot.strategyWeights) {
        cum += sw.weight;
        if (mod < cum) {
          return sw.strategy;
        }
      }
    }
  }

  // Fallback: active default strategy from config
  return adaptiveConfig.activeStrategy;
}


export function resolveCountdownMode(
  student: any,
  courseId: string
): {
  mode: 'learning' | 'revision' | 'mock_suggestion';
  examDate: Date | null;
  daysRemaining: number | null;
  reason: string;
} {
  if (!adaptiveConfig.countdown.enabled) {
    return { mode: 'learning', examDate: null, daysRemaining: null, reason: 'Countdown disabled' };
  }

  let dateStr: string | null = null;
  if (student?.courseExamDates) {
    if (student.courseExamDates instanceof Map) {
      dateStr = student.courseExamDates.get(courseId);
    } else if (typeof student.courseExamDates === 'object') {
      dateStr = student.courseExamDates[courseId];
    }
  }

  if (!dateStr && student?.nextExamDate) {
    dateStr = student.nextExamDate;
  }

  if (!dateStr) {
    return { mode: 'learning', examDate: null, daysRemaining: null, reason: 'No exam date configured' };
  }

  const examTime = new Date(dateStr).getTime();
  if (isNaN(examTime)) {
    return { mode: 'learning', examDate: null, daysRemaining: null, reason: 'Invalid exam date' };
  }

  const now = Date.now();
  if (examTime <= now) {
    return { mode: 'learning', examDate: new Date(examTime), daysRemaining: 0, reason: 'Exam date has passed' };
  }

  const daysRemaining = (examTime - now) / (1000 * 60 * 60 * 24);

  if (daysRemaining <= adaptiveConfig.countdown.mockSuggestionDays) {
    return {
      mode: 'mock_suggestion',
      examDate: new Date(examTime),
      daysRemaining,
      reason: '<=3 days until exam; mock practice suggested',
    };
  }

  if (daysRemaining <= adaptiveConfig.countdown.revisionThresholdDays) {
    return {
      mode: 'revision',
      examDate: new Date(examTime),
      daysRemaining,
      reason: '<=14 days until exam; revision mode active',
    };
  }

  return {
    mode: 'learning',
    examDate: new Date(examTime),
    daysRemaining,
    reason: '>14 days until exam; learning mode active',
  };
}

export function evaluateTimeSignals(
  question: any,
  timeTakenSeconds: number | undefined,
  isMcq: boolean,
  isCorrect: boolean
): { flags: string[]; isGuess: boolean; isStruggle: boolean } {
  const flags: string[] = [];
  let isGuess = false;
  let isStruggle = false;

  if (timeTakenSeconds === undefined || timeTakenSeconds < 0) {
    return { flags, isGuess, isStruggle };
  }

  // Determine empirical baseline answer time (avgAnswerTime requiring nonGuessCount >= minNonGuessCount, or medianAnswerTime)
  const minNonGuess = adaptiveConfig.timeSignals.guess.minNonGuessCount ?? 5;
  const hasEmpiricalAvg =
    question &&
    typeof question.avgAnswerTime === 'number' &&
    question.avgAnswerTime > 0 &&
    (question.nonGuessCount ?? 0) >= minNonGuess;
  const hasMedian =
    question &&
    typeof question.medianAnswerTime === 'number' &&
    question.medianAnswerTime > 0;

  const empiricalBaseline = hasEmpiricalAvg
    ? question.avgAnswerTime
    : hasMedian
      ? question.medianAnswerTime
      : null;

  // 1. Guess detection: MCQ only, relative to empirical answer time (when sufficient observations exist) or length fallback
  if (isMcq && !isCorrect && adaptiveConfig.timeSignals.guess.enabled) {
    let guessThreshold = adaptiveConfig.timeSignals.guess.minFloorSeconds;
    if (empiricalBaseline && empiricalBaseline > 0) {
      guessThreshold = Math.max(
        adaptiveConfig.timeSignals.guess.minFloorSeconds,
        empiricalBaseline * adaptiveConfig.timeSignals.guess.fractionOfMedian
      );
    } else if (question) {
      const charCount =
        (question.questionText || '').length +
        (question.options || []).reduce((acc: number, opt: any) => acc + (opt.text || '').length, 0);
      const lengthFallback = (charCount * adaptiveConfig.timeSignals.guess.fallbackMsPerChar) / 1000;
      guessThreshold = Math.max(
        adaptiveConfig.timeSignals.guess.minFloorSeconds,
        lengthFallback * adaptiveConfig.timeSignals.guess.fractionOfMedian
      );
    }

    if (timeTakenSeconds < guessThreshold) {
      isGuess = true;
      flags.push('GUESS');
    }
  }

  // 2. Struggle detection: Relative to expected or empirical time budget
  if (adaptiveConfig.timeSignals.struggle.enabled && question) {
    const expectedTime =
      empiricalBaseline ||
      question.expectedTime ||
      adaptiveConfig.timeSignals.struggle.fallbackExpectedSeconds;
    const struggleThreshold = Math.max(
      adaptiveConfig.timeSignals.struggle.minStruggleSeconds,
      expectedTime * adaptiveConfig.timeSignals.struggle.multiplierOfExpected
    );

    if (timeTakenSeconds > struggleThreshold) {
      isStruggle = true;
      flags.push('STRUGGLE');
    }
  }

  return { flags, isGuess, isStruggle };
}


export function sanitizeSessionForClient(sessionDoc: any) {
  if (!sessionDoc) return sessionDoc;
  const session = sessionDoc.toObject ? sessionDoc.toObject() : JSON.parse(JSON.stringify(sessionDoc));
  delete session.seed;
  delete session.antiCheatEvents;

  if (Array.isArray(session.questionsServed)) {
    for (const q of session.questionsServed) {
      if (q.questionId && typeof q.questionId === 'object') {
        delete q.questionId.correctAnswer;
        delete q.questionId.explanation;
        delete q.questionId.modelAnswer;
        delete q.questionId.rubric;
        if (Array.isArray(q.questionId.subParts)) {
          q.questionId.subParts.forEach((sp: any) => {
            delete sp.modelAnswer;
            delete sp.rubric;
          });
        }
      }
    }
  }
  return session;
}

export function sanitizeNextQuestions(questions: any[]) {
  if (!Array.isArray(questions)) return [];
  return questions.map((item) => {
    const clone = JSON.parse(JSON.stringify(item));
    const targetQ = clone.question || clone.questionId;
    if (targetQ && typeof targetQ === 'object') {
      delete targetQ.correctAnswer;
      delete targetQ.explanation;
      delete targetQ.modelAnswer;
      delete targetQ.rubric;
      if (Array.isArray(targetQ.subParts)) {
        targetQ.subParts.forEach((sp: any) => {
          delete sp.modelAnswer;
          delete sp.rubric;
        });
      }
    }
    return clone;
  });
}

export class PracticeService {
  private inFlightStarts = new Map<string, Promise<any>>();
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

  async startSession(studentId: string, data: StartSessionDTO, tokenUser: any) {
    const resolvedMode: 'quick' | 'mock' | 'diagnostic' =
      data.mode ||
      (data.totalQuestions && data.totalQuestions >= 40
        ? 'mock'
        : (data.totalQuestions && data.totalQuestions <= 5 ? 'diagnostic' : 'quick'));

    // Allow bypassing in-memory deduplication for rigorous DB-level concurrency verification
    if (process.env.BYPASS_IN_MEMORY_DEDUPE === 'true') {
      return this.executeStartSession(studentId, data, tokenUser, resolvedMode);
    }

    const modeKey = `${resolvedMode}_${data.questionType || 'MIXED'}`;
    const lockKey = `${studentId}:${data.courseId}:${modeKey}`;
    const existing = this.inFlightStarts.get(lockKey);
    if (existing) {
      return existing;
    }

    const startPromise = (async () => {
      try {
        return await this.executeStartSession(studentId, data, tokenUser, resolvedMode);
      } finally {
        this.inFlightStarts.delete(lockKey);
      }
    })();

    this.inFlightStarts.set(lockKey, startPromise);
    return startPromise;
  }

  private async executeStartSession(
    studentId: string,
    data: StartSessionDTO,
    tokenUser: any,
    resolvedMode: 'quick' | 'mock' | 'diagnostic' = 'quick',
  ) {
    const student = await studentRepository.findById(studentId);
    if (!student) throw new AppError('User not found', 404);

    // Verify department constraints (SECURITY check)
    if (tokenUser.type === 'student' || student.roleIds) {
      if (student.departmentId) {
        const course = await courseService.getCourseById(data.courseId);
        const studentDeptId = student.departmentId?._id ? student.departmentId._id.toString() : student.departmentId?.toString();
        const courseDeptId = course?.departmentId?._id ? course.departmentId._id.toString() : course?.departmentId?.toString();
        const isEnrolled = (student.enrolledCourseIds || []).some((id: any) => id.toString() === data.courseId.toString());
        if (course && courseDeptId && courseDeptId !== studentDeptId && !isEnrolled) {
          throw new AppError('Forbidden: Cannot start session for a course outside your department', 403);
        }
      }
    }

    const levelLabel = (student as any).level ?? '100L';
    const levelConfig = getLevelConfig(levelLabel);

    // Check if active session exists for this student, course, AND mode
    let session = await practiceRepository.findActiveSession(studentId, data.courseId, resolvedMode);

    const requestedTotal = data.totalQuestions || 10;
    const questionType = data.questionType ?? 'MIXED';
    const expectedTotal =
      questionType === 'THEORY_ONLY'
        ? Math.min(requestedTotal, levelConfig.totalCap, levelConfig.theoryCap)
        : Math.min(requestedTotal, levelConfig.totalCap);

    if (session) {
      const now = Date.now();
      const startedAtMs = new Date(session.startedAt).getTime();
      const budgetMs = (session.timeBudget ? session.timeBudget + 180 : 3600) * 1000;
      const isExpired = (now - startedAtMs) > budgetMs;
      const isCountMismatched =
        (session.totalQuestions !== expectedTotal || (session.questionsServed?.length || 0) < expectedTotal) &&
        session.questionsAnswered === 0;
      const isTypeMismatched = session.questionTypeMix !== questionType && session.questionsAnswered === 0;

      if (isExpired || isCountMismatched || isTypeMismatched) {
        if (session.questionsAnswered === 0) {
          await practiceRepository.cancelSession(session._id.toString());
        } else {
          await practiceRepository.endSession(session._id.toString(), session.score || 0);
        }
        session = null;
      }
    }

    let clampedMessage: string | undefined;

    if (!session) {
      // Clamp total if the request exceeds the level's session cap
      let allowedTotal = Math.min(requestedTotal, levelConfig.totalCap);
      if (allowedTotal < requestedTotal) {
        clampedMessage = `Your ${levelLabel} level allows a maximum of ${levelConfig.totalCap} questions per session. Your session has been adjusted from ${requestedTotal} to ${allowedTotal} questions.`;
      }

      // Resolve MCQ vs theory split based on the chosen questionType
      let theoryCount: number;
      let objectiveCount: number;

      if (questionType === 'THEORY_ONLY') {
        theoryCount = Math.min(allowedTotal, levelConfig.theoryCap);
        objectiveCount = 0;
        if (theoryCount < allowedTotal && !clampedMessage) {
          clampedMessage = `Your ${levelLabel} level allows a maximum of ${levelConfig.theoryCap} theory questions per session.`;
        }
        allowedTotal = theoryCount;
      } else if (questionType === 'OBJECTIVE_ONLY') {
        objectiveCount = allowedTotal;
        theoryCount = 0;
      } else {
        // MIXED: theory is capped at the level's theoryCap, remainder is MCQ.
        // Using Math.min(levelConfig.theoryCap, Math.floor(allowedTotal / 2)) so theory
        // can reach its full cap once the session is large enough, without ever exceeding
        // half the session at smaller sizes (e.g. 10-question quick practice).
        theoryCount = Math.min(levelConfig.theoryCap, Math.floor(allowedTotal / 2));
        objectiveCount = allowedTotal - theoryCount;
      }

      // Build the batch using Elo-optimal selection per type
      const ratings = await adaptiveService.getStudentTopicRatings(studentId, data.courseId);
      if (!ratings || ratings.length === 0) {
        throw new AppError("CRITICAL: No topics found for this course.", 404);
      }

      // Exclude questions already answered in recent sessions to promote variety
      const recentSessions = await practiceRepository.findSessionsByStudentPaginated(studentId, data.courseId, 3);
      const recentExcludedIds: string[] = [];
      const recentExcludedTexts: string[] = [];

      for (const s of recentSessions) {
        if (s.questionsServed && Array.isArray(s.questionsServed)) {
          for (const q of s.questionsServed) {
            const rawQ: any = q.questionId;
            const qId = rawQ?._id || rawQ;
            if (qId) recentExcludedIds.push(qId.toString());
            if (rawQ && typeof rawQ === 'object' && rawQ.questionText) {
              recentExcludedTexts.push(rawQ.questionText);
            }
          }
        }
      }

      // Calculate recent consecutive misses from the last completed session (within window)
      let consecutiveMisses = 0;
      if (recentSessions.length > 0) {
        const lastSession: any = recentSessions[0];
        const lastSessionDate = lastSession.startedAt || lastSession.createdAt;
        const hoursAgo = lastSessionDate
          ? (Date.now() - new Date(lastSessionDate).getTime()) / (1000 * 60 * 60)
          : Infinity;

        if (hoursAgo <= (adaptiveConfig.previousSessionWindowHours || 24)) {
          if (lastSession.questionsServed && Array.isArray(lastSession.questionsServed)) {
            for (let i = lastSession.questionsServed.length - 1; i >= 0; i--) {
              const ans = lastSession.questionsServed[i];
              if (ans.gradingStatus === 'GRADED') {
                if (ans.correct === false) {
                  consecutiveMisses++;
                } else if (ans.correct === true) {
                  break;
                }
              }
            }
          }
        }
      }

      const sessionSeed =
        (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'simulation') && data.seed
          ? String(data.seed)
          : crypto.randomUUID();
      // Security guard: Strategy override from client is strictly forbidden in production;
      // strategy assignment is strictly controlled server-side via adaptiveConfig (with per-student A/B support)
      const sessionStrategy = resolveServerStrategy(studentId, data.strategy);

      // Check countdown mode if enabled
      const countdownInfo = resolveCountdownMode(student, data.courseId);

      // Check Leitner due review cards if enabled
      let dueReviewCards: any[] = [];
      if (adaptiveConfig.leitner?.enabled) {
        dueReviewCards = await reviewDeckService.getDueCards(studentId, data.courseId, 10);
      }

      // Serve the full requested question count (clamped to level caps) and preserve the
      // resolved MCQ/Theory mix so the session UI always loads the exact number selected.
      const initialBatchSize = allowedTotal;
      const initialObjectiveCount = objectiveCount;
      const initialTheoryCount = theoryCount;

      const strategy = getStrategy(sessionStrategy);
      const selectionContext: QuestionSelectionContext = {
        studentId,
        courseId: data.courseId,
        allowedTotal: initialBatchSize,
        objectiveCount: initialObjectiveCount,
        theoryCount: initialTheoryCount,
        questionType,
        mode: resolvedMode,
        ratings,
        recentExcludedIds,
        recentExcludedTexts,
        consecutiveMisses,
        countdownMode: countdownInfo.mode,
        examDate: countdownInfo.examDate,
        dueReviewCards,
        random: createPRNG(sessionSeed),
      };

      const selectedResults = await strategy.selectQuestions(selectionContext);

      const questionsServed: any[] = selectedResults.map((item) => ({
        submissionId: `batch_${crypto.randomUUID()}`,
        questionId: item.question._id,
        topicId: item.question.topicId?._id || item.question.topicId || item.decisionLog.topicId,
        difficulty: item.question.eloRating || 1,
        gradingStatus: 'PENDING',
        flags: item.decisionLog.flags,
        adaptiveDecision: {
          strategy: item.decisionLog.strategy,
          bucket: item.decisionLog.bucket,
          targetElo: item.decisionLog.targetElo,
          reason: item.decisionLog.reason,
          flags: item.decisionLog.flags,
        },
      }));

      if (questionsServed.length < initialBatchSize && questionsServed.length > 0 && !clampedMessage) {
        clampedMessage = `Only ${questionsServed.length} unique questions are currently available for this course. Your session has been prepared with all available unique items.`;
      }

      if (questionsServed.length === 0) {
        throw new AppError("CRITICAL: Exhausted Topic - No questions exist.", 404);
      }

      const timeBudget = allowedTotal * 60; // 1 minute per question default

      try {
        session = await practiceRepository.createSession(
          studentId,
          data.courseId,
          allowedTotal,
          questionsServed,
          timeBudget,
          questionType,
          clampedMessage,
          resolvedMode,
          sessionStrategy,
          sessionSeed,
        );
      
        if (session && selectedResults.length > 0) {
          const decisionDocs = selectedResults.map((r) => ({
            ...r.decisionLog,
            sessionId: (session as any)._id,
          }));
          AdaptiveDecisionLog.insertMany(decisionDocs).catch((err) => {
            console.warn('[AdaptiveDecisionLog] Failed to persist decision logs:', err);
          });
        }
      } catch (err: any) {
        if (err.code === 11000) {
          const existingActive = await practiceRepository.findActiveSession(studentId, data.courseId, resolvedMode);
          if (existingActive) {
            session = existingActive;
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    }

    return {
      session: sanitizeSessionForClient(session),
      clampedMessage, // Surface to frontend so it can notify the student
      nextQuestion: null // Client holds the full array
    };
  }

  async getSession(sessionId: string, tokenUser: any, page?: number, limit?: number) {
    const sessionDoc = await practiceRepository.findById(sessionId);
    if (!sessionDoc) {
      throw new AppError('Session not found', 404);
    }

    // SECURITY: IDOR ownership check
    const sessionStudentId = (sessionDoc.studentId?._id || sessionDoc.studentId)?.toString();
    const tokenUserId = (tokenUser.id || tokenUser._id)?.toString();

    if (tokenUser.role === 'student' || tokenUser.type === 'student') {
      if (sessionStudentId !== tokenUserId) {
        throw new AppError('Forbidden: Cannot access session belonging to another student', 403);
      }
    }

    const session = sessionDoc.toObject();
    if (tokenUser.role === 'student' || tokenUser.type === 'student') {
      delete (session as any).antiCheatEvents; // Exclude sensitive audit logs from student client response
      if (sessionDoc.status === 'active' || sessionDoc.status === 'PENDING_GRADING') {
        (session.questionsServed || []).forEach((q: any) => {
          if (q.questionId && typeof q.questionId === 'object') {
            delete q.questionId.correctAnswer;
            delete q.questionId.explanation;
            delete q.questionId.modelAnswer;
            delete q.questionId.rubric;
            if (Array.isArray(q.questionId.subParts)) {
              q.questionId.subParts.forEach((sp: any) => {
                delete sp.modelAnswer;
                delete sp.rubric;
              });
            }
          }
        });
      }
    }

    // Explicit state contract: never return 0% for pending/ungraded work
    session.isGradingPending = session.status === 'PENDING_GRADING';
    session.gradingState = session.status;
    if (session.status !== 'completed') {
      session.score = null;
      (session.questionsServed || []).forEach((q: any) => {
        if (q.gradingStatus !== 'GRADED') {
          q.score = null;
          q.correct = null;
        }
      });
    }

    const totalServed = session.questionsServed?.length || 0;
    const questionsSummary = (session.questionsServed || []).map((q: any) => ({
      correct: q.correct,
      type: q.questionId?.type || 'MULTIPLE_CHOICE',
      answered: !!(q.selectedAnswer || q.writtenAnswer)
    }));

    // Apply pagination if provided
    if (page !== undefined && limit !== undefined) {
      const startIndex = page * limit;
      session.questionsServed = (session.questionsServed || []).slice(startIndex, startIndex + limit);
    }

    return {
      session,
      totalServed, // Return total so frontend knows pagination bounds
      questionsSummary, // Return lightweight metadata for UI dot indicators
      nextQuestion: null, // Legacy fallback
    };
  }
  
  /**
   * Submits answers for the current chunk in an adaptive practice session.
   * - Evaluates soft time signals (GUESS, STRUGGLE)
   * - Grades MCQs and updates topic Elo ratings (with scaled down K for guesses)
   * - Updates Leitner spaced repetition review deck schedule
   * - Re-runs adaptive selection for the next chunk using live sitting answers (miss-streak, rotation)
   */
  async submitChunkAnswers(studentId: string, sessionId: string, data: SubmitBatchAnswersDTO) {
    let session: any = await practiceRepository.findById(sessionId);
    if (!session) {
      throw new AppError('Session not found', 404);
    }

    const sessionStudentId = (session.studentId?._id || session.studentId)?.toString();
    if (sessionStudentId !== studentId.toString()) {
      throw new AppError('Forbidden', 403);
    }

    if (session.status !== 'active') {
      throw new AppError(`Cannot submit answers to a ${session.status} session`, 400);
    }

    if (!data.answers || !Array.isArray(data.answers) || data.answers.length === 0) {
      throw new AppError('Answers array cannot be empty', 400);
    }

    // Identify unanswered questions currently served in this active session (the active chunk)
    const uncompletedServed = (session.questionsServed || []).filter(
      (q: any) => q.selectedAnswer === undefined && q.writtenAnswer === undefined
    );

    // Check for recovery retry: if all currently served items are answered, determine if submitted answers match the most recently answered chunk
    const answeredItems = (session.questionsServed || []).filter(
      (q: any) => q.selectedAnswer !== undefined || q.writtenAnswer !== undefined
    );
    const lastChunkSlice = answeredItems.slice(-adaptiveConfig.chunkSize);
    const lastChunkIds = new Set(lastChunkSlice.map((q: any) => (q.questionId?._id || q.questionId).toString()));
    const isRetryOfLastChunk =
      uncompletedServed.length === 0 &&
      data.answers.length > 0 &&
      data.answers.every((a) => lastChunkIds.has(a.questionId));

    if (uncompletedServed.length === 0 && !isRetryOfLastChunk) {
      throw new AppError('Current chunk has already been submitted', 400);
    }

    // Atomic Recovery Path: A replayed submit IGNORES submitted answer values and returns the stored chunk
    if (isRetryOfLastChunk) {
      const freshDoc: any = await practiceRepository.findById(sessionId);
      if (!freshDoc) throw new AppError('Session not found', 404);

      const pendingItems = (freshDoc.questionsServed || []).filter(
        (q: any) => q.selectedAnswer === undefined && q.writtenAnswer === undefined
      );

      // Case R1: Next chunk was already generated and stored by a previous run or concurrent worker
      if (pendingItems.length > 0) {
        return {
          session: sanitizeSessionForClient(freshDoc),
          nextQuestions: sanitizeNextQuestions(pendingItems),
          isCompleted: false,
        };
      }

      // Case R2: Session was already completed
      if (freshDoc.questionsServed.length >= freshDoc.totalQuestions) {
        return {
          session: sanitizeSessionForClient(freshDoc),
          nextQuestions: [],
          isCompleted: true,
        };
      }

      // Case R3: Next chunk was NOT generated (previous selection threw).
      // Guard concurrent recovery retries with atomic CAS on chunkSequence so two retries cannot append two chunks!
      const currentRecoverySeq = session.chunkSequence || 0;
      const recoveryCAS = await PracticeSession.findOneAndUpdate(
        { _id: sessionId, status: 'active', chunkSequence: currentRecoverySeq },
        { $inc: { chunkSequence: 1 } },
        { returnDocument: 'after' }
      );

      if (!recoveryCAS) {
        // Lost CAS to a concurrent recovery worker. Wait briefly for winner to finish appending the chunk.
        const MAX_POLL_MS = 2500;
        const POLL_INTERVAL = 50;
        const startWait = Date.now();
        while (Date.now() - startWait < MAX_POLL_MS) {
          await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));
          const winnerDoc: any = await PracticeSession.findById(sessionId).lean();
          const winnerPending = (winnerDoc?.questionsServed || []).filter(
            (q: any) => q.selectedAnswer === undefined && q.writtenAnswer === undefined
          );
          if (winnerPending.length > 0) {
            return {
              session: sanitizeSessionForClient(winnerDoc),
              nextQuestions: sanitizeNextQuestions(winnerPending),
              isCompleted: false,
            };
          }
          if (winnerDoc?.status === 'completed') {
            return {
              session: sanitizeSessionForClient(winnerDoc),
              nextQuestions: [],
              isCompleted: true,
            };
          }
        }
        // If winner crashed before appending questions, return explicit retryable error.
        // A retry by the client will find no pending questions, enter recovery Case R3, win CAS, and generate next chunk.
        throw new AppError('Concurrent chunk generation in progress or interrupted, please retry', 409);
      }

      // Winner of recovery CAS: updates session reference and proceeds to step 2 to select and append next chunk
      session = recoveryCAS;
    } else {
      // Normal path: verify each submitted answer matches an unanswered question in active chunk and validate timeTaken
      const uncompletedIds = new Set(
        uncompletedServed.map((q: any) => (q.questionId?._id || q.questionId).toString())
      );
      for (const ans of data.answers) {
        if (!uncompletedIds.has(ans.questionId)) {
          throw new AppError('Submitted answers must strictly match currently served unanswered questions in this chunk', 400);
        }
        if (ans.timeTaken !== undefined && (typeof ans.timeTaken !== 'number' || ans.timeTaken < 0 || ans.timeTaken > 7200)) {
          throw new AppError('Invalid timeTaken: must be a positive integer of seconds (max 7200s)', 400);
        }
      }

      // Atomic chunk sequence CAS to prevent concurrent requests from generating duplicate chunks
      const currentSeq = session.chunkSequence || 0;
      const casLock = await PracticeSession.findOneAndUpdate(
        { _id: sessionId, status: 'active', chunkSequence: currentSeq },
        { $inc: { chunkSequence: 1 } },
        { returnDocument: 'after' }
      );
      if (!casLock) {
        throw new AppError('Concurrent chunk submission detected or chunk already processed', 409);
      }
      session.chunkSequence = casLock.chunkSequence;

      const questionIds = data.answers.map((a) => a.questionId);
      const questions = await questionRepository.findManyByIds(questionIds);
      const questionMap = new Map(questions.map((q: any) => [q._id.toString(), q]));

      // 1. Process and record submitted chunk answers
      // Step 1a: Atomic claim via findOneAndUpdate with ratingApplied: { $ne: true } BEFORE applying Elo
      for (const ans of data.answers) {
        const item = session.questionsServed.find(
          (q: any) =>
            (q.questionId?._id || q.questionId).toString() === ans.questionId &&
            q.selectedAnswer === undefined &&
            q.writtenAnswer === undefined
        );
        if (!item) continue;

        const qDoc = questionMap.get(ans.questionId);
        const isMcq = qDoc?.type === 'MULTIPLE_CHOICE' || (!qDoc && !!ans.selectedAnswer);
        const isCorrect = isMcq && qDoc ? ans.selectedAnswer === qDoc.correctAnswer : false;

        const { flags, isGuess } = evaluateTimeSignals(
          qDoc || {},
          ans.timeTaken || item.timeTaken,
          isMcq,
          isCorrect
        );
        const mergedFlags = Array.from(new Set([...(item.flags || []), ...flags]));

        // ATOMIC CLAIM: persist answers and set ratingApplied = true in MongoDB first using $elemMatch
        // Also strictly requires selectedAnswer and writtenAnswer to be undefined to prevent theory replay clobbering
        const claimedDoc = await PracticeSession.findOneAndUpdate(
          {
            _id: sessionId,
            status: 'active',
            questionsServed: {
              $elemMatch: {
                questionId: ans.questionId,
                ratingApplied: { $ne: true },
                selectedAnswer: { $in: [null, undefined] },
                writtenAnswer: { $in: [null, undefined] },
              },
            },
          },
          {
            $set: {
              'questionsServed.$.selectedAnswer': ans.selectedAnswer,
              'questionsServed.$.writtenAnswer': ans.writtenAnswer,
              'questionsServed.$.timeTaken': ans.timeTaken || 0,
              'questionsServed.$.answeredAt': new Date(),
              'questionsServed.$.flags': mergedFlags,
              'questionsServed.$.correct': isMcq ? isCorrect : undefined,
              'questionsServed.$.score': isMcq ? (isCorrect ? 1.0 : 0.0) : undefined,
              'questionsServed.$.gradingStatus': isMcq ? 'GRADED' : 'PENDING',
              'questionsServed.$.ratingApplied': isMcq ? true : false,
              ...(ans.subPartAnswers ? { 'questionsServed.$.subPartAnswers': ans.subPartAnswers } : {}),
            },
          },
          { returnDocument: 'after' }
        );

        if (claimedDoc) {
          // Claim succeeded! Update local in-memory session item
          item.selectedAnswer = ans.selectedAnswer;
          item.writtenAnswer = ans.writtenAnswer;
          item.timeTaken = ans.timeTaken || 0;
          item.flags = mergedFlags;
          item.correct = isMcq ? isCorrect : undefined;
          item.score = isMcq ? (isCorrect ? 1.0 : 0.0) : undefined;
          item.gradingStatus = isMcq ? 'GRADED' : 'PENDING';
          item.ratingApplied = isMcq ? true : false;

          // Step 1b: Apply Elo update now that ratingApplied is committed
          if (isMcq) {
            const courseIdStr = (session.courseId?._id || session.courseId).toString();
            const topicIdStr = (item.topicId?._id || item.topicId || qDoc?.topicId?._id || qDoc?.topicId)?.toString() || '';
            await adaptiveService.processAnswer(
              studentId,
              courseIdStr,
              topicIdStr,
              ans.questionId,
              isCorrect,
              { isGuess, timeTaken: item.timeTaken }
            );
          }
        }
      }

      session.questionsAnswered = session.questionsServed.filter(
        (q: any) => q.selectedAnswer !== undefined || q.writtenAnswer !== undefined
      ).length;
      await session.save();
    }

    // 2. Check if active chunk still has unanswered items
    const currentUncompleted = session.questionsServed.filter(
      (q: any) => q.selectedAnswer === undefined && q.writtenAnswer === undefined
    );
    if (currentUncompleted.length > 0) {
      return {
        session: sanitizeSessionForClient(session),
        nextQuestions: sanitizeNextQuestions(currentUncompleted),
        isCompleted: false,
      };
    }

    // Check if more questions are needed in this session
    const remainingToServe = session.totalQuestions - session.questionsServed.length;

    if (remainingToServe > 0) {
      const nextChunkSize = Math.min(adaptiveConfig.chunkSize, remainingToServe);

      // Re-evaluate current sitting streak
      let currentMissStreak = 0;
      for (let i = session.questionsServed.length - 1; i >= 0; i--) {
        const q = session.questionsServed[i];
        if (q.gradingStatus === 'GRADED') {
          if (q.correct === false) {
            currentMissStreak++;
          } else if (q.correct === true) {
            break;
          }
        }
      }

      // Track recent topic sequence in this sitting to enforce rotation guard across chunks
      const maxConsecutive = adaptiveConfig.rotationGuard.maxConsecutivePerTopic;
      const recentTopicHistory = session.questionsServed
        .map((q: any) => (q.topicId?._id || q.topicId)?.toString())
        .filter(Boolean)
        .slice(-maxConsecutive);

      // Check due Leitner review cards
      let dueReviewCards: any[] = [];
      const courseIdStr = (session.courseId?._id || session.courseId).toString();
      if (adaptiveConfig.leitner.enabled) {
        dueReviewCards = await reviewDeckService.getDueCards(studentId, courseIdStr, 10);
      }

      const ratings = await adaptiveService.getStudentTopicRatings(studentId, courseIdStr);
      const studentDoc = await studentRepository.findById(studentId);
      const countdownInfo = resolveCountdownMode(studentDoc, courseIdStr);

      const seenIds = session.questionsServed.map((q: any) => (q.questionId?._id || q.questionId).toString());
      const seenTexts: string[] = [];

      const chunkIndex = Math.floor(session.questionsServed.length / adaptiveConfig.chunkSize);
      const chunkSeed = `${session.seed || 'seed'}_chunk_${chunkIndex}`;

      const chunkTypeMix = (session.questionTypeMix as any) || 'OBJECTIVE_ONLY';
      const chunkObjectiveCount = chunkTypeMix === 'THEORY_ONLY' ? 0 : nextChunkSize;
      const chunkTheoryCount = chunkTypeMix === 'THEORY_ONLY' ? nextChunkSize : 0;

      const strategy = getStrategy(session.strategy);
      const selectionContext: QuestionSelectionContext = {
        studentId,
        courseId: courseIdStr,
        allowedTotal: nextChunkSize,
        objectiveCount: chunkObjectiveCount,
        theoryCount: chunkTheoryCount,
        questionType: chunkTypeMix,
        mode: (session.mode as any) || 'quick',
        ratings,
        recentExcludedIds: seenIds,
        recentExcludedTexts: seenTexts,
        consecutiveMisses: currentMissStreak,
        recentTopicHistory,
        dueReviewCards,
        countdownMode: countdownInfo.mode,
        examDate: countdownInfo.examDate,
        random: createPRNG(chunkSeed),
        sessionId,
      };

      const selectedResults = await strategy.selectQuestions(selectionContext);

      const newQuestionsServed: any[] = selectedResults.map((item) => ({
        submissionId: `batch_${crypto.randomUUID()}`,
        questionId: item.question._id,
        topicId: item.question.topicId?._id || item.question.topicId || item.decisionLog.topicId,
        difficulty: item.question.eloRating || 1,
        gradingStatus: 'PENDING',
        flags: item.decisionLog.flags,
        adaptiveDecision: {
          strategy: item.decisionLog.strategy,
          bucket: item.decisionLog.bucket,
          targetElo: item.decisionLog.targetElo,
          reason: item.decisionLog.reason,
          flags: item.decisionLog.flags,
        },
      }));

      if (selectedResults.length > 0) {
        const decisionDocs = selectedResults.map((r) => ({
          ...r.decisionLog,
          sessionId: (session as any)._id,
        }));
        AdaptiveDecisionLog.insertMany(decisionDocs).catch((err) => {
          console.warn('[AdaptiveDecisionLog] Failed to persist decision logs:', err);
        });
      }

      session.questionsServed.push(...newQuestionsServed);

      // Conditional append: only append next chunk if session is still 'active' AND chunkSequence matches
      const appendResult = await PracticeSession.findOneAndUpdate(
        { _id: sessionId, status: 'active', chunkSequence: session.chunkSequence },
        {
          $push: { questionsServed: { $each: newQuestionsServed } },
        },
        { returnDocument: 'after' }
      );

      if (!appendResult) {
        // Session was finalized or moved to PENDING_GRADING by a concurrent legacy submit, or sequence changed
        const latest: any = await practiceRepository.findById(sessionId);
        return {
          session: sanitizeSessionForClient(latest),
          nextQuestions: [],
          isCompleted: latest?.status === 'completed',
          isPendingGrading: latest?.status === 'PENDING_GRADING',
          status: latest?.status,
        };
      }

      session = appendResult;

      return {
        session: sanitizeSessionForClient(session),
        nextQuestions: sanitizeNextQuestions(newQuestionsServed),
        isCompleted: false,
      };
    }

    // 3. All questions served and answered -> Finalize or enqueue for grading
    const uncompleted = session.questionsServed.filter(
      (q: any) => q.gradingStatus === 'PENDING' || q.gradingStatus === 'FAILED'
    );

    if (uncompleted.length === 0) {
      const correctCount = session.questionsServed.filter((q: any) => q.correct === true).length;
      const answeredCount = session.questionsServed.filter((q: any) => q.selectedAnswer !== undefined || q.writtenAnswer !== undefined).length;
      const denominator = answeredCount > 0 ? answeredCount : (session.questionsServed.length || 1);
      const finalScore = denominator > 0 ? (correctCount / denominator) * 100 : 0;

      session.status = 'completed';
      session.score = finalScore;
      session.correctAnswers = correctCount;
      session.endedAt = new Date();
      session.trustScore = this.calculateTrustScore(session.antiCheatEvents || []);
      await session.save();

      scoreService.recordSessionScoreSnapshot(sessionId).catch((err) => {
        console.warn(`[PracticeService] Failed to record ScoreSnapshot for session ${sessionId}:`, err);
      });

      return {
        session: sanitizeSessionForClient(session),
        nextQuestions: [],
        isCompleted: true,
      };
    } else {
      session.status = 'PENDING_GRADING';
      session.endedAt = new Date();
      session.trustScore = this.calculateTrustScore(session.antiCheatEvents || []);
      await session.save();

      await examQueue.add('finalizeExam', {
        sessionId,
        studentId,
        answers: data.answers,
      });

      return {
        session: sanitizeSessionForClient(session),
        nextQuestions: [],
        isCompleted: false,
        isPendingGrading: true,
      };
    }
  }

  async submitBatchAnswers(studentId: string, sessionId: string, data: SubmitBatchAnswersDTO) {
    const session = await practiceRepository.findById(sessionId);
    const sessionStudentId = (session?.studentId?._id || session?.studentId)?.toString();
    if (!session || sessionStudentId !== studentId.toString()) {
      throw new AppError('Forbidden', 403);
    }
    if (session.status !== 'active') {
      throw new AppError('Active session not found', 404);
    }

    // 1. Timer enforcement (Time Budget)
    const elapsedSeconds = (Date.now() - session.startedAt.getTime()) / 1000;
    if (session.timeBudget && elapsedSeconds > session.timeBudget + 10) {
      // Late submission, but we don't reject it - just mark it.
      session.lateSubmission = true;
    }

    // Save answers directly onto the session placeholders for the worker to read.
    for (const ans of data.answers) {
      const existingAns = session.questionsServed.find(
        (q: any) => (q.questionId?._id || q.questionId).toString() === ans.questionId
      );
      if (existingAns) {
        existingAns.selectedAnswer = ans.selectedAnswer;
        existingAns.writtenAnswer = ans.writtenAnswer;
        if (ans.subPartAnswers && Array.isArray(ans.subPartAnswers)) {
          existingAns.subPartAnswers = ans.subPartAnswers.map((sp) => ({
            partId: sp.partId,
            label: sp.label,
            writtenAnswer: sp.writtenAnswer,
          }));
        }
        existingAns.timeTaken = ans.timeTaken;
      }
    }

    // 2. Mark session as PENDING_GRADING atomically via conditional update
    const updatedSession = await PracticeSession.findOneAndUpdate(
      { _id: sessionId, status: 'active' },
      {
        $set: {
          status: 'PENDING_GRADING',
          endedAt: new Date(),
          questionsAnswered: data.answers.length,
          trustScore: this.calculateTrustScore(session.antiCheatEvents || []),
          ...(session.timeBudget && elapsedSeconds > session.timeBudget + 10 ? { lateSubmission: true } : {}),
        },
      },
      { returnDocument: 'after' }
    );

    if (!updatedSession) {
      throw new AppError('Active session not found or already submitted', 400);
    }

    // 3. Update answers per-item using $elemMatch so we NEVER overwrite ratingApplied or gradingStatus already set
    for (const ans of data.answers) {
      await PracticeSession.updateOne(
        {
          _id: sessionId,
          questionsServed: {
            $elemMatch: {
              questionId: ans.questionId,
              ratingApplied: { $ne: true },
            },
          },
        },
        {
          $set: {
            'questionsServed.$.selectedAnswer': ans.selectedAnswer,
            'questionsServed.$.writtenAnswer': ans.writtenAnswer,
            'questionsServed.$.timeTaken': ans.timeTaken || 0,
            ...(ans.subPartAnswers ? { 'questionsServed.$.subPartAnswers': ans.subPartAnswers } : {}),
          },
        }
      );
    }

    await examQueue.add('finalizeExam', {
      sessionId,
      studentId,
      answers: data.answers
    });

    const finalizedSession = await practiceRepository.findById(sessionId);

    return {
      session: finalizedSession || session,
      completed: finalizedSession?.status === 'completed',
      status: finalizedSession?.status || 'PENDING_GRADING'
    };
  }

  async requeueFailedGrading(sessionId: string, studentId?: string) {
    const session = await practiceRepository.findById(sessionId);
    if (!session) throw new AppError('Session not found', 404);

    const sessionStudentId = (session.studentId?._id || session.studentId)?.toString();
    if (studentId && sessionStudentId !== studentId.toString()) {
      throw new AppError('Forbidden', 403);
    }

    // Idempotent: If already completed, do not double finalize or re-grade
    if (session.status === 'completed') {
      return {
        session,
        requeued: false,
        message: 'Session is already completed'
      };
    }

    // Only re-grades PENDING or FAILED items
    const uncompleted = (session.questionsServed || []).filter(
      (q: any) => q.gradingStatus === 'PENDING' || q.gradingStatus === 'FAILED'
    );

    if (uncompleted.length === 0) {
      // If all items are graded but status is still PENDING_GRADING, finalize atomically once
      if (session.status === 'PENDING_GRADING') {
        const correctAnswersCount = session.questionsServed.filter((q: any) => q.correct === true).length;
        const totalQuestions = session.totalQuestions || session.questionsServed.length;
        const finalScore = totalQuestions > 0 ? (correctAnswersCount / totalQuestions) * 100 : 0;
        const finalized = await PracticeSession.findOneAndUpdate(
          { _id: sessionId, status: 'PENDING_GRADING' },
          {
            $set: {
              status: 'completed',
              score: finalScore,
              correctAnswers: correctAnswersCount,
              endedAt: session.endedAt || new Date()
            }
          },
          { returnDocument: 'after' }
        );
        if (finalized) {
          scoreService.recordSessionScoreSnapshot(sessionId).catch((err) => {
            console.warn(`[PracticeService] Failed to record ScoreSnapshot for session ${sessionId}:`, err);
          });
        }
        return {
          session: finalized || session,
          requeued: false,
          message: 'All items were already graded; session finalized'
        };
      }
      return { session, requeued: false, message: 'No items require grading' };
    }

    const answers = uncompleted.map((q: any) => ({
      questionId: (q.questionId?._id || q.questionId).toString(),
      selectedAnswer: q.selectedAnswer,
      writtenAnswer: q.writtenAnswer,
      timeTaken: q.timeTaken || 0,
    }));

    session.status = 'PENDING_GRADING';
    await session.save();

    await examQueue.add('finalizeExam', {
      sessionId,
      studentId: sessionStudentId,
      answers,
    });

    const refreshedSession = await practiceRepository.findById(sessionId);
    return {
      session: refreshedSession || session,
      requeued: true,
      uncompletedCount: uncompleted.length
    };
  }

  async retryGrading(studentId: string, sessionId: string) {
    const res = await this.requeueFailedGrading(sessionId, studentId);
    return res.session;
  }

  calculateTrustScore(events: any[]): number {
    let score = 100;
    let tabSwitchCount = 0;
    let rightClickCount = 0;

    for (const event of events) {
      switch (event.type) {
        case 'TAB_SWITCH':
          tabSwitchCount++;
          if (tabSwitchCount * 3 <= 20) {
            score -= 3;
          }
          break;
        case 'PASTE_DETECTED':
          score -= 10;
          break;
        case 'FAST_ANSWER':
          score -= 8;
          break;
        case 'DEVTOOLS_DETECTED':
          score -= 15;
          break;
        case 'RIGHT_CLICK_BLOCKED':
          rightClickCount++;
          if (rightClickCount * 1 <= 5) {
            score -= 1;
          }
          break;
      }
    }

    return Math.max(0, score);
  }

  calculateBatchPenalty(events: any[]): number {
    let penalty = 0;
    for (const event of events) {
      switch (event.type) {
        case 'TAB_SWITCH':
          penalty += 3;
          break;
        case 'PASTE_DETECTED':
        case 'AI_PASTE_DETECTED':
          penalty += 10;
          break;
        case 'FAST_ANSWER':
          penalty += 8;
          break;
        case 'DEVTOOLS_DETECTED':
          penalty += 15;
          break;
        case 'RIGHT_CLICK_BLOCKED':
          penalty += 1;
          break;
        case 'MULTIPLE_VOICES_DETECTED':
          penalty += 15;
          break;
        case 'UNNATURAL_TYPING_VELOCITY':
          penalty += 10;
          break;
        case 'AI_HONEYPOT_TRIGGERED':
          penalty += 25;
          break;
        default:
          penalty += 2;
          break;
      }
    }
    return penalty;
  }

  async logAntiCheatEvents(studentId: string, sessionId: string, events: any[]) {
    if (!events || !Array.isArray(events) || events.length === 0) {
      return { trustScore: 100 };
    }

    const penalty = this.calculateBatchPenalty(events);

    // Atomic aggregation pipeline update filtered by _id and studentId clamping trustScore at 0 minimum
    const result = await PracticeSession.findOneAndUpdate(
      { _id: sessionId, studentId },
      [
        {
          $set: {
            antiCheatEvents: {
              $concatArrays: [{ $ifNull: ['$antiCheatEvents', []] }, events],
            },
            trustScore: {
              $max: [0, { $subtract: [{ $ifNull: ['$trustScore', 100] }, penalty] }],
            },
          },
        },
      ],
      { returnDocument: 'after', projection: { trustScore: 1, _id: 1 }, updatePipeline: true } as any
    ).lean();

    if (!result) {
      const sessionExists = await PracticeSession.exists({ _id: sessionId });
      if (sessionExists) {
        throw new AppError('Forbidden', 403);
      }
      throw new AppError('Session not found', 404);
    }

    return { trustScore: (result as any).trustScore ?? 100 };
  }

  async requestExplanation(studentId: string, sessionId: string, answerId: string) {
    const session = await practiceRepository.findById(sessionId);
    if (!session) throw new AppError('Session not found', 404);
    const sessionStudentId = (session.studentId?._id || session.studentId)?.toString();
    if (sessionStudentId !== studentId.toString()) throw new AppError('Forbidden', 403);
    if (session.status === 'active') throw new AppError('Cannot request explanation while exam is in progress', 400);

    // IDOR Check: Ensure the answer actually belongs to this exact session (match answer ID, question ID, or submission ID)
    const answer = session.questionsServed.find((q: any) =>
      q._id?.toString() === answerId ||
      q.questionId?._id?.toString() === answerId ||
      q.questionId?.toString() === answerId ||
      (q as any).submissionId === answerId
    );
    if (!answer) throw new AppError('Answer not found in this session', 404);

    // Duplicate Check: Don't enqueue if already working on it or done
    if (answer.explanationStatus === 'PENDING' || answer.explanationStatus === 'READY') {
      return { status: answer.explanationStatus };
    }

    const questionIdStr = answer.questionId?._id?.toString() || answer.questionId?.toString();
    const question = await questionRepository.findById(questionIdStr);
    if (!question) throw new AppError('Question not found', 404);
    if (question.type !== 'MULTIPLE_CHOICE') throw new AppError('Only MCQ supported for this type of explanation', 400);

    // Update status to prevent race conditions immediately
    await practiceRepository.updateExplanationStatus(sessionId, question._id.toString(), 'PENDING');

    // Enqueue the job
    await aiQueue.add('generateMcqExplanation', {
      sessionId,
      questionId: question._id.toString(),
      questionText: question.questionText,
      selectedOption: answer.selectedAnswer,
      correctOption: question.correctAnswer,
      options: question.options
    });

    return { status: 'PENDING' };
  }

  async listSessions(studentId: string, courseId?: string, limit: number = 10, cursor?: string) {
    return practiceRepository.findSessionsByStudentPaginated(studentId, courseId, limit, cursor);
  }

  async listAllSessions(options: SessionQueryOptions) {
    return practiceRepository.findAllSessions(options);
  }

  /**
   * Generates a pedagogical session summary:
   * - IDOR check (session owner or lecturer/admin)
   * - Score change & predicted score (from ScoreSnapshot and previous snapshots)
   * - Topics improved (topics with correct answers or positive Elo gain)
   * - Focus areas for next session (struggles / missed topics)
   * - Constructive and honest pedagogical feedback
   */
  async getSessionSummary(sessionId: string, user: any) {
    const session = await practiceRepository.findById(sessionId);
    if (!session) {
      throw new AppError('Session not found', 404);
    }

    const sessionStudentId = (session.studentId?._id || session.studentId)?.toString();
    const requestingUserId = (user?._id || user?.id)?.toString();
    const isOwner = sessionStudentId === requestingUserId;
    const isStaff = user?.role === 'admin' || user?.role === 'lecturer' || (user?.roles && (user.roles.includes('admin') || user.roles.includes('lecturer')));

    if (!isOwner && !isStaff) {
      throw new AppError('Forbidden: you do not have permission to access this session summary', 403);
    }

    // 1. Fetch ScoreSnapshot for this session
    const currentSnapshot = await ScoreSnapshot.findOne({ sessionId: session._id }).lean();

    // 2. Fetch previous ScoreSnapshot for comparison (to compute delta)
    let previousSnapshot: any = null;
    let scoreDelta: number | null = null;
    if (currentSnapshot) {
      previousSnapshot = await ScoreSnapshot.findOne({
        studentId: session.studentId,
        courseId: session.courseId,
        createdAt: { $lt: currentSnapshot.createdAt },
      })
        .sort({ createdAt: -1 })
        .lean();

      if (previousSnapshot) {
        scoreDelta = Math.round((currentSnapshot.predictedScore - previousSnapshot.predictedScore) * 10) / 10;
      }
    }

    // 3. Analyze Question Performance by Topic
    const topicStats: Record<string, { topicId: string; name: string; total: number; correct: number; struggles: number }> = {};
    (session.questionsServed || []).forEach((q: any) => {
      const topicId = (q.topicId?._id || q.topicId || q.questionId?.topicId?._id || q.questionId?.topicId)?.toString() || 'general';
      const topicName = q.topicId?.name || q.questionId?.topicId?.name || 'Topic';
      if (!topicStats[topicId]) {
        topicStats[topicId] = { topicId, name: topicName, total: 0, correct: 0, struggles: 0 };
      }
      topicStats[topicId].total += 1;
      if (q.correct === true) {
        topicStats[topicId].correct += 1;
      }
      if (q.flags && (q.flags.includes('STRUGGLE') || q.flags.includes('GUESS'))) {
        topicStats[topicId].struggles += 1;
      }
    });

    const topicsImproved: Array<{ topicId: string; name: string; accuracy: number; questionsAnswered: number }> = [];
    const focusForNextTime: Array<{ topicId: string; name: string; accuracy: number; reason: string }> = [];

    Object.values(topicStats).forEach((t) => {
      const accuracy = t.total > 0 ? Math.round((t.correct / t.total) * 100) : 0;
      if (accuracy >= 60) {
        topicsImproved.push({
          topicId: t.topicId,
          name: t.name,
          accuracy,
          questionsAnswered: t.total,
        });
      } else {
        focusForNextTime.push({
          topicId: t.topicId,
          name: t.name,
          accuracy,
          reason: t.struggles > 0 
            ? `Low accuracy (${accuracy}%) with detected hesitation/struggles.` 
            : `Accuracy at ${accuracy}%. Needs targeted concept reinforcement.`,
        });
      }
    });

    // 4. Constructive, encouraging, and honest feedback
    const answeredCount = session.questionsAnswered || session.questionsServed?.filter((q: any) => q.correct !== null && q.correct !== undefined).length || 0;
    const correctCount = session.correctAnswers || session.questionsServed?.filter((q: any) => q.correct === true).length || 0;
    const accuracyPercent = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

    let pedagogicalTone = '';
    if (accuracyPercent >= 80) {
      pedagogicalTone = 'Outstanding performance! You displayed strong conceptual mastery across the topics served. Keep building on this momentum.';
    } else if (accuracyPercent >= 60) {
      pedagogicalTone = 'Good solid effort today. Your fundamentals are taking shape, and focusing on the identified struggle areas will help boost your score to the next grade band.';
    } else {
      pedagogicalTone = 'A productive diagnostic sitting. Working on difficult topics is how mastery is built; review your missed questions and revisit the explanations before your next session.';
    }

    return {
      sessionId: session._id,
      courseId: session.courseId,
      status: session.status,
      mode: session.mode,
      createdAt: (session as any).createdAt,
      endedAt: session.endedAt || (session as any).updatedAt,
      accuracy: accuracyPercent,
      questionsAnswered: answeredCount,
      correctAnswers: correctCount,
      predictedScore: currentSnapshot?.predictedScore ?? null,
      confidenceRange: currentSnapshot?.confidenceRange ?? null,
      gradeBand: currentSnapshot?.gradeBand ?? null,
      scoreDelta,
      previousScore: previousSnapshot?.predictedScore ?? null,
      topicsImproved,
      focusForNextTime,
      feedback: pedagogicalTone,
    };
  }

  /**
   * Retrieves the complete adaptive decision log and selection audit trail for a session:
   * Accessible by the session owner or lecturers/admins for live demonstration and defense.
   */
  async getSessionDecisionLog(sessionId: string, user: any) {
    const session = await practiceRepository.findById(sessionId);
    if (!session) {
      throw new AppError('Session not found', 404);
    }

    const sessionStudentId = (session.studentId?._id || session.studentId)?.toString();
    const requestingUserId = (user?._id || user?.id)?.toString();
    const isOwner = sessionStudentId === requestingUserId;
    const isStaff = user?.role === 'admin' || user?.role === 'lecturer' || (user?.roles && (user.roles.includes('admin') || user.roles.includes('lecturer')));

    if (!isOwner && !isStaff) {
      throw new AppError('Forbidden: you do not have permission to view the decision logs for this session', 403);
    }

    const decisionLogs = await AdaptiveDecisionLog.find({ sessionId: session._id })
      .populate('questionId', 'questionText type difficulty eloRating')
      .populate('topicId', 'name')
      .sort({ timestamp: 1, createdAt: 1 })
      .lean();

    // Aggregate audit statistics
    const bucketBreakdown: Record<string, number> = {};
    let confidenceBuildersTriggered = 0;
    let rotationGuardInterventions = 0;
    let leitnerReviewsServed = 0;

    decisionLogs.forEach((log) => {
      bucketBreakdown[log.bucket] = (bucketBreakdown[log.bucket] || 0) + 1;
      if (log.bucket === 'confidence_builder') confidenceBuildersTriggered++;
      if (log.bucket === 'leitner_review') leitnerReviewsServed++;
      if (log.flags && log.flags.includes('ROTATION_GUARD')) rotationGuardInterventions++;
    });

    return {
      sessionId: session._id,
      studentId: session.studentId,
      courseId: session.courseId,
      strategy: session.strategy,
      chunkSequence: session.chunkSequence,
      totalDecisions: decisionLogs.length,
      bucketBreakdown,
      auditHighlights: {
        confidenceBuildersTriggered,
        rotationGuardInterventions,
        leitnerReviewsServed,
      },
      decisions: decisionLogs.map((d: any, index: number) => ({
        step: index + 1,
        questionId: d.questionId?._id || d.questionId,
        questionText: d.questionId?.questionText || 'Question item',
        topicId: d.topicId?._id || d.topicId,
        topicName: d.topicId?.name || 'Topic',
        bucket: d.bucket,
        studentElo: d.studentElo,
        targetElo: d.targetElo,
        questionElo: d.questionElo,
        reason: d.reason,
        flags: d.flags || [],
        timestamp: d.timestamp || d.createdAt,
      })),
    };
  }
}
export const practiceService = new PracticeService();
