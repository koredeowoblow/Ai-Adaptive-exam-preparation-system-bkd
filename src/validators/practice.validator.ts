import { z } from 'zod';

export const startSessionSchema = z.object({
  body: z
    .object({
      courseId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid course ID format'),
      totalQuestions: z.number().int().min(1).max(100).optional(),
      questionCount: z.number().int().min(1).max(100).optional(),
      questionType: z.enum(['MIXED', 'OBJECTIVE_ONLY', 'THEORY_ONLY']).optional(),
      mode: z.enum(['quick', 'mock', 'diagnostic']).optional(),
      // Seed is stripped and rejected in production; only allowed in test/simulation environments
      seed:
        process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'simulation'
          ? z.string().optional()
          : z.never({ message: 'Client is not permitted to specify session seed' }).optional(),
    })
    .strip(),
});

const subPartAnswerSubmissionSchema = z.object({
  partId: z.string().min(1),
  label: z.string().optional(),
  writtenAnswer: z.string(),
});

export const submitChunkAnswersSchema = z.object({
  body: z.object({
    answers: z
      .array(
        z.object({
          questionId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid question ID format'),
          selectedAnswer: z.string().optional(),
          writtenAnswer: z.string().optional(),
          subPartAnswers: z.array(subPartAnswerSubmissionSchema).optional(),
          timeTaken: z
            .number({ message: 'timeTaken must be a number' })
            .int('timeTaken must be an integer')
            .min(0, 'timeTaken cannot be negative')
            .max(7200, 'timeTaken cannot exceed 7200 seconds')
            .optional(),
        })
      )
      .min(1, 'Answers array cannot be empty'),
  }),
});

export const submitBatchAnswersSchema = z.object({
  body: z.object({
    answers: z.array(
      z.object({
        questionId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid question ID format'),
        selectedAnswer: z.string().optional(),
        writtenAnswer: z.string().optional(),
        subPartAnswers: z.array(subPartAnswerSubmissionSchema).optional(),
        timeTaken: z.number().int().min(0).max(7200).optional(),
      })
    ),
  }),
});

export const logAntiCheatEventsSchema = z.object({
  body: z.object({
    events: z.array(
      z.object({
        type: z.string(),
        questionId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid question ID format').optional(),
        timestamp: z.string().or(z.date()),
        metadata: z.any().optional(),
      })
    ),
  }),
});
