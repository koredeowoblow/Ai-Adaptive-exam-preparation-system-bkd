import {
  IQuestionSelectionStrategy,
  QuestionSelectionContext,
  SelectedQuestionResult,
  IAdaptiveDecisionLogEntry,
} from '../../types/adaptive.types';
import { Question } from '../../models/question.model';
import mongoose from 'mongoose';

export class RandomSelectionStrategy implements IQuestionSelectionStrategy {
  readonly name = 'random' as const;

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

    const topicObjectIds = ratings.map((r) => new mongoose.Types.ObjectId(r.topicId));
    const excludedObjectIds = recentExcludedIds.map((id) => new mongoose.Types.ObjectId(id));

    const normalizedExcludedTexts = new Set(
      recentExcludedTexts.map((t) => (t || '').trim().toLowerCase()).filter(Boolean)
    );

    const [mcqs, theories] = await Promise.all([
      objectiveCount > 0
        ? Question.find({
            topicId: { $in: topicObjectIds },
            _id: { $nin: excludedObjectIds },
            type: 'MULTIPLE_CHOICE',
          }).lean()
        : [],
      theoryCount > 0
        ? Question.find({
            topicId: { $in: topicObjectIds },
            _id: { $nin: excludedObjectIds },
            type: 'THEORY',
          }).lean()
        : [],
    ]);

    const randFn = ctx.random || Math.random;

    const shuffle = (arr: any[]) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(randFn() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const shuffledMCQs = shuffle(mcqs);
    const shuffledTheories = shuffle(theories);

    const results: SelectedQuestionResult[] = [];
    const seenIds = new Set<string>();
    const seenTexts = new Set<string>(normalizedExcludedTexts);

    const consume = (pool: any[], needed: number) => {
      for (const q of pool) {
        if (needed <= 0 || results.length >= allowedTotal) break;
        const idStr = q._id.toString();
        const norm = (q.questionText || '').trim().toLowerCase();

        if (!seenIds.has(idStr) && !seenTexts.has(norm)) {
          seenIds.add(idStr);
          if (norm) seenTexts.add(norm);
          needed--;

          const decisionLog: IAdaptiveDecisionLogEntry = {
            sessionId: ctx.sessionId,
            studentId,
            courseId,
            questionId: idStr,
            topicId: (q.topicId?._id || q.topicId).toString(),
            strategy: 'random',
            bucket: 'random',
            studentElo: 1000,
            targetElo: q.eloRating || 1000,
            questionElo: q.eloRating || 1000,
            mode,
            flags: ['RANDOM_SELECTION_BASELINE'],
            reason: 'Selected randomly for comparative control experiment',
            timestamp: new Date(),
          };

          results.push({ question: q, decisionLog });
        }
      }
    };

    consume(shuffledMCQs, objectiveCount);
    consume(shuffledTheories, theoryCount);

    // If quotas underfilled due to recent exclusions, fallback to questions strictly matching questionType
    if (results.length < allowedTotal) {
      const strictTypeFilter: { type?: 'MULTIPLE_CHOICE' | 'THEORY' } =
        ctx.questionType === 'OBJECTIVE_ONLY'
          ? { type: 'MULTIPLE_CHOICE' }
          : ctx.questionType === 'THEORY_ONLY'
            ? { type: 'THEORY' }
            : {};
      const fallbackQuestions = await Question.find({
        topicId: { $in: topicObjectIds },
        _id: { $nin: Array.from(seenIds).map((id) => new mongoose.Types.ObjectId(id)) },
        ...strictTypeFilter,
      }).lean();

      consume(shuffle(fallbackQuestions), allowedTotal - results.length);
    }

    return results;
  }
}

