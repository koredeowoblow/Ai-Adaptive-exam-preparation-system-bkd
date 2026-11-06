export interface ITutorConfig {
  dailyRateLimit: number;
  cacheTtlSeconds: number;
  timeoutMs: number;
  maxMistakesSummary: number;
  calculationConfidenceRegex: RegExp;
}

export const tutorConfig: ITutorConfig = {
  dailyRateLimit: 50,           // Maximum 50 AI tutor requests per student per day
  cacheTtlSeconds: 86400,       // 24 hours caching per questionId + level + mode
  timeoutMs: 15000,             // 15 seconds queue execution timeout
  maxMistakesSummary: 5,        // Include at most 5 recent wrong answers in compact prompt
  calculationConfidenceRegex: /[-+]?[0-9]*\.?[0-9]+([eE][-+]?[0-9]+)?/g,
};

