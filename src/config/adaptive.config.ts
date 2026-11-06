export type SelectionStrategyName = 'random' | 'baseline_elo' | 'advanced_adaptive' | 'oracle_p_target';

export interface IAdaptiveConfig {
  /**
   * The active question selection strategy for practice sessions
   */
  activeStrategy: SelectionStrategyName;

  /**
   * Target success probability for optimal adaptive questions.
   * At 0.70 (70%), the question is challenging yet pedagogically constructive.
   */
  targetSuccessRate: number;

  /**
   * Elo offset corresponding to 70% success probability:
   * 400 * log10(0.3 / 0.7) = -147.12 points
   */
  targetEloOffset: number;

  /**
   * Exploration strategy bucket distributions
   */
  buckets: {
    optimal: {
      probability: number; // 0.70
      offset: number;      // -147
    };
    above: {
      probability: number; // 0.20
      offset: number;      // 0 (tests 50% upper ability boundary)
    };
    explore: {
      probability: number; // 0.10
      variance: number;    // ±200
    };
  };

  /**
   * Chunked adaptive serving: number of questions served per chunk
   */
  chunkSize: number;

  /**
   * Window in hours beyond which previous session tail streak is ignored
   */
  previousSessionWindowHours: number;

  /**
   * Anti-fatigue / Topic rotation guard
   */
  rotationGuard: {
    maxConsecutivePerTopic: number; // Maximum 3 questions in a row from the same topic
  };

  /**
   * Miss-streak confidence rebuilding settings
   */
  missStreak: {
    triggerLength: number;                 // Trigger after 2 consecutive wrong answers
    confidenceBuilderEloOffset: number;   // -300 points (yields ~85% success probability)
    maxConfidenceBuildersPerSession: number; // Max 3 easing questions per session
  };

  /**
   * Soft time signals (guessing and struggling)
   * Client-reported timeTaken is treated as an informative soft signal.
   */
  timeSignals: {
    guess: {
      enabled: boolean;
      mcqOnly: boolean;
      fractionOfMedian: number;       // Answers under 25% of median time indicate potential guess
      fallbackMsPerChar: number;      // Length fallback: 40ms per character of question + options text
      minFloorSeconds: number;        // Minimum floor of 2.0s
      minNonGuessCount: number;       // Minimum non-guess answers required before using avgAnswerTime
      reducedEloKMultiplier: number;  // Scale Elo K-factor down to 20% on suspected guess
    };
    struggle: {
      enabled: boolean;
      multiplierOfExpected: number;   // Answers taking > 2.5x expected time indicate struggle
      fallbackExpectedSeconds: number; // Default 45s expected time per question
      minStruggleSeconds: number;     // Minimum 60s to trigger struggle flag
    };
  };

  /**
   * Leitner spaced repetition review deck integration
   */
  leitner: {
    enabled: boolean;
    quotaPerChunk: number;            // Up to 1 due review card interleaved per chunk
    maxPerSession: number;            // Up to 3 review cards per session
    bypassRecentSessions: boolean;    // Due cards bypass the 3-session exclusion window
  };

  /**
   * Exam countdown mode settings
   */
  countdown: {
    enabled: boolean;
    revisionThresholdDays: number;    // <= 14 days switches from learning mode to revision mode
    mockSuggestionDays: number;        // <= 3 days surfaces mock exam suggestion
    decayHalfLifeDays: number;         // 7-day half-life for mastery decay weighting in revision
    revisionDecayMultiplier: number;   // Coefficient for decay in revision priority (planned 1 + 2*decay)
    masteryEloCap: number;             // Elo threshold above which topic is fully mastered (weaknessFactor reaches 0)
  };

  /**
   * Window of recent sessions from which question IDs and prompts are excluded
   */
  recentSessionsToExclude: number;

  /**
   * Server-side per-student strategy assignment for A/B testing
   */
  abPilot?: {
    enabled: boolean;
    studentOverrides?: Record<string, SelectionStrategyName>;
    strategyWeights?: Array<{ strategy: SelectionStrategyName; weight: number }>;
  };

  /**
   * Fallback student and question Elo prior
   */
  defaultElo: number;
}

export const adaptiveConfig: IAdaptiveConfig = {
  activeStrategy: 'advanced_adaptive',
  targetSuccessRate: 0.70,
  targetEloOffset: -147,

  buckets: {
    optimal: {
      probability: 0.70,
      offset: -147,
    },
    above: {
      probability: 0.20,
      offset: 0,
    },
    explore: {
      probability: 0.10,
      variance: 200,
    },
  },

  chunkSize: 5,
  previousSessionWindowHours: 24,

  rotationGuard: {
    maxConsecutivePerTopic: 3,
  },

  missStreak: {
    triggerLength: 2,
    confidenceBuilderEloOffset: -300,
    maxConfidenceBuildersPerSession: 3,
  },

  timeSignals: {
    guess: {
      enabled: true,
      mcqOnly: true,
      fractionOfMedian: 0.25,
      fallbackMsPerChar: 40,
      minFloorSeconds: 2.0,
      minNonGuessCount: 5,
      reducedEloKMultiplier: 0.2,
    },
    struggle: {
      enabled: true,
      multiplierOfExpected: 2.5,
      fallbackExpectedSeconds: 45,
      minStruggleSeconds: 60,
    },
  },

  leitner: {
    enabled: true,
    quotaPerChunk: 1,
    maxPerSession: 3,
    bypassRecentSessions: true,
  },

  countdown: {
    enabled: true,
    revisionThresholdDays: 14,
    mockSuggestionDays: 3,
    decayHalfLifeDays: 7,
    revisionDecayMultiplier: 2.0,
    masteryEloCap: 2000,
  },

  abPilot: {
    enabled: false,
    studentOverrides: {},
    strategyWeights: [
      { strategy: 'advanced_adaptive', weight: 50 },
      { strategy: 'baseline_elo', weight: 50 },
    ],
  },

  recentSessionsToExclude: 3,
  defaultElo: 1000,
};
