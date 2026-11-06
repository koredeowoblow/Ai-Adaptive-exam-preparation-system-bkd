import { Request, Response } from 'express';
import { tutorService, TutorExplanationMode } from '../services/tutor.service';
import { sendResponse } from '../utils/sendResponse';

export class TutorController {
  /**
   * POST /api/v1/tutor/explain
   * Level-adapted explanation grounded in stored correct answer with 3 pedagogical modes
   */
  getExplanation = async (req: Request, res: Response) => {
    const studentId = (req.user?.id || req.user?._id)?.toString();
    const { questionId, mode, studentAnswer } = req.body;

    if (!questionId) {
      return sendResponse(res, 400, 'questionId is required');
    }

    const validModes: TutorExplanationMode[] = ['standard', 'simpler', 'steps', 'similar_question'];
    const resolvedMode: TutorExplanationMode = validModes.includes(mode) ? mode : 'standard';

    const result = await tutorService.getExplanation(studentId, questionId, resolvedMode, {
      studentAnswer,
    });

    return sendResponse(res, 200, 'Tutor explanation retrieved successfully', result);
  };

  /**
   * GET /api/v1/tutor/mistake-patterns
   * Diagnostic tip across student's recent wrong answers
   */
  getMistakePatterns = async (req: Request, res: Response) => {
    const studentId = (req.user?.id || req.user?._id)?.toString();
    const diagnostic = await tutorService.getMistakePatternTip(studentId);
    return sendResponse(res, 200, 'Mistake pattern diagnostic retrieved', diagnostic);
  };
}

export const tutorController = new TutorController();

