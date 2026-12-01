import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import dotenv from 'dotenv';
dotenv.config();

import mongoose from "mongoose";
import { logger } from "../utils/logger";
import { connectDatabase } from "../config/db";
import { departmentController } from "../controllers/department.controller";
import { courseController } from "../controllers/course.controller";
import { topicController } from "../controllers/topic.controller";
import { questionController } from "../controllers/question.controller";
import { authController } from "../controllers/auth.controller";
import { practiceController } from "../controllers/practice.controller";
import { integrityController } from "../controllers/integrity.controller";
import { Achievement } from "../models/achievement.model";
import { Role } from "../models/role.model";
import { Student } from "../models/student.model";
import { Topic } from "../models/topic.model";
import { Question } from "../models/question.model";
import { Request, Response } from "express";
import { cacheService } from "../utils/cache";
import { redisClient } from "../config/redis";
import { completeLasustechCatalog } from "./lasustech-full-catalog";
import { getCourseTopics } from "./curriculum-topics";
import { generateCourseQuestions } from "./course-question-generator";
import { SeedDiagrams } from "./seed-diagrams";

// Mock Express Request and Response
const mockReq = (user: any, body: any = {}, params: any = {}): any => ({
  user,
  body,
  params,
  query: {},
  headers: {},
});

class MockRes {
  statusCode: number = 200;
  responseData: any = null;

  status(code: number) {
    this.statusCode = code;
    return this;
  }

  json(data: any) {
    this.responseData = data;
    return this;
  }

  cookie(name: string, val: string, options?: any) {
    return this;
  }
}

export function isLocalOrDevDatabaseUri(uri: string): boolean {
  if (!uri) return false;
  const lower = uri.toLowerCase();
  if (lower.includes('localhost') || lower.includes('127.0.0.1') || lower.includes('host.docker.internal') || lower.includes('::1')) {
    return true;
  }
  if (/(dev|test|local|staging|sandbox|demo|e2e)/i.test(lower)) {
    return true;
  }
  if (process.env.SEED_ALLOW_REMOTE === 'true') {
    return true;
  }
  return false;
}

export async function seed() {
  if (process.env.NODE_ENV === 'production') {
    logger.error("Refusing to run seed script in production environment.");
    throw new Error("Refusing to run seed script in production environment.");
  }

  const adminPassword = process.env.DEMO_ADMIN_PASSWORD;
  const studentPassword = process.env.DEMO_STUDENT_PASSWORD;

  if (!adminPassword || !studentPassword) {
    logger.error("Refusing to seed: DEMO_ADMIN_PASSWORD and DEMO_STUDENT_PASSWORD environment variables must be configured.");
    throw new Error("DEMO_ADMIN_PASSWORD and DEMO_STUDENT_PASSWORD environment variables must be configured.");
  }

  if (process.env.SEED_CONFIRM !== 'true') {
    logger.error("Refusing to seed: SEED_CONFIRM=true environment variable is required to confirm database wipe.");
    throw new Error("SEED_CONFIRM=true environment variable is required to confirm database wipe.");
  }

  const rawUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/e2e_chat';
  if (!isLocalOrDevDatabaseUri(rawUri)) {
    logger.error(`Refusing to seed: Database URI does not look like a local or dev database: ${rawUri.replace(/:([^@]+)@/, ':****@')}`);
    throw new Error("Refusing to seed: Database URI does not look like a local or dev database.");
  }

  try {
    logger.info("Connecting to MongoDB...");
    await connectDatabase();
    logger.info("Connected to MongoDB");

    const dbName = mongoose.connection.db?.databaseName || 'unknown';
    logger.info(`About to drop database "${dbName}" for a fresh seed.`);

    // Clear existing collections
    logger.info(`Clearing old data from database "${dbName}"...`);
    await mongoose.connection.db?.dropDatabase();
    logger.info(`Database "${dbName}" dropped for a fresh seed.`);

    try {
      if (redisClient.status !== 'ready') {
        await redisClient.connect().catch(() => { });
      }
      await redisClient.flushdb();
      logger.info("Flushed Redis cache for a fresh seed.");
    } catch {
      await cacheService.deleteByPattern('*').catch(() => { });
    }

    // 1. Base Achievements
    logger.info("--- SEEDING BASE ACHIEVEMENTS ---");
    await Achievement.create([
      {
        name: "First Steps",
        description: "Complete your first practice session.",
        icon: "star",
        requirement: "Complete 1 session",
      },
      {
        name: "On Fire",
        description: "Achieve a 3-day streak.",
        icon: "flame",
        requirement: "3 day streak",
      },
      {
        name: "Subject Master",
        description: "Reach 80% mastery in a topic.",
        icon: "crown",
        requirement: "80% mastery",
      },
    ]);
    logger.info("Seeded base achievements.");

    // 2. Base Admin & Lecturer Roles
    logger.info("--- SEEDING ADMIN & LECTURER ROLES ---");
    const adminRole = await Role.create({
      name: "Administrator",
      slug: "admin",
      description: "System administrator with full access",
      isSystem: true,
      permissionIds: [],
    });

    const lecturerRole = await Role.create({
      name: "Lecturer",
      slug: "lecturer",
      description: "Academic staff member with question upload and authoring permissions",
      isSystem: true,
      permissionIds: [],
    });

    // 3. Admin User
    logger.info("--- SEEDING ADMIN USER ---");
    const adminAuthRes = new MockRes();
    await authController.register(
      mockReq(null, {
        email: "admin@eduadapt.com",
        password: adminPassword,
        name: "System Administrator",
      }) as Request,
      adminAuthRes as unknown as Response,
    );
    const admin = adminAuthRes.responseData?.data?.user;
    if (!admin) throw new Error("Failed to create admin user");

    // Assign Admin Role manually
    await Student.findByIdAndUpdate(admin.id, {
      $push: { roleIds: adminRole._id },
    });
    logger.info(`Registered Admin User: ${admin.email}`);

    const adminActor = { id: admin.id };

    // 4. Normal Student User
    logger.info("--- SEEDING STUDENT USER ---");
    const studentAuthRes = new MockRes();
    await authController.register(
      mockReq(null, {
        email: "student@eduadapt.com",
        password: studentPassword,
        name: "Demo Student",
      }) as Request,
      studentAuthRes as unknown as Response,
    );
    const student = studentAuthRes.responseData?.data?.user;
    if (!student) throw new Error("Failed to create student user");
    logger.info(`Registered Student User: ${student.email}`);

    const studentActor = { id: student.id };

    // 4b. Demo Lecturer User
    logger.info("--- SEEDING LECTURER USER ---");
    const lecturerPassword = process.env.DEMO_LECTURER_PASSWORD || "LecturerPassword123!";
    const lecturerAuthRes = new MockRes();
    await authController.register(
      mockReq(null, {
        email: "lecturer@eduadapt.com",
        password: lecturerPassword,
        name: "Dr. Adebayo Ogunlesi (Senior Lecturer)",
      }) as Request,
      lecturerAuthRes as unknown as Response,
    );
    const lecturer = lecturerAuthRes.responseData?.data?.user;
    if (!lecturer) throw new Error("Failed to create lecturer user");

    await Student.findByIdAndUpdate(lecturer.id, {
      $push: { roleIds: lecturerRole._id },
    });
    logger.info(`Registered Lecturer User: ${lecturer.email}`);

    // 5. Authentic LASUSTECH Departments, Courses by Level, Topics, and Questions
    logger.info("--- SEEDING AUTHENTIC LASUSTECH DEPARTMENTS & LEVEL COURSES ---");

    const seedData = completeLasustechCatalog;
    const createdDepartments: any = {};
    const createdCourses: any = {};

    for (const dData of seedData) {
      const res = new MockRes();
      await departmentController.create(
        mockReq(adminActor, { name: dData.dept, description: dData.desc, createdBy: adminActor.id }) as Request,
        res as unknown as Response,
      );
      const dept = res.responseData?.data;
      createdDepartments[dept.name] = dept;
      logger.info(`Created Department: ${dept.name} (${dData.faculty})`);

      for (const cData of dData.courses) {
        // Resolve 5 authentic curriculum topics for this course
        const courseTopics = getCourseTopics(cData.code, cData.title);

        const cRes = new MockRes();
        await courseController.create(
          mockReq(adminActor, {
            title: cData.title,
            code: cData.code,
            departmentId: dept._id,
            description: `${cData.title} curriculum for ${cData.level} Level students at LASUSTECH`,
            level: cData.level,
            topics: courseTopics,
            createdBy: adminActor.id,
          }) as Request,
          cRes as unknown as Response,
        );
        const course = cRes.responseData?.data;
        if (!createdCourses[dept.name]) {
          createdCourses[dept.name] = [];
        }
        createdCourses[dept.name].push(course);
        logger.info(`  [${cData.level}L] Created Course: ${course.code} - ${course.title}`);

        // Create 5 curriculum topics in MongoDB for this course
        const createdTopics: any[] = [];
        for (let tIdx = 0; tIdx < courseTopics.length; tIdx++) {
          const topicDoc = await Topic.create({
            name: courseTopics[tIdx],
            courseId: course._id,
            order: tIdx + 1,
          });
          createdTopics.push(topicDoc);
        }

        // Generate 300 questions organized across the 5 curriculum topics (60 per topic)
        const questionsByTopic = generateCourseQuestions(cData, courseTopics);
        const courseQuestionsToInsert: any[] = [];

        for (let tIdx = 0; tIdx < createdTopics.length; tIdx++) {
          const topic = createdTopics[tIdx];
          const topicQuestions = questionsByTopic[tIdx] || [];

          for (let i = 0; i < topicQuestions.length; i++) {
            const qTemplate = topicQuestions[i];
            const isExplicitTheory = qTemplate.type === "THEORY" || qTemplate.hasSubParts;
            const isTheory = isExplicitTheory || (!qTemplate.a && qTemplate.type !== "MULTIPLE_CHOICE");

            const questionData: any = {
              topicId: topic._id,
              questionText: qTemplate.q,
              explanation: qTemplate.exp || `Academic rationale for ${topic.name} in ${course.code}.`,
              explanationSource: "manual",
              eloRating: qTemplate.eloRating || (1000 + (tIdx * 80) + (i * 25)),
              createdBy: adminActor.id,
              diagramUrl: qTemplate.diagramUrl,
              diagramCaption: qTemplate.diagramCaption,
            };

            if (isTheory) {
              questionData.type = "THEORY";
              if (qTemplate.hasSubParts && qTemplate.subParts && qTemplate.subParts.length > 0) {
                questionData.hasSubParts = true;
                questionData.subParts = qTemplate.subParts;
              } else {
                questionData.hasSubParts = false;
                questionData.modelAnswer = qTemplate.modelAnswer || `Comprehensive model answer for ${topic.name}: ${qTemplate.exp}`;
                questionData.rubric = qTemplate.rubric || [
                  { point: "Core principle and theoretical definition", weight: 0.5 },
                  { point: "Applied analytical formulation and validation", weight: 0.5 }
                ];
              }
            } else {
              questionData.type = "MULTIPLE_CHOICE";
              questionData.options = [
                { id: "A", text: qTemplate.a || "Standard verified protocol" },
                { id: "B", text: qTemplate.b || "Secondary heuristic alternative" },
                { id: "C", text: qTemplate.c || "Sub-optimal legacy methodology" },
                { id: "D", text: qTemplate.d || "Unverified default fallback" },
              ];
              questionData.correctAnswer = qTemplate.ans || "A";
            }

            courseQuestionsToInsert.push(questionData);
          }
        }

        // Bulk insert the 100 questions for this course in a single fast operation
        await Question.insertMany(courseQuestionsToInsert, { ordered: false });
        logger.info(`    -> Seeded ${courseQuestionsToInsert.length} questions across ${createdTopics.length} topics for ${course.code}`);
      }
    }

    // Invalidate Redis questions cache
    await cacheService.deleteByPattern('questions:*').catch(() => {});

    // Assign Computer Science department and courses to demo student, mark isOnboarded: true
    const csDept = createdDepartments["Computer Science"];
    const csCourseIds = (createdCourses["Computer Science"] || []).map((c: any) => c._id);
    if (csDept && student) {
      await Student.findByIdAndUpdate(student.id, {
        departmentId: csDept._id,
        level: '100L',
        isOnboarded: true,
        $addToSet: { enrolledCourseIds: { $each: csCourseIds } }
      });
      logger.info(`Assigned demo student to ${csDept.name} with ${csCourseIds.length} courses (isOnboarded: true).`);
    }

    logger.info("Seeding completed successfully!");

  } catch (error) {
    logger.error("Error during seeding:", error);
    process.exit(1);
  } finally {
    try {
      if (redisClient && typeof redisClient.disconnect === 'function') {
        redisClient.disconnect();
      }
    } catch (_) { }
    await mongoose.disconnect();
    process.exit(0);
  }
}

if (require.main === module) {
  seed();
}

