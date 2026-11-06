import mongoose from 'mongoose';
import { studentRepository, StudentQueryOptions } from '../repositories/student.repository';
import { UpdateStudentDTO, CompleteOnboardingDTO, PromoteStudentDTO, SetTargetScoreDTO } from '../types/student.types';
import { AppError } from '../utils/AppError';
import { Course } from '../models/course.model';
import { Student } from '../models/student.model';
import { StudyPlan } from '../models/studyPlan.model';
import { ScoreSnapshot } from '../models/scoreSnapshot.model';
import { PracticeSession } from '../models/practice.model';
import { MasteryRecord } from '../models/mastery.model';
import { streakService } from './streak.service';
import { validateExamDate, deriveNextExamDate } from '../utils/dateValidation';

export function formatStudentResponse(student: any) {
  if (!student) return null;
  const doc = student.toObject ? student.toObject() : { ...student };
  const rawMap = doc.courseExamDates || (student.get ? student.get('courseExamDates') : null) || {};
  const plainMap: Record<string, string> =
    rawMap instanceof Map ? Object.fromEntries(rawMap.entries()) : { ...rawMap };

  const derivedNextExam = deriveNextExamDate(
    plainMap,
    doc.nextExamDate,
    doc.enrolledCourseIds
  );

  return {
    ...doc,
    courseExamDates: plainMap,
    nextExamDate: derivedNextExam,
  };
}

export class StudentService {
  async getStudentProfile(id: string) {
    const student = await studentRepository.findByIdWithCourses(id);
    if (!student) {
      throw new AppError('Student not found', 404);
    }
    return formatStudentResponse(student);
  }

  async promoteStudent(studentId: string, data: PromoteStudentDTO) {
    const student = await studentRepository.findById(studentId);
    if (!student) {
      throw new AppError('Student not found', 404);
    }

    if (!student.departmentId) {
      throw new AppError('Student must be assigned to a department before promotion', 400);
    }

    const currentLevel = student.level || '100L';
    const currentNum = parseInt(currentLevel.replace(/\D/g, ''), 10) || 100;
    const targetNum = parseInt(data.targetLevel.replace(/\D/g, ''), 10) || 100;

    // 1. Repeat check: student is already at target level
    if (data.targetLevel === currentLevel) {
      throw new AppError(`Student is already at level ${currentLevel}. Repeat promotion is not permitted.`, 400);
    }

    // 2. Backwards promotion check
    if (targetNum < currentNum) {
      throw new AppError('Cannot promote backwards to a previous level', 400);
    }

    // 3. Skip-level check (only current + 1 is permitted)
    const expectedTargetNum = currentNum + 100;
    const expectedTargetLevel = `${expectedTargetNum}L`;
    if (data.targetLevel !== expectedTargetLevel) {
      throw new AppError(
        `Skip-level promotion is not allowed. Next sequential level must be ${expectedTargetLevel}`,
        400
      );
    }

    // 4. Derive highest level from data (department courses), NOT a constant
    const deptCourses = await Course.find({ departmentId: student.departmentId }).select('level _id code title');
    const availableNumericLevels = Array.from(
      new Set(
        deptCourses.map((c) =>
          typeof c.level === 'number' ? c.level : parseInt(String(c.level).replace(/\D/g, ''), 10)
        )
      )
    ).sort((a, b) => a - b);

    if (availableNumericLevels.length === 0) {
      throw new AppError('No courses available for the student department', 400);
    }

    const maxLevel = availableNumericLevels[availableNumericLevels.length - 1];
    if (!availableNumericLevels.includes(targetNum)) {
      throw new AppError(
        `Department does not offer courses for level ${data.targetLevel}. Highest available level is ${maxLevel}L.`,
        400
      );
    }

    // 5. Date validation if provided
    let cleanExamDate: string | null | undefined = undefined;
    if (data.nextExamDate !== undefined) {
      const dateCheck = validateExamDate(data.nextExamDate);
      if (!dateCheck.isValid) {
        throw new AppError(dateCheck.error || 'Invalid exam date', 400);
      }
      cleanExamDate = dateCheck.cleanDate;
    }

    // 6. Filter course IDs: must belong to student department and target level
    let validCourseIds: string[] = [];
    if (data.courseIds && data.courseIds.length > 0) {
      validCourseIds = deptCourses
        .filter((c) => {
          const cNum = typeof c.level === 'number' ? c.level : parseInt(String(c.level).replace(/\D/g, ''), 10);
          return cNum === targetNum && data.courseIds?.includes(c._id.toString());
        })
        .map((c) => c._id.toString());
    }

    // 7. Atomic conditional update (guarantees race condition safety and idempotency)
    const updated = await studentRepository.atomicPromote(
      studentId,
      currentLevel,
      data.targetLevel,
      validCourseIds,
      cleanExamDate
    );

    // 8. Archive any active study plan upon level promotion
    await StudyPlan.updateMany(
      { studentId, status: 'active' },
      { $set: { status: 'archived', archivedReason: 'LEVEL_PROMOTION' } }
    );

    return formatStudentResponse(updated);
  }

  async updateCourseExamDates(studentId: string, dates: Record<string, string>) {
    if (!mongoose.isValidObjectId(studentId)) {
      throw new AppError('Invalid student ID format', 400);
    }

    const student = await Student.findById(studentId);
    if (!student) {
      throw new AppError('Student not found', 404);
    }

    const enrolledCourseIds = (student.enrolledCourseIds || []).map((id: any) => id.toString());
    const enrolledSet = new Set(enrolledCourseIds);

    const validatedDates: Record<string, string> = {};

    for (const [courseId, dateStr] of Object.entries(dates)) {
      // 1. Key safety: validate format as valid ObjectId
      if (!mongoose.isValidObjectId(courseId)) {
        throw new AppError(`Invalid course ID format: ${courseId}`, 400);
      }

      // 2. Key safety: ensure course is in student's enrolled courses
      if (!enrolledSet.has(courseId)) {
        throw new AppError(`Course ${courseId} is not in enrolled courses`, 400);
      }

      // 3. Date validation
      const check = validateExamDate(dateStr);
      if (!check.isValid || !check.cleanDate) {
        throw new AppError(check.error || `Invalid exam date for course ${courseId}`, 400);
      }

      validatedDates[courseId] = check.cleanDate;
    }

    // Atomic bulk overwrite
    const updated = await Student.findByIdAndUpdate(
      studentId,
      {
        $set: {
          courseExamDates: validatedDates,
        },
      },
      { returnDocument: 'after' }
    )
      .populate('departmentId', 'name')
      .populate('enrolledCourseIds', 'title code level')
      .select('-passwordHash');

    return formatStudentResponse(updated);
  }

  async updateStudent(id: string, data: UpdateStudentDTO | any) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError('Invalid student ID format', 400);
    }
    // Whitelist allowed fields to prevent privilege escalation or data corruption
    const allowedUpdates: any = {};
    if (data.name !== undefined) allowedUpdates.name = data.name;
    if (data.level !== undefined) allowedUpdates.level = data.level;
    if (data.departmentId !== undefined) allowedUpdates.departmentId = data.departmentId;
    if (data.isOnboarded !== undefined) allowedUpdates.isOnboarded = data.isOnboarded;
    if (data.nextExamDate !== undefined) allowedUpdates.nextExamDate = data.nextExamDate;
    if (data.enrolledCourseIds !== undefined) allowedUpdates.enrolledCourseIds = data.enrolledCourseIds;

    const student = await studentRepository.updateById(id, allowedUpdates);
    if (!student) {
      throw new AppError('Student not found', 404);
    }
    return formatStudentResponse(student);
  }

  async completeOnboarding(id: string, data: CompleteOnboardingDTO) {
    const student = await studentRepository.completeOnboarding(id, data);
    if (!student) {
      throw new AppError('Student not found', 404);
    }
    return formatStudentResponse(student);
  }

  async setDepartment(id: string, departmentId: string) {
    const student = await studentRepository.updateById(id, { departmentId });
    if (!student) {
      throw new AppError('Student not found', 404);
    }
    return formatStudentResponse(student);
  }

  async enrollCourses(id: string, courseIds: string[]) {
    const student = await studentRepository.addCourses(id, courseIds);
    if (!student) {
      throw new AppError('Student not found', 404);
    }
    return formatStudentResponse(student);
  }

  async removeCourseEnrollment(id: string, courseId: string) {
    const student = await studentRepository.removeCourse(id, courseId);
    if (!student) {
      throw new AppError('Student not found', 404);
    }
    return formatStudentResponse(student);
  }

  async getEnrolledCourses(id: string) {
    const student = await studentRepository.findByIdWithCourses(id);
    if (!student) {
      throw new AppError('Student not found', 404);
    }
    return student.enrolledCourseIds;
  }

  async getAllStudents(options: StudentQueryOptions) {
    return studentRepository.findAll(options);
  }

  async updateTargetScore(id: string, data: SetTargetScoreDTO) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError('Invalid student ID format', 400);
    }
    if (typeof data.targetScore !== 'number' || data.targetScore < 0 || data.targetScore > 100) {
      throw new AppError('targetScore must be a number between 0 and 100', 400);
    }
    const updates: any = { targetScore: data.targetScore };
    if (data.targetGrade) {
      if (!['A', 'B', 'C', 'D'].includes(data.targetGrade)) {
        throw new AppError('targetGrade must be one of A, B, C, D', 400);
      }
      updates.targetGrade = data.targetGrade;
    }
    if (data.targetCourseId) {
      if (!mongoose.isValidObjectId(data.targetCourseId)) {
        throw new AppError('Invalid targetCourseId format', 400);
      }
      updates.targetCourseId = new mongoose.Types.ObjectId(data.targetCourseId);
    }
    if (data.targetExamDate !== undefined) {
      updates.targetExamDate = data.targetExamDate;
    }

    const updated = await Student.findByIdAndUpdate(id, { $set: updates }, { returnDocument: 'after' }).select('-passwordHash');
    if (!updated) {
      throw new AppError('Student not found', 404);
    }
    return {
      targetScore: updated.targetScore,
      targetGrade: updated.targetGrade,
      targetCourseId: updated.targetCourseId,
      targetExamDate: updated.targetExamDate,
    };
  }

  async getTargetProgress(id: string, courseId?: string) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError('Invalid student ID format', 400);
    }
    const student = await Student.findById(id).select('targetScore targetGrade targetCourseId targetExamDate nextExamDate').lean();
    if (!student) {
      throw new AppError('Student not found', 404);
    }

    const targetScore = student.targetScore || 70;
    const targetGrade = student.targetGrade || 'A';
    const targetExamDate = student.targetExamDate || student.nextExamDate || null;

    // Filter score snapshots
    const snapshotFilter: any = { studentId: new mongoose.Types.ObjectId(id) };
    if (courseId && mongoose.isValidObjectId(courseId)) {
      snapshotFilter.courseId = new mongoose.Types.ObjectId(courseId);
    }

    const latestSnapshot = await ScoreSnapshot.findOne(snapshotFilter).sort({ createdAt: -1 }).lean();
    const historySnapshots = await ScoreSnapshot.find(snapshotFilter)
      .sort({ createdAt: -1 })
      .limit(10)
      .select('predictedScore gradeBand confidenceRange createdAt sessionId')
      .lean();

    const currentScore = latestSnapshot?.predictedScore ?? 0;
    const gradeBand = latestSnapshot?.gradeBand ?? { letter: 'N/A', gradePoint: 0, remark: 'No assessments completed' };
    const confidenceRange = latestSnapshot?.confidenceRange ?? { min: 0, max: 0, margin: 0 };
    const marksRemaining = Math.max(0, targetScore - currentScore);
    const targetReached = currentScore >= targetScore;

    let recommendation = '';
    if (targetReached) {
      recommendation = `Target score of ${targetScore} reached! Maintain mastery with regular practice.`;
    } else if (marksRemaining <= 10) {
      recommendation = `Just ${marksRemaining} marks to reach your ${targetGrade} goal. Focus on weak topics to bridge the gap.`;
    } else {
      recommendation = `${marksRemaining} marks to target. Follow your daily study plan and review flashcards regularly.`;
    }

    return {
      targetScore,
      targetGrade,
      targetExamDate,
      currentScore,
      gradeBand,
      confidenceRange,
      marksRemaining,
      targetReached,
      recommendation,
      history: historySnapshots.reverse().map((h) => ({
        sessionId: h.sessionId,
        score: h.predictedScore,
        gradeLetter: h.gradeBand?.letter,
        date: h.createdAt,
      })),
    };
  }

  async getStreakAndMilestones(id: string) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError('Invalid student ID format', 400);
    }
    const student = await Student.findById(id).lean();
    if (!student) {
      throw new AppError('Student not found', 404);
    }

    const streak = await streakService.getCurrentStreak(id);
    const completedSessions = await PracticeSession.countDocuments({
      studentId: new mongoose.Types.ObjectId(id),
      status: 'completed',
    });

    const sessions = await PracticeSession.find({ studentId: new mongoose.Types.ObjectId(id) })
      .select('questionsAnswered questionsServed')
      .lean();

    let totalAnswered = 0;
    sessions.forEach((s) => {
      totalAnswered += s.questionsAnswered || (s.questionsServed || []).filter((q: any) => q.selectedAnswer || q.writtenAnswer).length;
    });

    const masteredTopicsCount = await MasteryRecord.countDocuments({
      studentId: new mongoose.Types.ObjectId(id),
      eloRating: { $gte: 1100 },
    });

    const currentStreakValue = streak?.currentStreak || 0;
    const longestStreakValue = streak?.longestStreak || 0;

    const milestones = [
      {
        id: 'first_session',
        title: 'First Step',
        description: 'Complete your first practice session',
        target: 1,
        current: Math.min(1, completedSessions),
        unlocked: completedSessions >= 1,
      },
      {
        id: 'five_sessions',
        title: 'Steady Striver',
        description: 'Complete 5 practice sessions',
        target: 5,
        current: Math.min(5, completedSessions),
        unlocked: completedSessions >= 5,
      },
      {
        id: 'century_club',
        title: 'Century Club',
        description: 'Answer 100 questions across all sessions',
        target: 100,
        current: Math.min(100, totalAnswered),
        unlocked: totalAnswered >= 100,
      },
      {
        id: 'topic_master',
        title: 'Topic Master',
        description: 'Achieve mastery (Elo >= 1100) on at least 1 topic',
        target: 1,
        current: Math.min(1, masteredTopicsCount),
        unlocked: masteredTopicsCount >= 1,
      },
      {
        id: 'seven_day_streak',
        title: '7-Day Champion',
        description: 'Maintain a 7-day continuous study streak',
        target: 7,
        current: Math.min(7, Math.max(currentStreakValue, longestStreakValue)),
        unlocked: Math.max(currentStreakValue, longestStreakValue) >= 7,
      },
    ];

    const unlockedCount = milestones.filter((m) => m.unlocked).length;

    return {
      streak: {
        current: currentStreakValue,
        longest: longestStreakValue,
        lastActivityDate: streak?.lastActivityDate || null,
      },
      stats: {
        completedSessions,
        totalQuestionsAnswered: totalAnswered,
        masteredTopicsCount,
      },
      milestones,
      unlockedCount,
      totalMilestones: milestones.length,
    };
  }

  async deleteStudent(id: string) {
    const student = await studentRepository.deleteById(id);
    if (!student) {
      throw new AppError('Student not found', 404);
    }
    return student;
  }
}

export const studentService = new StudentService();
