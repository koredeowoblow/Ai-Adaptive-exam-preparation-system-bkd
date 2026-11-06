import { Router } from 'express';
import { tutorController } from '../../controllers/tutor.controller';
import { protect } from '../../middlewares/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';

const router = Router();

// Student-protected tutor routes
router.post('/explain', protect, asyncHandler(tutorController.getExplanation));
router.get('/mistake-patterns', protect, asyncHandler(tutorController.getMistakePatterns));

export const tutorRoutes = router;

