import { IQuestionSelectionStrategy, QuestionSelectionContext, SelectedQuestionResult } from '../types/adaptive.types';
import { SelectionStrategyName } from '../config/adaptive.config';
import { Question } from '../models/question.model';
import { calculateResponseProbability } from './math';
import { SimulationItemMeta } from './types';

export class OraclePTargetStrategy implements IQuestionSelectionStrategy {
  readonly name: SelectionStrategyName = 'oracle_p_target';
  private studentAbilities = new Map<string, Map<string, number>>(); // studentId -> (topicId -> theta)
  private itemMetadata = new Map<string, SimulationItemMeta>(); // questionId -> meta
  private guessingFloor: number = 0.0;

  setStudentAbilities(studentId: string, abilities: Map<string, number>) {
    this.studentAbilities.set(studentId, abilities);
  }

  setItemMetadata(meta: Map<string, SimulationItemMeta>, guessingFloor: number = 0.0) {
    this.itemMetadata = meta;
    this.guessingFloor = guessingFloor;
  }

  async selectQuestions(context: QuestionSelectionContext): Promise<SelectedQuestionResult[]> {
    const studentAbilities = this.studentAbilities.get(context.studentId) || new Map<string, number>();
    const count = context.allowedTotal || 5;

    // Fetch candidate questions for the course
    const excludedIds = context.recentExcludedIds || [];
    const query: any = {};
    if (excludedIds.length > 0) {
      query._id = { $nin: excludedIds };
    }

    const candidates = await Question.find(query).lean();
    if (candidates.length === 0) {
      return [];
    }

    // Rank candidates by proximity of true P to 0.70 target
    const scoredCandidates = candidates.map((q: any) => {
      const qId = q._id.toString();
      const topicId = (q.topicId?._id || q.topicId).toString();
      const trueTheta = studentAbilities.get(topicId) ?? 1000;

      const meta = this.itemMetadata.get(qId);
      const diff = meta ? meta.difficulty : (q.eloRating || 1000);
      const disc = meta ? meta.discrimination : 1.0;
      const c = meta ? meta.guessingFloor : this.guessingFloor;

      const pTrue = calculateResponseProbability(trueTheta, diff, disc, c);
      const distance = Math.abs(pTrue - 0.70);

      return {
        question: q,
        pTrue,
        distance,
      };
    });

    scoredCandidates.sort((a, b) => a.distance - b.distance);
    const selected = scoredCandidates.slice(0, count);

    return selected.map((item) => {
      const q = item.question;
      const qId = q._id.toString();
      const topicId = (q.topicId?._id || q.topicId).toString();
      const trueTheta = studentAbilities.get(topicId) ?? 1000;

      return {
        question: q,
        decisionLog: {
          sessionId: context.sessionId,
          studentId: context.studentId,
          courseId: context.courseId,
          questionId: qId,
          topicId,
          strategy: 'oracle_p_target' as const,
          bucket: 'optimal' as const,
          studentElo: Math.round(trueTheta),
          targetElo: 1000,
          questionElo: q.eloRating || 1000,
          mode: context.mode,
          flags: ['ORACLE_TARGET_70'],
          reason: `Oracle matched item closest to P=0.70 (P=${item.pTrue.toFixed(3)}, distance=${item.distance.toFixed(3)})`,
          timestamp: new Date(),
        },
      };
    });
  }
}

export const oraclePTargetStrategy = new OraclePTargetStrategy();
