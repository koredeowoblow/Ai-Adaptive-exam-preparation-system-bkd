import {
  IQuestionSelectionStrategy,
  QuestionSelectionContext,
  SelectedQuestionResult,
  IAdaptiveDecisionLogEntry,
  AdaptiveBucket,
} from '../../types/adaptive.types';
import { adaptiveConfig } from '../../config/adaptive.config';
import { getTopicWeights } from '../../config/examScore.config';
import { questionRepository } from '../../repositories/question.repository';
import { adaptiveService } from '../adaptive.service';

export class AdaptiveSelectionStrategy implements IQuestionSelectionStrategy {
  readonly name = 'advanced_adaptive' as const;

  /**
   * Selects an adaptive sequence of questions balancing:
   * 1. 70% target success rate (target Elo = student Elo - 147)
   * 2. Topic rotation guard (max 3 consecutive questions from the same topic)
   * 3. Miss-streak easing (confidence builders at student Elo - 300)
   * 4. Reproducible randomness via seedable PRNG
   * 5. Leitner Spaced Repetition due review card interleaving (bypassing 3-session exclusion)
   * 6. Exam Countdown Revision Mode (prioritizing high-weight decayed topics)
   */
  async selectQuestions(ctx: QuestionSelectionContext): Promise<SelectedQuestionResult[]> {
    const {
      ratings,
      allowedTotal,
      objectiveCount,
      theoryCount,
      recentExcludedIds,
      recentExcludedTexts,
      mode,
      studentId,
      courseId,
    } = ctx;

    const randFn = ctx.random || Math.random;

    const seenIds = new Set<string>();
    const checkedDueCardIds = new Set<string>();
    const sessionSeenTexts = new Set<string>();
    const recentTextSet = new Set<string>(
      recentExcludedTexts.map((t) => (t || '').trim().toLowerCase()).filter(Boolean)
    );

    const strictType: 'MULTIPLE_CHOICE' | 'THEORY' | undefined =
      ctx.questionType === 'OBJECTIVE_ONLY'
        ? 'MULTIPLE_CHOICE'
        : ctx.questionType === 'THEORY_ONLY'
          ? 'THEORY'
          : undefined;

    const results: SelectedQuestionResult[] = [];
    // Initialize topic history from previous chunks in the sitting (if any) to preserve rotation guard across chunks
    const topicHistory: string[] = ctx.recentTopicHistory ? [...ctx.recentTopicHistory] : [];

    let remainingMCQ = strictType === 'THEORY' ? 0 : objectiveCount;
    let remainingTheory = strictType === 'MULTIPLE_CHOICE' ? 0 : theoryCount;
    let confidenceBuildersUsed = 0;
    let reviewCardsServed = 0;

    // Track active miss streak from current sitting (or recent session if fresh)
    let activeMissStreak = ctx.consecutiveMisses || 0;

    while (results.length < allowedTotal) {
      // 0. Interleave Leitner Spaced Repetition Due Card if available, matching questionType, and under quota
      if (
        adaptiveConfig.leitner.enabled &&
        ctx.dueReviewCards &&
        ctx.dueReviewCards.length > 0 &&
        reviewCardsServed < adaptiveConfig.leitner.quotaPerChunk
      ) {
        const nextDueCard = ctx.dueReviewCards.find((card) => {
          const rawQ = card.questionId;
          const cardQId = (rawQ?._id || rawQ)?.toString();
          if (!cardQId || seenIds.has(cardQId) || checkedDueCardIds.has(cardQId)) return false;
          const cardType = typeof rawQ === 'object' && rawQ?.type ? rawQ.type : undefined;
          if (strictType && cardType && cardType !== strictType) return false;
          if (!strictType) {
            if (cardType === 'THEORY' && remainingTheory <= 0) return false;
            if (cardType && cardType !== 'THEORY' && remainingMCQ <= 0) return false;
          }
          return true;
        });

        if (nextDueCard) {
          let cardQuestion = nextDueCard.questionId;
          const cardQId = (cardQuestion?._id || cardQuestion).toString();
          checkedDueCardIds.add(cardQId);
          if (!cardQuestion || typeof cardQuestion === 'string' || !cardQuestion.questionText) {
            cardQuestion = await questionRepository.findByIdDirect(cardQId);
          }

          const cardType = cardQuestion?.type === 'THEORY' ? 'THEORY' : 'MULTIPLE_CHOICE';
          const matchesTypeQuota = strictType
            ? cardType === strictType
            : cardType === 'THEORY'
              ? remainingTheory > 0
              : remainingMCQ > 0;

          if (cardQuestion && matchesTypeQuota) {
            seenIds.add(cardQId);
            const normText = (cardQuestion.questionText || '').trim().toLowerCase();
            if (normText) sessionSeenTexts.add(normText);

            if (cardType === 'THEORY') {
              remainingTheory = Math.max(0, remainingTheory - 1);
            } else {
              remainingMCQ = Math.max(0, remainingMCQ - 1);
            }

            const cardTopicId = (cardQuestion.topicId?._id || cardQuestion.topicId || nextDueCard.topicId?._id || nextDueCard.topicId)?.toString();
            topicHistory.push(cardTopicId);
            reviewCardsServed++;

            const topicRating = ratings.find((r) => r.topicId === cardTopicId);
            const studentElo = topicRating ? topicRating.eloRating : adaptiveConfig.defaultElo;
            const flags = [
              'LEITNER_REVIEW',
              `LEITNER_BOX_${nextDueCard.box || 1}`,
              'BYPASS_RECENT_EXCLUSION',
            ];

            const decisionLog: IAdaptiveDecisionLogEntry = {
              sessionId: ctx.sessionId,
              studentId,
              courseId,
              questionId: cardQId,
              topicId: cardTopicId,
              strategy: 'advanced_adaptive',
              bucket: 'leitner_review',
              studentElo,
              targetElo: cardQuestion.eloRating || 1000,
              questionElo: cardQuestion.eloRating || 1000,
              mode,
              flags,
              reason: `Leitner spaced repetition review card due (Box ${nextDueCard.box || 1}, interval ${nextDueCard.intervalDays || 1}d) bypassing recent session exclusions.`,
              timestamp: new Date(),
            };

            results.push({ question: cardQuestion, decisionLog });
            continue;
          }
        }
      }

      // 1. Determine eligible topics based on Rotation Guard
      const eligibleRatings = this.filterEligibleTopics(ratings, topicHistory);
      const isGuardRelaxed = eligibleRatings.length === 1 && ratings.length > 1;

      // 2. Select priority topic: countdown revision mode or standard weak/uncertain topic
      let selectedTopic: { topicId: string; eloRating: number; confidence: number; lastAttemptedAt: Date };
      const isCountdownRevision = ctx.countdownMode === 'revision';

      if (isCountdownRevision) {
        selectedTopic = this.selectRevisionPriorityTopic(eligibleRatings, courseId);
      } else {
        selectedTopic = adaptiveService.selectPriorityTopic(eligibleRatings);
      }

      // 3. Determine bucket & target Elo
      let bucket: AdaptiveBucket;
      let targetElo: number;
      const flags: string[] = [];

      if (isCountdownRevision) {
        flags.push('COUNTDOWN_REVISION');
      }
      if (ctx.countdownMode === 'mock_suggestion') {
        flags.push('MOCK_SUGGESTION_ACTIVE');
      }

      const shouldApplyConfidenceBuilder =
        activeMissStreak >= adaptiveConfig.missStreak.triggerLength &&
        confidenceBuildersUsed < adaptiveConfig.missStreak.maxConfidenceBuildersPerSession;

      if (shouldApplyConfidenceBuilder) {
        bucket = 'confidence_builder';
        targetElo = selectedTopic.eloRating + adaptiveConfig.missStreak.confidenceBuilderEloOffset; // -300
        flags.push('MISS_STREAK_ACTIVE', 'CONFIDENCE_BUILDER');
        confidenceBuildersUsed++;
      } else {
        const rand = randFn();
        if (rand < adaptiveConfig.buckets.optimal.probability) {
          bucket = 'optimal';
          targetElo = selectedTopic.eloRating + adaptiveConfig.buckets.optimal.offset; // -147
          flags.push('TARGET_70_PERCENT');
        } else if (
          rand <
          adaptiveConfig.buckets.optimal.probability + adaptiveConfig.buckets.above.probability
        ) {
          bucket = 'above';
          targetElo = selectedTopic.eloRating + adaptiveConfig.buckets.above.offset; // 0 (50% target)
          flags.push('CHALLENGE_50_PERCENT');
        } else {
          bucket = 'explore';
          const variance = (randFn() * 2 - 1) * adaptiveConfig.buckets.explore.variance;
          targetElo = selectedTopic.eloRating + adaptiveConfig.targetEloOffset + variance;
          flags.push('ZONE_OF_PROXIMAL_EXPLORATION');
        }
      }

      if (isGuardRelaxed) {
        flags.push('ROTATION_GUARD_RELAXED');
      }

      // 4. Determine needed question type for this slot (never violate strict OBJECTIVE_ONLY / THEORY_ONLY)
      const neededType: 'MULTIPLE_CHOICE' | 'THEORY' = strictType
        ? strictType
        : remainingTheory > 0 && remainingMCQ > 0
          ? randFn() < 0.5 ? 'THEORY' : 'MULTIPLE_CHOICE'
          : remainingTheory > 0 ? 'THEORY' : 'MULTIPLE_CHOICE';

      // 5. Fetch closest question from topic matching neededType
      const combinedExcludedIds = Array.from(new Set([...recentExcludedIds, ...seenIds]));
      const combinedExcludedTexts = Array.from(new Set([...recentTextSet, ...sessionSeenTexts]));
      const otherTopicRatings = ratings.filter((r) => r.topicId !== selectedTopic.topicId);

      let candidateQuestions = await questionRepository.findManyOptimalQuestions(
        selectedTopic.topicId,
        targetElo,
        combinedExcludedIds,
        1,
        neededType,
        combinedExcludedTexts
      );

      // Fallback 1: Try other course topics preserving neededType and recent exclusions
      if (candidateQuestions.length === 0) {
        for (const fallbackTopic of otherTopicRatings) {
          candidateQuestions = await questionRepository.findManyOptimalQuestions(
            fallbackTopic.topicId,
            targetElo,
            combinedExcludedIds,
            1,
            neededType,
            combinedExcludedTexts
          );
          if (candidateQuestions.length > 0) break;
        }
      }

      // Fallback 2: Relax recent session exclusions (still excluding in-session seenIds) while strictly preserving neededType
      if (candidateQuestions.length === 0 && (recentExcludedIds.length > 0 || recentTextSet.size > 0)) {
        candidateQuestions = await questionRepository.findManyOptimalQuestions(
          selectedTopic.topicId,
          targetElo,
          Array.from(seenIds),
          1,
          neededType,
          Array.from(sessionSeenTexts)
        );
        if (candidateQuestions.length === 0) {
          for (const fallbackTopic of otherTopicRatings) {
            candidateQuestions = await questionRepository.findManyOptimalQuestions(
              fallbackTopic.topicId,
              targetElo,
              Array.from(seenIds),
              1,
              neededType,
              Array.from(sessionSeenTexts)
            );
            if (candidateQuestions.length > 0) break;
          }
        }
      }

      // Fallback 3 (MIXED mode only): allow opposite type when neededType is exhausted across all topics
      if (candidateQuestions.length === 0 && !strictType) {
        candidateQuestions = await questionRepository.findManyOptimalQuestions(
          selectedTopic.topicId,
          targetElo,
          Array.from(seenIds),
          1,
          undefined,
          Array.from(sessionSeenTexts)
        );
        if (candidateQuestions.length === 0) {
          for (const fallbackTopic of otherTopicRatings) {
            candidateQuestions = await questionRepository.findManyOptimalQuestions(
              fallbackTopic.topicId,
              targetElo,
              Array.from(seenIds),
              1,
              undefined,
              Array.from(sessionSeenTexts)
            );
            if (candidateQuestions.length > 0) break;
          }
        }
      }

      if (candidateQuestions.length === 0) break;

      const q = candidateQuestions[0];
      const idStr = q._id.toString();
      const norm = (q.questionText || '').trim().toLowerCase();

      seenIds.add(idStr);
      if (norm) sessionSeenTexts.add(norm);

      if (q.type === 'THEORY') {
        remainingTheory = Math.max(0, remainingTheory - 1);
      } else {
        remainingMCQ = Math.max(0, remainingMCQ - 1);
      }

      const qTopicId = (q.topicId?._id || q.topicId).toString();
      topicHistory.push(qTopicId);

      const decisionLog: IAdaptiveDecisionLogEntry = {
        sessionId: ctx.sessionId,
        studentId,
        courseId,
        questionId: idStr,
        topicId: qTopicId,
        strategy: 'advanced_adaptive',
        bucket,
        studentElo: selectedTopic.eloRating,
        targetElo: Math.round(targetElo),
        questionElo: q.eloRating || 1000,
        mode,
        flags,
        reason: this.generatePlainLanguageReason(
          bucket,
          selectedTopic.eloRating,
          targetElo,
          q.eloRating || 1000,
          flags
        ),
        timestamp: new Date(),
      };

      results.push({ question: q, decisionLog });
    }

    return results;
  }

  /**
   * Rotation Guard: Excludes a topic if the last 3 served questions all belong to it,
   * relaxing if only 1 topic exists in the course.
   */
  filterEligibleTopics(
    ratings: Array<{ topicId: string; eloRating: number; confidence: number; lastAttemptedAt: Date }>,
    topicHistory: string[]
  ) {
    if (ratings.length <= 1) {
      return ratings; // Cannot rotate with only 1 topic in syllabus
    }

    const maxConsecutive = adaptiveConfig.rotationGuard.maxConsecutivePerTopic;
    if (topicHistory.length < maxConsecutive) {
      return ratings;
    }

    const lastSlice = topicHistory.slice(-maxConsecutive);
    const allSame = lastSlice.every((t) => t === lastSlice[0]);

    if (allSame) {
      const fatiguedTopicId = lastSlice[0];
      const filtered = ratings.filter((r) => r.topicId !== fatiguedTopicId);
      // Relax guard if filtering would leave zero eligible topics
      return filtered.length > 0 ? filtered : ratings;
    }

    return ratings;
  }

  /**
   * Prioritizes topics in revision mode based on exam syllabus weight and mastery decay.
   * Topics not practiced recently or with high weight receive priority.
   */
  selectRevisionPriorityTopic(
    ratings: Array<{ topicId: string; eloRating: number; confidence: number; lastAttemptedAt: Date }>,
    courseId: string
  ) {
    if (ratings.length === 0) throw new Error('No topics available');
    const topicWeights = getTopicWeights(courseId, ratings);
    const now = Date.now();
    const halfLife = adaptiveConfig.countdown.decayHalfLifeDays || 7;
    const lambda = Math.LN2 / halfLife;

    let bestTopic = ratings[0];
    let highestPriority = -Infinity;

    for (const r of ratings) {
      const weight = topicWeights.get(r.topicId) || (1 / ratings.length);
      const daysSinceAttempt = r.lastAttemptedAt
        ? Math.max(0, (now - new Date(r.lastAttemptedAt).getTime()) / (1000 * 60 * 60 * 24))
        : 30; // 30 days default if never attempted
      const decayFactor = Math.max(0, 1 - Math.exp(-lambda * daysSinceAttempt));
      const masteryCap = adaptiveConfig.countdown.masteryEloCap || 2000;
      const weaknessFactor = Math.max(0, (masteryCap - r.eloRating) / 1000);
      const decayMult = adaptiveConfig.countdown.revisionDecayMultiplier ?? 2.0;
      const priority = Math.max(0, weight * (1.0 + decayMult * decayFactor) * weaknessFactor);

      if (priority > highestPriority) {
        highestPriority = priority;
        bestTopic = r;
      }
    }
    return bestTopic;
  }

  private generatePlainLanguageReason(
    bucket: AdaptiveBucket,
    studentElo: number,
    targetElo: number,
    questionElo: number,
    flags: string[]
  ): string {
    if (bucket === 'leitner_review') {
      return `Leitner spaced repetition review card due, bypassing recent exclusions.`;
    }
    if (bucket === 'confidence_builder') {
      return `Confidence builder served after miss streak (target Elo: ${Math.round(targetElo)} vs question Elo: ${questionElo}, ~85% success probability).`;
    }
    if (bucket === 'optimal') {
      return `Optimal 70% success target selected (student Elo: ${Math.round(studentElo)}, target Elo: ${Math.round(targetElo)}, question Elo: ${questionElo}).`;
    }
    if (bucket === 'above') {
      return `Challenge question selected at 50% success probability to test upper ability bound (target Elo: ${Math.round(targetElo)}, question Elo: ${questionElo}).`;
    }
    if (bucket === 'explore') {
      return `Exploration question selected in Proximal Development zone (target Elo: ${Math.round(targetElo)}, question Elo: ${questionElo}).`;
    }
    return `Adaptive selection targeting Elo ${Math.round(targetElo)} for student Elo ${Math.round(studentElo)}.`;
  }
}
