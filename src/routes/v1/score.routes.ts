import { Router } from 'express';
import { scoreController } from '../../controllers/score.controller';
import { protect } from '../../middlewares/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';

const router = Router();

router.use(protect);

router.get('/me', asyncHandler(scoreController.getMyScores));
router.get('/history', asyncHandler(scoreController.getScoreHistory));

export const scoreRoutes = router;

