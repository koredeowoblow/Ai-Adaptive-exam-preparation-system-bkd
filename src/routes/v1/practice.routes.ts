import { Router } from 'express';
import { practiceController } from '../../controllers/practice.controller';
import { validateRequest } from '../../middlewares/validateRequest';
import {
  startSessionSchema,
  submitBatchAnswersSchema,
  submitChunkAnswersSchema,
  logAntiCheatEventsSchema,
} from '../../validators/practice.validator';
import { protect } from '../../middlewares/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const practiceLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10000, // Temporarily increased for load testing (was 20)
  message: { success: false, message: 'Too many practice requests, please try again later.' },
  keyGenerator: (req) => {
    return (req as any).user?.id ?? ipKeyGenerator(req.ip || '127.0.0.1');
  },
});

const router = Router();

router.use(protect); // All practice routes require auth

router.post('/start', validateRequest(startSessionSchema), asyncHandler(practiceController.startSession));
router.get('/:id/summary', asyncHandler(practiceController.getSessionSummary));
router.get('/:id/decision-log', asyncHandler(practiceController.getSessionDecisionLog));
router.get('/:id', asyncHandler(practiceController.getSession));
router.post('/:id/anticheat-event', validateRequest(logAntiCheatEventsSchema), asyncHandler(practiceController.logAntiCheatEvents));
router.post('/:id/submit-chunk', validateRequest(submitChunkAnswersSchema), asyncHandler(practiceController.submitChunkAnswers));
router.post('/:id/submit-batch', validateRequest(submitBatchAnswersSchema), asyncHandler(practiceController.submitBatchAnswers));
router.post('/:id/retry', asyncHandler(practiceController.retrySession));
router.post('/:id/answers/:answerId/explain', practiceLimiter, asyncHandler(practiceController.requestExplanation));
router.get('/', asyncHandler(practiceController.listSessions));

export const practiceRoutes = router;
