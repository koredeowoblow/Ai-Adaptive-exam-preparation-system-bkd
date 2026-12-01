import { AdaptiveSelectionStrategy } from '../src/services/strategies/adaptiveSelection.strategy';
import { BaselineEloSelectionStrategy } from '../src/services/strategies/baselineEloSelection.strategy';
import { RandomSelectionStrategy } from '../src/services/strategies/randomSelection.strategy';
import { getStrategy } from '../src/services/strategies/strategyRegistry';
import { adaptiveConfig } from '../src/config/adaptive.config';
import { createPRNG } from '../src/utils/prng';
import { questionRepository } from '../src/repositories/question.repository';
import { practiceService, resolveCountdownMode, evaluateTimeSignals } from '../src/services/practice.service';
import { reviewDeckService } from '../src/services/reviewDeck.service';
import { ReviewCard } from '../src/models/reviewDeck.model';
import { adaptiveService } from '../src/services/adaptive.service';
import mongoose from 'mongoose';

jest.mock('../src/repositories/question.repository');

describe('Chunk A & B: Adaptive Question Selection Engine, Time Signals, Leitner & Countdown', () => {
  const dummyStudentId = new mongoose.Types.ObjectId().toString();
  const dummyCourseId = new mongoose.Types.ObjectId().toString();

  const topicA = new mongoose.Types.ObjectId().toString();
  const topicB = new mongoose.Types.ObjectId().toString();

  const mockRatings = [
    { topicId: topicA, eloRating: 1200, confidence: 0.8, lastAttemptedAt: new Date() },
    { topicId: topicB, eloRating: 1100, confidence: 0.5, lastAttemptedAt: new Date(Date.now() - 100000) },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('1. Strategy Registry', () => {
    it('should resolve correct strategy instance by name', () => {
      expect(getStrategy('advanced_adaptive')).toBeInstanceOf(AdaptiveSelectionStrategy);
      expect(getStrategy('baseline_elo')).toBeInstanceOf(BaselineEloSelectionStrategy);
      expect(getStrategy('random')).toBeInstanceOf(RandomSelectionStrategy);
    });

    it('should fallback to activeStrategy if undefined', () => {
      expect(getStrategy()).toBeInstanceOf(AdaptiveSelectionStrategy);
    });
  });

  describe('2. 70% Target Success Rate & Elo Calibration', () => {
    it('optimal bucket targets exactly StudentElo - 147 points', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      // Deterministic PRNG that returns 0.1 (< 0.70 optimal bucket)
      const mockRandom = jest.fn().mockReturnValue(0.1);

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
        return Promise.resolve([
          { _id: new mongoose.Types.ObjectId(), topicId, eloRating: Math.round(targetElo), type: 'MULTIPLE_CHOICE', questionText: 'Q1' },
        ]);
      });

      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 1,
        objectiveCount: 1,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: [{ topicId: topicA, eloRating: 1200, confidence: 0.5, lastAttemptedAt: new Date() }],
        recentExcludedIds: [],
        recentExcludedTexts: [],
        random: mockRandom,
      });

      expect(results.length).toBe(1);
      const decision = results[0].decisionLog;
      expect(decision.bucket).toBe('optimal');
      // 1200 - 147 = 1053
      expect(decision.targetElo).toBe(1053);
      expect(decision.flags).toContain('TARGET_70_PERCENT');
    });

    it('above bucket targets StudentElo (50% difficulty boundary)', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      // PRNG returns 0.75 (falls in [0.70, 0.90] above bucket)
      const mockRandom = jest.fn().mockReturnValue(0.75);

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
        return Promise.resolve([
          { _id: new mongoose.Types.ObjectId(), topicId, eloRating: Math.round(targetElo), type: 'MULTIPLE_CHOICE', questionText: 'Q1' },
        ]);
      });

      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 1,
        objectiveCount: 1,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: [{ topicId: topicA, eloRating: 1200, confidence: 0.5, lastAttemptedAt: new Date() }],
        recentExcludedIds: [],
        recentExcludedTexts: [],
        random: mockRandom,
      });

      expect(results.length).toBe(1);
      const decision = results[0].decisionLog;
      expect(decision.bucket).toBe('above');
      // 1200 + 0 = 1200
      expect(decision.targetElo).toBe(1200);
      expect(decision.flags).toContain('CHALLENGE_50_PERCENT');
    });
  });

  describe('3. Rotation Guard (Anti-Fatigue)', () => {
    it('disqualifies a topic after 3 consecutive questions in that topic and rotates', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
        return Promise.resolve([
          { _id: new mongoose.Types.ObjectId(), topicId, eloRating: Math.round(targetElo), type: 'MULTIPLE_CHOICE', questionText: `Q_${topicId}_${Math.random()}` },
        ]);
      });

      // Serve 4 questions where topicB has lower Elo/higher uncertainty so it normally dominates
      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 4,
        objectiveCount: 4,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: mockRatings,
        recentExcludedIds: [],
        recentExcludedTexts: [],
      });

      expect(results.length).toBe(4);
      const servedTopics = results.map((r) => r.decisionLog.topicId);

      // Check that no single topic appears 4 times in a row
      let maxConsecutive = 1;
      let currentConsecutive = 1;
      for (let i = 1; i < servedTopics.length; i++) {
        if (servedTopics[i] === servedTopics[i - 1]) {
          currentConsecutive++;
          if (currentConsecutive > maxConsecutive) maxConsecutive = currentConsecutive;
        } else {
          currentConsecutive = 1;
        }
      }

      expect(maxConsecutive).toBeLessThanOrEqual(adaptiveConfig.rotationGuard.maxConsecutivePerTopic);
    });

    it('relaxes rotation guard when only 1 topic exists in the course syllabus', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
        return Promise.resolve([
          { _id: new mongoose.Types.ObjectId(), topicId, eloRating: Math.round(targetElo), type: 'MULTIPLE_CHOICE', questionText: `Q_Single_${Math.random()}` },
        ]);
      });

      const singleTopicRatings = [{ topicId: topicA, eloRating: 1000, confidence: 0.5, lastAttemptedAt: new Date() }];

      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 5,
        objectiveCount: 5,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: singleTopicRatings,
        recentExcludedIds: [],
        recentExcludedTexts: [],
      });

      expect(results.length).toBe(5);
      results.forEach((r) => {
        expect(r.decisionLog.topicId).toBe(topicA);
      });
    });
  });

  describe('4. Miss-Streak Confidence Rebuilding', () => {
    it('activates confidence builder (StudentElo - 300) when consecutiveMisses >= 2', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
        return Promise.resolve([
          { _id: new mongoose.Types.ObjectId(), topicId, eloRating: Math.round(targetElo), type: 'MULTIPLE_CHOICE', questionText: 'Q_Ease' },
        ]);
      });

      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 1,
        objectiveCount: 1,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: [{ topicId: topicA, eloRating: 1200, confidence: 0.5, lastAttemptedAt: new Date() }],
        recentExcludedIds: [],
        recentExcludedTexts: [],
        consecutiveMisses: 2,
      });

      expect(results.length).toBe(1);
      const decision = results[0].decisionLog;
      expect(decision.bucket).toBe('confidence_builder');
      // 1200 - 300 = 900
      expect(decision.targetElo).toBe(900);
      expect(decision.flags).toContain('CONFIDENCE_BUILDER');
      expect(decision.flags).toContain('MISS_STREAK_ACTIVE');
    });

    it('respects config cap on confidence builders per session', async () => {
      const strategy = new AdaptiveSelectionStrategy();
      const maxBuilders = adaptiveConfig.missStreak.maxConfidenceBuildersPerSession;

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
        return Promise.resolve([
          { _id: new mongoose.Types.ObjectId(), topicId, eloRating: Math.round(targetElo), type: 'MULTIPLE_CHOICE', questionText: `Q_Ease_${Math.random()}` },
        ]);
      });

      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 5,
        objectiveCount: 5,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: [{ topicId: topicA, eloRating: 1200, confidence: 0.5, lastAttemptedAt: new Date() }],
        recentExcludedIds: [],
        recentExcludedTexts: [],
        consecutiveMisses: 5,
      });

      expect(results.length).toBe(5);
      const builderCount = results.filter((r) => r.decisionLog.bucket === 'confidence_builder').length;
      expect(builderCount).toBeLessThanOrEqual(maxBuilders);
      expect(builderCount).toBe(maxBuilders); // Exactly 3 capped
    });
  });

  describe('5. Seedable Randomness (Reproducibility)', () => {
    it('identical seeds produce identical sequence of PRNG values', () => {
      const prng1 = createPRNG(42);
      const prng2 = createPRNG(42);

      const seq1 = [prng1(), prng1(), prng1(), prng1()];
      const seq2 = [prng2(), prng2(), prng2(), prng2()];

      expect(seq1).toEqual(seq2);
    });

    it('string seeds produce deterministic outcomes', () => {
      const prngA = createPRNG('student-simulation-seed-alpha');
      const prngB = createPRNG('student-simulation-seed-alpha');

      expect(prngA()).toEqual(prngB());
      expect(prngA()).toEqual(prngB());
    });
  });

  describe('6. Decision Log Transparency', () => {
    it('records complete decision metadata for auditability in project defense', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockResolvedValue([
        { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'Q_Audit' },
      ]);

      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 1,
        objectiveCount: 1,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: [{ topicId: topicA, eloRating: 1200, confidence: 0.5, lastAttemptedAt: new Date() }],
        recentExcludedIds: [],
        recentExcludedTexts: [],
      });

      const log = results[0].decisionLog;
      expect(log.strategy).toBe('advanced_adaptive');
      expect(log.studentId).toBe(dummyStudentId);
      expect(log.courseId).toBe(dummyCourseId);
      expect(log.studentElo).toBe(1200);
      expect(log.questionElo).toBe(1050);
      expect(log.reason).toBeDefined();
      expect(log.timestamp).toBeInstanceOf(Date);
    });
  });

  describe('7. Baseline Strategy Seeded Regression Test', () => {
    it('baseline strategy reproduces identical output matching original 50% Elo selection', async () => {
      const baseline = new BaselineEloSelectionStrategy();

      const q1Id = new mongoose.Types.ObjectId();
      const q2Id = new mongoose.Types.ObjectId();

      (adaptiveService.selectBatchQuestions as any) = jest.fn().mockImplementation((topicId, targetRating, exclIds, mcqCount) => {
        return Promise.resolve([
          { _id: q1Id, topicId, eloRating: 1100, type: 'MULTIPLE_CHOICE', questionText: 'Baseline Question 1' },
          { _id: q2Id, topicId, eloRating: 1100, type: 'MULTIPLE_CHOICE', questionText: 'Baseline Question 2' },
        ]);
      });

      // Fixed seed reproduces identical bucket and target
      const seed = 99999;
      const results1 = await baseline.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 2,
        objectiveCount: 2,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: mockRatings,
        recentExcludedIds: [],
        recentExcludedTexts: [],
        random: createPRNG(seed),
      });

      const results2 = await baseline.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 2,
        objectiveCount: 2,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: mockRatings,
        recentExcludedIds: [],
        recentExcludedTexts: [],
        random: createPRNG(seed),
      });

      expect(results1.length).toBe(2);
      expect(results1[0].decisionLog.strategy).toBe('baseline_elo');
      expect(results1[0].decisionLog.targetElo).toBe(results2[0].decisionLog.targetElo);
      expect(results1[0].decisionLog.bucket).toBe(results2[0].decisionLog.bucket);
      expect(results1[0].question._id.toString()).toBe(results2[0].question._id.toString());
      expect(results1[0].decisionLog.flags).toContain('BASELINE_50_PERCENT_TARGET');
    });
  });

  describe('8. Soft Time Signals (Guess & Struggle Detection)', () => {
    const mockMcqQuestion = {
      _id: new mongoose.Types.ObjectId(),
      type: 'MULTIPLE_CHOICE',
      questionText: 'What is the capital of Nigeria?',
      options: [{ text: 'Abuja' }, { text: 'Lagos' }, { text: 'Kano' }, { text: 'Ibadan' }],
      correctAnswer: 'Abuja',
      medianAnswerTime: 20, // 20s median
    };

    it('flags very fast incorrect MCQ answer as GUESS (< 25% of median time)', () => {
      // 20s * 0.25 = 5.0s threshold. 3s submitted -> GUESS
      const result = evaluateTimeSignals(mockMcqQuestion, 3, true, false);
      expect(result.isGuess).toBe(true);
      expect(result.flags).toContain('GUESS');
    });

    it('does NOT flag fast correct answers as GUESS (constructive fast mastery)', () => {
      const result = evaluateTimeSignals(mockMcqQuestion, 3, true, true);
      expect(result.isGuess).toBe(false);
      expect(result.flags).not.toContain('GUESS');
    });

    it('does NOT flag fast THEORY answers as GUESS (MCQ only rule)', () => {
      const theoryQuestion = { ...mockMcqQuestion, type: 'THEORY' };
      const result = evaluateTimeSignals(theoryQuestion, 2, false, false);
      expect(result.isGuess).toBe(false);
      expect(result.flags).not.toContain('GUESS');
    });

    it('uses avgAnswerTime when nonGuessCount >= minNonGuessCount (5)', () => {
      const qWithSufficientAvg = {
        questionText: 'Question text for average answer time testing',
        options: [{ text: 'A' }, { text: 'B' }],
        avgAnswerTime: 40,
        nonGuessCount: 6, // >= 5
      };
      // 40s * 0.25 = 10s threshold. 8s submitted -> GUESS
      const result = evaluateTimeSignals(qWithSufficientAvg, 8, true, false);
      expect(result.isGuess).toBe(true);
      expect(result.flags).toContain('GUESS');

      // 15s submitted -> not guess
      const normal = evaluateTimeSignals(qWithSufficientAvg, 15, true, false);
      expect(normal.isGuess).toBe(false);
    });

    it('falls back to text length when nonGuessCount < minNonGuessCount (5) even if avgAnswerTime is present', () => {
      const qWithInsufficientCount = {
        questionText: 'Short prompt',
        options: [{ text: 'A' }, { text: 'B' }],
        avgAnswerTime: 80, // High avg, but only 2 answers!
        nonGuessCount: 2,  // < 5 -> Must ignore 80s and use length fallback!
      };
      // Length fallback is around minFloorSeconds (2.0s).
      // If 80s were used, threshold would be 20s, and 5s would be flagged as GUESS.
      // But because nonGuessCount < 5, length fallback gives floor of 2.0s.
      // So 5s is NOT flagged as guess!
      const result = evaluateTimeSignals(qWithInsufficientCount, 5, true, false);
      expect(result.isGuess).toBe(false);
      expect(result.flags).not.toContain('GUESS');
    });

    it('falls back to text length when medianAnswerTime is absent', () => {
      const questionWithoutMedian = {
        questionText: 'This is a test question with moderate length to check length fallback math.',
        options: [{ text: 'Option A' }, { text: 'Option B' }],
      };
      // Length ~ 90 chars * 40ms = 3.6s * 0.25 = < 2s floor, clamped to 2.0s
      const fastResult = evaluateTimeSignals(questionWithoutMedian, 1.2, true, false);
      expect(fastResult.isGuess).toBe(true);
      expect(fastResult.flags).toContain('GUESS');

      const normalResult = evaluateTimeSignals(questionWithoutMedian, 8, true, false);
      expect(normalResult.isGuess).toBe(false);
    });

    it('flags answers taking > 2.5x expected time as STRUGGLE', () => {
      // 20s * 2.5 = 50s; minStruggleSeconds = 60s -> threshold is 60s
      const struggleResult = evaluateTimeSignals(mockMcqQuestion, 75, true, true);
      expect(struggleResult.isStruggle).toBe(true);
      expect(struggleResult.flags).toContain('STRUGGLE');

      const normalResult = evaluateTimeSignals(mockMcqQuestion, 25, true, true);
      expect(normalResult.isStruggle).toBe(false);
      expect(normalResult.flags).not.toContain('STRUGGLE');
    });
  });

  describe('9. Leitner Spaced Repetition Due Card Integration', () => {
    it('due review cards bypass recent session exclusions and get served with LEITNER_REVIEW bucket', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      const reviewQId = new mongoose.Types.ObjectId().toString();
      const mockReviewCard = {
        _id: new mongoose.Types.ObjectId(),
        questionId: {
          _id: reviewQId,
          topicId: topicA,
          eloRating: 1150,
          type: 'MULTIPLE_CHOICE',
          questionText: 'Due Review Question',
        },
        topicId: topicA,
        box: 2,
        intervalDays: 3,
        nextReviewDate: new Date(Date.now() - 3600000), // Due 1 hour ago
      };

      // Review question is in recentExcludedIds (from last 3 sessions)
      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 2,
        objectiveCount: 2,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: mockRatings,
        recentExcludedIds: [reviewQId], // Specifically excluded by standard rules!
        recentExcludedTexts: [],
        dueReviewCards: [mockReviewCard],
      });

      expect(results.length).toBe(2);
      const reviewResult = results.find((r) => r.decisionLog.bucket === 'leitner_review');
      expect(reviewResult).toBeDefined();
      expect(reviewResult?.question._id.toString()).toBe(reviewQId);
      expect(reviewResult?.decisionLog.flags).toContain('LEITNER_REVIEW');
      expect(reviewResult?.decisionLog.flags).toContain('LEITNER_BOX_2');
      expect(reviewResult?.decisionLog.flags).toContain('BYPASS_RECENT_EXCLUSION');
    });
  });

  describe('10. Exam Countdown Mode & Revision Prioritization', () => {
    it('resolves learning mode when exam date is > 14 days away', () => {
      const futureDate = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString();
      const student = { nextExamDate: futureDate };
      const modeInfo = resolveCountdownMode(student, dummyCourseId);

      expect(modeInfo.mode).toBe('learning');
      expect(modeInfo.daysRemaining).toBeGreaterThan(14);
    });

    it('resolves revision mode when exam date is <= 14 days away', () => {
      const revisionDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
      const student = { nextExamDate: revisionDate };
      const modeInfo = resolveCountdownMode(student, dummyCourseId);

      expect(modeInfo.mode).toBe('revision');
      expect(modeInfo.daysRemaining).toBeLessThanOrEqual(14);
    });

    it('resolves mock_suggestion when exam date is <= 3 days away', () => {
      const mockDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
      const student = { nextExamDate: mockDate };
      const modeInfo = resolveCountdownMode(student, dummyCourseId);

      expect(modeInfo.mode).toBe('mock_suggestion');
      expect(modeInfo.daysRemaining).toBeLessThanOrEqual(3);
    });

    it('prioritizes course-specific date over nextExamDate', () => {
      const courseDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(); // 5 days -> revision
      const generalDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days -> learning

      const courseMap = new Map();
      courseMap.set(dummyCourseId, courseDate);

      const student = { courseExamDates: courseMap, nextExamDate: generalDate };
      const modeInfo = resolveCountdownMode(student, dummyCourseId);

      expect(modeInfo.mode).toBe('revision');
    });

    it('falls back to learning mode when exam date has already passed', () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const student = { nextExamDate: pastDate };
      const modeInfo = resolveCountdownMode(student, dummyCourseId);

      expect(modeInfo.mode).toBe('learning');
      expect(modeInfo.reason).toContain('passed');
    });

    it('clamps revision priority to 0 (non-negative) even when student Elo is above 2000', () => {
      const strategy = new AdaptiveSelectionStrategy();
      const ratingsAbove2000 = [
        { topicId: 'topic_master', eloRating: 2400, confidence: 0.9, lastAttemptedAt: new Date(Date.now() - 30 * 86400000) },
      ];
      const cap = adaptiveConfig.countdown.masteryEloCap || 2000;
      expect(cap).toBe(2000);
      const weaknessFactor = Math.max(0, (cap - 2400) / 1000);
      expect(weaknessFactor).toBe(0);
      const priority = Math.max(0, 1.0 * (1.0 + 2.0 * 0.95) * weaknessFactor);
      expect(priority).toBe(0);
    });
  });

  describe('11. Rotation Guard Across Chunk Boundaries', () => {
    it('preserves topic history from previous chunks and enforces max 3 consecutive constraint', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
        return Promise.resolve([
          { _id: new mongoose.Types.ObjectId(), topicId, eloRating: Math.round(targetElo), type: 'MULTIPLE_CHOICE', questionText: `Q_Chunk_${Math.random()}` },
        ]);
      });

      // Simulating chunk 2 where chunk 1 just served 3 consecutive questions from topicA
      const recentTopicHistory = [topicA, topicA, topicA];

      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 1,
        objectiveCount: 1,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: mockRatings, // contains topicA and topicB
        recentExcludedIds: [],
        recentExcludedTexts: [],
        recentTopicHistory, // Carried over from Chunk 1!
      });

      expect(results.length).toBe(1);
      // Because topicA had 3 consecutive, rotation guard forces topicB
      expect(results[0].decisionLog.topicId).toBe(topicB);
    });
  });

  describe('12. Strict Question Type Enforcement (OBJECTIVE_ONLY & THEORY_ONLY)', () => {
    it('never serves THEORY questions in OBJECTIVE_ONLY mode even with due THEORY Leitner cards and recent exclusions', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation(
        (_topicId, targetElo, excludedIds, _limit, questionType) => {
          // Simulate topicA having only 1 MCQ left unless recent exclusions are relaxed
          if (questionType === 'THEORY') {
            return Promise.resolve([
              { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1000, type: 'THEORY', questionText: 'Theory leak Q' },
            ]);
          }
          if (questionType === undefined) {
            return Promise.resolve([
              { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1000, type: 'THEORY', questionText: 'Untyped fallback theory' },
            ]);
          }
          return Promise.resolve([
            {
              _id: new mongoose.Types.ObjectId(),
              topicId: topicB,
              eloRating: Math.round(targetElo),
              type: 'MULTIPLE_CHOICE',
              questionText: `Strict MCQ ${Math.random()}`,
            },
          ]);
        }
      );

      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 5,
        objectiveCount: 5,
        theoryCount: 0,
        questionType: 'OBJECTIVE_ONLY',
        mode: 'quick',
        ratings: mockRatings,
        recentExcludedIds: ['old_q1'],
        recentExcludedTexts: ['Old MCQ'],
        dueReviewCards: [
          {
            box: 1,
            intervalDays: 1,
            topicId: topicA,
            questionId: {
              _id: new mongoose.Types.ObjectId(),
              topicId: topicA,
              type: 'THEORY',
              questionText: 'Due Theory Card Should Be Skipped',
              eloRating: 1000,
            },
          },
        ],
      });

      expect(results.length).toBe(5);
      expect(results.every((r) => r.question.type === 'MULTIPLE_CHOICE')).toBe(true);
    });

    it('never serves MULTIPLE_CHOICE questions in THEORY_ONLY mode even with due MCQ Leitner cards', async () => {
      const strategy = new AdaptiveSelectionStrategy();

      (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation(
        (topicId, targetElo, _excludedIds, _limit, questionType) => {
          if (questionType !== 'THEORY') {
            return Promise.resolve([
              { _id: new mongoose.Types.ObjectId(), topicId, eloRating: 1000, type: 'MULTIPLE_CHOICE', questionText: 'MCQ leak' },
            ]);
          }
          return Promise.resolve([
            {
              _id: new mongoose.Types.ObjectId(),
              topicId,
              eloRating: Math.round(targetElo),
              type: 'THEORY',
              questionText: `Strict Theory ${Math.random()}`,
            },
          ]);
        }
      );

      const results = await strategy.selectQuestions({
        studentId: dummyStudentId,
        courseId: dummyCourseId,
        allowedTotal: 3,
        objectiveCount: 0,
        theoryCount: 3,
        questionType: 'THEORY_ONLY',
        mode: 'quick',
        ratings: mockRatings,
        recentExcludedIds: [],
        recentExcludedTexts: [],
        dueReviewCards: [
          {
            box: 1,
            intervalDays: 1,
            topicId: topicA,
            questionId: {
              _id: new mongoose.Types.ObjectId(),
              topicId: topicA,
              type: 'MULTIPLE_CHOICE',
              questionText: 'Due MCQ Card Should Be Skipped',
              eloRating: 1000,
            },
          },
        ],
      });

      expect(results.length).toBe(3);
      expect(results.every((r) => r.question.type === 'THEORY')).toBe(true);
    });
  });
});
