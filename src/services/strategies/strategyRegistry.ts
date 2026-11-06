import { SelectionStrategyName, adaptiveConfig } from '../../config/adaptive.config';
import { IQuestionSelectionStrategy } from '../../types/adaptive.types';
import { AdaptiveSelectionStrategy } from './adaptiveSelection.strategy';
import { BaselineEloSelectionStrategy } from './baselineEloSelection.strategy';
import { RandomSelectionStrategy } from './randomSelection.strategy';

const strategyMap: Record<SelectionStrategyName, IQuestionSelectionStrategy> = {
  advanced_adaptive: new AdaptiveSelectionStrategy(),
  baseline_elo: new BaselineEloSelectionStrategy(),
  random: new RandomSelectionStrategy(),
  oracle_p_target: new AdaptiveSelectionStrategy(), // Fallback default until registered with oracle context
};

/**
 * Allows registering or overriding strategies (e.g. for simulations or plugins).
 */
export function registerStrategy(name: SelectionStrategyName | string, strategy: IQuestionSelectionStrategy) {
  (strategyMap as any)[name] = strategy;
}

/**
 * Strategy Registry:
 * Resolves the requested or configured question selection strategy.
 */
export function getStrategy(name?: SelectionStrategyName): IQuestionSelectionStrategy {
  const chosenName = name || adaptiveConfig.activeStrategy;
  return strategyMap[chosenName] || strategyMap.advanced_adaptive;
}

