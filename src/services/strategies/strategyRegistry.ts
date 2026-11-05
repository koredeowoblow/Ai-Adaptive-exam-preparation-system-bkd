import { SelectionStrategyName, adaptiveConfig } from '../../config/adaptive.config';
import { IQuestionSelectionStrategy } from '../../types/adaptive.types';
import { AdaptiveSelectionStrategy } from './adaptiveSelection.strategy';
import { BaselineEloSelectionStrategy } from './baselineEloSelection.strategy';
import { RandomSelectionStrategy } from './randomSelection.strategy';

const strategyMap: Record<SelectionStrategyName, IQuestionSelectionStrategy> = {
  advanced_adaptive: new AdaptiveSelectionStrategy(),
  baseline_elo: new BaselineEloSelectionStrategy(),
  random: new RandomSelectionStrategy(),
};

/**
 * Strategy Registry:
 * Resolves the requested or configured question selection strategy.
 */
export function getStrategy(name?: SelectionStrategyName): IQuestionSelectionStrategy {
  const chosenName = name || adaptiveConfig.activeStrategy;
  return strategyMap[chosenName] || strategyMap.advanced_adaptive;
}

