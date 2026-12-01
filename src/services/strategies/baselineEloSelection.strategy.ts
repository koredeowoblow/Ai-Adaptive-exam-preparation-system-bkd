import {
  IQuestionSelectionStrategy,
  QuestionSelectionContext,
  SelectedQuestionResult,
  IAdaptiveDecisionLogEntry,
} from '../../types/adaptive.types';
import { questionRepository } from '../../repositories/question.repository';
import { adaptiveService } from '../adaptive.service';

export class BaselineEloSelectionStrategy implements IQuestionSelectionStrategy {
  readonly name = 'baseline_elo' as const;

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

    const priorityTopic = adaptiveService.selectPriorityTopic(ratings);
    const rand = ctx.random ? ctx.random() : Math.random();
    const strategy = rand < 0.7 ? 'optimal' : rand < 0.9 ? 'above' : 'explore';

    let targetRating: number;
    if (strategy === 'above') {
      targetRating = priorityTopic.eloRating + 150;
    } else if (strategy === 'explore') {
      const spread = (ctx.random ? ctx.random() : Math.random()) * 600 - 300;
      targetRating = priorityTopic.eloRating + spread;
    } else {
      targetRating = priorityTopic.eloRating; // Exact match = 50% probability
    }

    const seenIds = new Set<string>();
    const seenTexts = new Set<string>();
    const results: SelectedQuestionResult[] = [];

    const strictType: 'MULTIPLE_CHOICE' | 'THEORY' | undefined =
      ctx.questionType === 'OBJECTIVE_ONLY'
        ? 'MULTIPLE_CHOICE'
        : ctx.questionType === 'THEORY_ONLY'
          ? 'THEORY'
          : undefined;

    let remainingMCQ = strictType === 'THEORY' ? 0 : objectiveCount;
    let remainingTheory = strictType === 'MULTIPLE_CHOICE' ? 0 : theoryCount;

    const consume = (questions: any[], topicId: string, currentTargetElo: number, bucketName: any) => {
      for (const q of questions) {
        if (results.length >= allowedTotal) break;
        if (strictType && q.type !== strictType) continue;
        const idStr = q._id.toString();
        const norm = (q.questionText || '').trim().toLowerCase();

        if (!seenIds.has(idStr) && !seenTexts.has(norm)) {
          seenIds.add(idStr);
          if (norm) seenTexts.add(norm);

          if (q.type === 'THEORY') {
            remainingTheory = Math.max(0, remainingTheory - 1);
          } else {
            remainingMCQ = Math.max(0, remainingMCQ - 1);
          }

          const decisionLog: IAdaptiveDecisionLogEntry = {
            sessionId: ctx.sessionId,
            studentId,
            courseId,
            questionId: idStr,
            topicId,
            strategy: 'baseline_elo',
            bucket: bucketName,
            studentElo: priorityTopic.eloRating,
            targetElo: Math.round(currentTargetElo),
            questionElo: q.eloRating || 1000,
            mode,
            flags: ['BASELINE_50_PERCENT_TARGET'],
            reason: `Selected via baseline Elo logic (bucket: ${bucketName}, target: ${Math.round(currentTargetElo)})`,
            timestamp: new Date(),
          };

          results.push({ question: q, decisionLog });
        }
      }
    };

    const fetchFromTopic = async (topicId: string, neededMCQ: number, neededTheory: number) => {
      if (neededMCQ <= 0 && neededTheory <= 0) return [];
      const combinedExcludedIds = Array.from(new Set([...recentExcludedIds, ...seenIds]));
      const combinedExcludedTexts = Array.from(new Set([...recentExcludedTexts, ...seenTexts]));

      let batch = await adaptiveService.selectBatchQuestions(
        topicId,
        targetRating,
        combinedExcludedIds,
        neededMCQ,
        neededTheory,
        combinedExcludedTexts
      );

      if (batch.length < neededMCQ + neededTheory && recentExcludedIds.length > 0) {
        batch = await adaptiveService.selectBatchQuestions(
          topicId,
          targetRating,
          Array.from(seenIds),
          neededMCQ,
          neededTheory,
          Array.from(seenTexts)
        );
      }

      return batch;
    };

    // 1. Initial priority topic
    const initialBatch = await fetchFromTopic(priorityTopic.topicId, remainingMCQ, remainingTheory);
    consume(initialBatch, priorityTopic.topicId, targetRating, strategy);

    // 2. Fill deficits from other topics
    if (results.length < allowedTotal) {
      const otherTopics = ratings.filter((r) => r.topicId !== priorityTopic.topicId);
      for (const other of otherTopics) {
        if (results.length >= allowedTotal) break;
        const moreBatch = await fetchFromTopic(other.topicId, remainingMCQ, remainingTheory);
        consume(moreBatch, other.topicId, targetRating, strategy);
      }
    }

    // 3. Flex fill (strictly honoring questionType if OBJECTIVE_ONLY or THEORY_ONLY)
    if (results.length < allowedTotal) {
      for (const r of ratings) {
        if (results.length >= allowedTotal) break;
        const deficit = allowedTotal - results.length;
        const flexMcq = strictType === 'THEORY' ? 0 : deficit;
        const flexTheory = strictType === 'MULTIPLE_CHOICE' ? 0 : deficit;
        const flexBatch = await adaptiveService.selectBatchQuestions(
          r.topicId,
          targetRating,
          Array.from(seenIds),
          flexMcq,
          flexTheory,
          Array.from(seenTexts)
        );
        consume(flexBatch, r.topicId, targetRating, strategy);
      }
    }

    return results;
  }
}

