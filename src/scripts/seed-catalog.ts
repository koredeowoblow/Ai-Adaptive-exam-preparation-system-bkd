import dns from "dns";
dns.setServers(["8.8.8.8", "1.1.1.1"]);

import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { logger } from "../utils/logger";
import { connectDatabase } from "../config/db";
import { Department } from "../models/department.model";
import { Course } from "../models/course.model";
import { Topic } from "../models/topic.model";
import { Question } from "../models/question.model";
import { Student } from "../models/student.model";
import { cacheService } from "../utils/cache";
import { redisClient } from "../config/redis";
import { completeLasustechCatalog } from "./lasustech-full-catalog";
import { getCourseTopics } from "./curriculum-topics";
import { generateCourseQuestions } from "./course-question-generator";
import { isLocalOrDevDatabaseUri } from "./seed";

function buildQuestionDocuments(
  courseCode: string,
  topicId: mongoose.Types.ObjectId,
  topicName: string,
  tIdx: number,
  topicQuestions: any[],
  actorId: mongoose.Types.ObjectId
) {
  const docs: any[] = [];
  for (let i = 0; i < topicQuestions.length; i++) {
    const qTemplate = topicQuestions[i];
    const isExplicitTheory = qTemplate.type === "THEORY" || qTemplate.hasSubParts;
    const isTheory = isExplicitTheory || (!qTemplate.a && qTemplate.type !== "MULTIPLE_CHOICE");

    const questionData: any = {
      topicId,
      questionText: qTemplate.q,
      explanation: qTemplate.exp || `Academic rationale for ${topicName} in ${courseCode}.`,
      explanationSource: "manual",
      eloRating: qTemplate.eloRating || 1000 + tIdx * 80 + i * 25,
      createdBy: actorId,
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
        questionData.modelAnswer =
          qTemplate.modelAnswer || `Comprehensive model answer for ${topicName}: ${qTemplate.exp}`;
        questionData.rubric = qTemplate.rubric || [
          { point: "Core principle and theoretical definition", weight: 0.5 },
          { point: "Applied analytical formulation and validation", weight: 0.5 },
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

    docs.push(questionData);
  }
  return docs;
}

/**
 * Non-destructive catalog seed:
 * Syncs all 42 Departments, 1,092 Courses, 5,460 Topics, and missing Questions
 * while preserving existing user accounts, practice sessions, and review cards.
 */
export async function seedCatalog() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run seed-catalog script in production environment.");
  }

  if (process.env.SEED_CONFIRM !== "true") {
    throw new Error("SEED_CONFIRM=true environment variable is required to run catalog seed.");
  }

  const rawUri = process.env.MONGODB_URI || "mongodb://localhost:27017/e2e_chat";
  if (!isLocalOrDevDatabaseUri(rawUri)) {
    throw new Error(
      "Refusing to seed: Database URI does not look like a local or dev database (set SEED_ALLOW_REMOTE=true if intended)."
    );
  }

  let departmentsCreated = 0;
  let coursesCreated = 0;
  let coursesUpdated = 0;
  let topicsCreated = 0;
  let questionsInserted = 0;

  try {
    logger.info("Connecting to MongoDB for non-destructive catalog sync...");
    await connectDatabase();
    const dbName = mongoose.connection.db?.databaseName || "unknown";
    logger.info(`Connected to MongoDB database "${dbName}".`);

    const existingActor =
      (await Student.findOne({ email: "admin@eduadapt.com" }).select("_id").lean()) ||
      (await Student.findOne().select("_id").lean());
    const actorId = (existingActor?._id as mongoose.Types.ObjectId) || new mongoose.Types.ObjectId();

    for (const dData of completeLasustechCatalog) {
      let dept = await Department.findOne({ name: dData.dept });
      if (!dept) {
        dept = await Department.create({
          name: dData.dept,
          description: dData.desc,
          createdBy: actorId,
        });
        departmentsCreated++;
      } else if (dept.description !== dData.desc) {
        dept.description = dData.desc;
        await dept.save();
      }

      const targetCodes = dData.courses.map((c) => c.code.toUpperCase());
      const existingCourses = await Course.find({ code: { $in: targetCodes } });
      const courseByCode = new Map(existingCourses.map((c) => [c.code.toUpperCase(), c]));

      const newCoursesPayload: any[] = [];
      const courseBulkUpdates: any[] = [];

      for (const cData of dData.courses) {
        const codeUpper = cData.code.toUpperCase();
        const courseTopics = getCourseTopics(cData.code, cData.title);
        const description = `${cData.title} curriculum for ${cData.level} Level students at LASUSTECH`;
        const existingCourse = courseByCode.get(codeUpper);

        if (!existingCourse) {
          newCoursesPayload.push({
            title: cData.title,
            code: codeUpper,
            departmentId: dept._id,
            description,
            level: cData.level,
            topics: courseTopics,
          });
        } else {
          const needsUpdate =
            String(existingCourse.departmentId) !== String(dept._id) ||
            existingCourse.title !== cData.title ||
            existingCourse.level !== cData.level ||
            JSON.stringify(existingCourse.topics || []) !== JSON.stringify(courseTopics);

          if (needsUpdate) {
            courseBulkUpdates.push({
              updateOne: {
                filter: { _id: existingCourse._id },
                update: {
                  $set: {
                    title: cData.title,
                    departmentId: dept._id,
                    description,
                    level: cData.level,
                    topics: courseTopics,
                  },
                },
              },
            });
          }
        }
      }

      if (newCoursesPayload.length > 0) {
        const insertedCourses = await Course.insertMany(newCoursesPayload, { ordered: false });
        for (const c of insertedCourses) {
          courseByCode.set(c.code.toUpperCase(), c as any);
        }
        coursesCreated += insertedCourses.length;
      }

      if (courseBulkUpdates.length > 0) {
        await Course.bulkWrite(courseBulkUpdates, { ordered: false });
        coursesUpdated += courseBulkUpdates.length;
      }

      // Sync Topics for all courses in this department in bulk
      const deptCourses = dData.courses.map((c) => courseByCode.get(c.code.toUpperCase())!).filter(Boolean);
      const deptCourseIds = deptCourses.map((c) => c._id);

      const existingTopics = await Topic.find({ courseId: { $in: deptCourseIds } });
      const topicsByCourseId = new Map<string, Map<string, any>>();
      for (const t of existingTopics) {
        const cid = String(t.courseId);
        if (!topicsByCourseId.has(cid)) topicsByCourseId.set(cid, new Map());
        topicsByCourseId.get(cid)!.set(t.name, t);
      }

      const newTopicsPayload: any[] = [];
      for (const cData of dData.courses) {
        const course = courseByCode.get(cData.code.toUpperCase());
        if (!course) continue;
        const cid = String(course._id);
        const existingMap = topicsByCourseId.get(cid) || new Map();
        const topicTitles = getCourseTopics(cData.code, cData.title);

        topicTitles.forEach((name, idx) => {
          if (!existingMap.has(name)) {
            newTopicsPayload.push({
              courseId: course._id,
              name,
              order: idx + 1,
            });
          }
        });
      }

      if (newTopicsPayload.length > 0) {
        const createdTopics = await Topic.insertMany(newTopicsPayload, { ordered: false });
        for (const t of createdTopics) {
          const cid = String(t.courseId);
          if (!topicsByCourseId.has(cid)) topicsByCourseId.set(cid, new Map());
          topicsByCourseId.get(cid)!.set(t.name, t);
        }
        topicsCreated += createdTopics.length;
      }

      // Collect all topic IDs across this department
      const allDeptTopicIds: mongoose.Types.ObjectId[] = [];
      for (const m of topicsByCourseId.values()) {
        for (const t of m.values()) {
          allDeptTopicIds.push(t._id);
        }
      }

      // Fetch existing questions (type + prompt) across this department's topics to support non-destructive top-up
      const existingTopicStats = new Map<
        string,
        { mcq: number; theory: number; texts: Set<string> }
      >();
      if (allDeptTopicIds.length > 0) {
        const existingDocs = await Question.find({ topicId: { $in: allDeptTopicIds } })
          .select("topicId type questionText")
          .lean();
        for (const doc of existingDocs as any[]) {
          const tid = String(doc.topicId);
          let entry = existingTopicStats.get(tid);
          if (!entry) {
            entry = { mcq: 0, theory: 0, texts: new Set<string>() };
            existingTopicStats.set(tid, entry);
          }
          if (doc.type === "THEORY") entry.theory++;
          else entry.mcq++;
          const norm = (doc.questionText || "").trim().toLowerCase();
          if (norm) entry.texts.add(norm);
        }
      }

      const TARGET_MCQ_PER_TOPIC = 40; // 200 Objective per 5-topic course
      const TARGET_THEORY_PER_TOPIC = 40; // 200 Theory per 5-topic course

      // Top up any topic whose Objective (< 50) or Theory (< 40) count is below target
      const deptQuestionsPayload: any[] = [];
      for (const cData of dData.courses) {
        const course = courseByCode.get(cData.code.toUpperCase());
        if (!course) continue;
        const cid = String(course._id);
        const topicMap = topicsByCourseId.get(cid);
        if (!topicMap) continue;

        const topicTitles = getCourseTopics(cData.code, cData.title);
        const topicDocs = topicTitles.map((name) => topicMap.get(name)).filter(Boolean);
        if (topicDocs.length === 0) continue;

        let needsTopUp = false;
        for (const t of topicDocs) {
          const st = existingTopicStats.get(String(t._id));
          if (!st || st.mcq < TARGET_MCQ_PER_TOPIC || st.theory < TARGET_THEORY_PER_TOPIC) {
            needsTopUp = true;
            break;
          }
        }
        if (!needsTopUp) continue;

        const questionsByTopic = generateCourseQuestions(cData, topicTitles);
        for (let tIdx = 0; tIdx < topicDocs.length; tIdx++) {
          const topic = topicDocs[tIdx];
          const stats = existingTopicStats.get(String(topic._id)) || {
            mcq: 0,
            theory: 0,
            texts: new Set<string>(),
          };

          const needMcq = Math.max(0, TARGET_MCQ_PER_TOPIC - stats.mcq);
          const needTheory = Math.max(0, TARGET_THEORY_PER_TOPIC - stats.theory);
          if (needMcq === 0 && needTheory === 0) continue;

          const generatedForTopic = questionsByTopic[tIdx] || [];
          const hasExistingDiagrams = stats.mcq + stats.theory > 0;

          let addedMcq = 0;
          let addedTheory = 0;
          const toAddTemplates: any[] = [];

          for (const qT of generatedForTopic) {
            const normText = (qT.q || "").trim().toLowerCase();
            if (!normText || stats.texts.has(normText)) continue;

            const isTh = qT.type === "THEORY" || qT.hasSubParts || (!qT.a && qT.type !== "MULTIPLE_CHOICE");
            if (isTh && addedTheory < needTheory) {
              // Avoid duplicating heavy SVG diagrams when topping up already-seeded courses
              const tpl = hasExistingDiagrams && qT.diagramUrl
                ? { ...qT, diagramUrl: undefined, diagramCaption: undefined }
                : qT;
              toAddTemplates.push(tpl);
              stats.texts.add(normText);
              addedTheory++;
            } else if (!isTh && addedMcq < needMcq) {
              const tpl = hasExistingDiagrams && qT.diagramUrl
                ? { ...qT, diagramUrl: undefined, diagramCaption: undefined }
                : qT;
              toAddTemplates.push(tpl);
              stats.texts.add(normText);
              addedMcq++;
            }
          }

          if (toAddTemplates.length > 0) {
            deptQuestionsPayload.push(
              ...buildQuestionDocuments(cData.code, topic._id, topic.name, tIdx, toAddTemplates, actorId)
            );
          }
        }
      }

      if (deptQuestionsPayload.length > 0) {
        // Insert in compact batches of 800 (~680 KB BSON for concise items) with transient retry
        const BATCH_SIZE = 800;
        for (let offset = 0; offset < deptQuestionsPayload.length; offset += BATCH_SIZE) {
          const batch = deptQuestionsPayload.slice(offset, offset + BATCH_SIZE);
          let attempt = 0;
          while (true) {
            try {
              await Question.insertMany(batch, { ordered: false });
              break;
            } catch (err: any) {
              attempt++;
              if (attempt >= 3) throw err;
              logger.warn(
                `Transient insert batch error in ${dData.dept} (attempt ${attempt}/3): ${err?.message || err}`
              );
              await new Promise((r) => setTimeout(r, 3000 * attempt));
            }
          }
        }
        questionsInserted += deptQuestionsPayload.length;
      }

      logger.info(
        `Synced ${dData.dept} (${dData.courses.length} courses, +${deptQuestionsPayload.length} questions)`
      );
    }

    // Invalidate curriculum and question caches
    await cacheService.deleteByPattern("departments:*").catch(() => {});
    await cacheService.deleteByPattern("courses:*").catch(() => {});
    await cacheService.deleteByPattern("topics:*").catch(() => {});
    await cacheService.deleteByPattern("questions:*").catch(() => {});

    const [totalDepts, totalCourses, totalTopics, totalQuestions] = await Promise.all([
      Department.countDocuments(),
      Course.countDocuments(),
      Topic.countDocuments(),
      Question.countDocuments(),
    ]);

    logger.info(
      `Catalog sync complete! Added: +${departmentsCreated} depts, +${coursesCreated} courses (${coursesUpdated} updated), +${topicsCreated} topics, +${questionsInserted} questions.`
    );
    logger.info(
      `Database totals now -> Departments: ${totalDepts}, Courses: ${totalCourses}, Topics: ${totalTopics}, Questions: ${totalQuestions}`
    );
  } finally {
    try {
      if (redisClient && typeof redisClient.disconnect === "function") {
        redisClient.disconnect();
      }
    } catch (_) {}
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

if (require.main === module) {
  seedCatalog()
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error(`Catalog seed failed: ${err?.message || err}`);
      process.exit(1);
    });
}
