import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Course } from '../models/course.model';
import { Topic } from '../models/topic.model';
import { Question } from '../models/question.model';
import { Student } from '../models/student.model';
import { Department } from '../models/department.model';
import '../models/practice.model';
import '../models/mastery.model';
import { AdaptiveDecisionLog } from '../models/adaptiveDecisionLog.model';
import '../models/scoreSnapshot.model';
import { practiceService } from '../services/practice.service';
import { scoreService } from '../services/score.service';
import { reviewDeckService } from '../services/reviewDeck.service';
import { SimulatedClock } from '../utils/clock';
import { createPRNG } from '../utils/prng';
import { registerStrategy } from '../services/strategies/strategyRegistry';
import { oraclePTargetStrategy } from './oracleStrategy';
import { sampleNormal, sampleLogNormal, calculateResponseProbability, calculateLearningGain } from './math';
import { computeKaplanMeier, computeBootstrapCI } from './survival';
import {
  PilotConfig,
  PilotMetrics,
  SimulationItemMeta,
  SimulationStudentState,
} from './types';
import { generateProvenance, saveProvenance } from './provenance';
import { ITopicDocument } from '../types/topic.types';

export async function runPilotSimulation(
  partialConfig?: Partial<PilotConfig>
): Promise<PilotMetrics> {
  const startTime = Date.now();
  process.env.NODE_ENV = 'test';

  const config: PilotConfig = {
    totalTargetAnswers: 20000,
    seeds: [42001, 42002, 42003, 42004],
    arms: ['random', 'baseline_elo', 'advanced_adaptive', 'oracle_p_target'],
    learningModel: 'PEAK_50_PERCENT',
    guessingFloor: 0.25,
    learningRate: 8.0,
    masteryThreshold: 1150,
    masteryTopicsFraction: 1.0,
    schedule: {
      sessionsPerWeek: 3,
      itemsPerSession: 20,
      itemsPerChunk: 5,
      daysBetweenSessions: 2.33,
    },
    concurrency: 4,
    ...partialConfig,
  };

  // 1. Ensure clean MongoDB connection
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  const mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);

  // 2. Setup SimulatedClock & dynamic strategy registration
  const simClock = new SimulatedClock(new Date('2026-01-01T08:00:00Z'));
  practiceService.setClock(simClock);
  scoreService.setClock(simClock);
  reviewDeckService.setClock(simClock);
  registerStrategy('oracle_p_target', oraclePTargetStrategy);

  // 3. Generate Department, Course, Topics & Synthetic Item Bank
  const itemBankPrng = createPRNG('item-bank-seed-2026');

  const dept = await Department.create({
    name: 'Computer Engineering',
    description: 'LASUSTECH Computer Engineering Dept',
    createdBy: new mongoose.Types.ObjectId(),
  });

  const course = await Course.create({
    code: 'CS_PILOT',
    title: 'Computer Science Pilot',
    departmentId: dept._id,
  });

  const topicNames = ['Algorithms', 'Data Structures', 'Operating Systems', 'Computer Networks', 'Databases'];
  const topicDocs: ITopicDocument[] = [];
  for (let idx = 0; idx < topicNames.length; idx++) {
    const t = await Topic.create({
      courseId: course._id,
      name: topicNames[idx],
      order: idx + 1,
    });
    topicDocs.push(t as any);
  }
  const topicIds = topicDocs.map((t) => t._id.toString());

  const itemMetaMap = new Map<string, SimulationItemMeta>();
  const totalQuestionsPerTopic = 100; // 500 questions total

  for (const tDoc of topicDocs) {
    const tId = tDoc._id.toString();
    const questionsToInsert: any[] = [];
    const metaList: any[] = [];

    for (let i = 0; i < totalQuestionsPerTopic; i++) {
      const difficulty = sampleNormal(itemBankPrng, 1000, 150);
      const discrimination = sampleLogNormal(itemBankPrng, 0, 0.25);
      const guessingFloor = config.guessingFloor;

      questionsToInsert.push({
        topicId: tDoc._id,
        questionText: `Synthetic Item ${tDoc.name} #${i + 1}`,
        type: 'MULTIPLE_CHOICE',
        correctAnswer: 'A',
        options: [
          { id: 'A', text: 'Correct Answer' },
          { id: 'B', text: 'Distractor B' },
          { id: 'C', text: 'Distractor C' },
          { id: 'D', text: 'Distractor D' },
        ],
        eloRating: Math.round(difficulty),
      });

      metaList.push({
        topicId: tId,
        difficulty,
        discrimination,
        guessingFloor,
      });
    }

    const insertedDocs = await Question.insertMany(questionsToInsert);
    for (let i = 0; i < insertedDocs.length; i++) {
      const qDoc = insertedDocs[i];
      const qId = qDoc._id.toString();
      itemMetaMap.set(qId, {
        questionId: qId,
        topicId: metaList[i].topicId,
        difficulty: metaList[i].difficulty,
        discrimination: metaList[i].discrimination,
        guessingFloor: metaList[i].guessingFloor,
      });
    }
  }

  oraclePTargetStrategy.setItemMetadata(itemMetaMap, config.guessingFloor);

  // 4. Determine student distribution to achieve exactly totalTargetAnswers
  // e.g. 20,000 answers / 4 arms = 5,000 answers per arm
  // With 20 items per session: 200 items per student (10 sessions) => 25 students per arm = 100 students total
  const itemsPerStudent = 200;
  const sessionsPerStudent = itemsPerStudent / config.schedule.itemsPerSession; // 10 sessions
  const studentsPerArm = Math.max(1, Math.floor(config.totalTargetAnswers / (config.arms.length * itemsPerStudent)));
  const totalStudents = studentsPerArm * config.arms.length;

  const studentStates: SimulationStudentState[] = [];
  const studentUsers: any[] = [];

  let studentIndex = 0;
  for (const arm of config.arms) {
    for (let i = 0; i < studentsPerArm; i++) {
      const seedVal = config.seeds[i % config.seeds.length] + studentIndex;
      const studentPrng = createPRNG(`student-${seedVal}`);

      const user = await Student.create({
        email: `sim_student_${studentIndex}@test.edu`,
        name: `Sim Student ${studentIndex}`,
        passwordHash: 'dummy_hash',
        departmentId: dept._id,
        roleIds: [],
        enrolledCourseIds: [course._id],
      });
      studentUsers.push(user);

      // Sample initial true abilities per topic
      const initialAbilities = new Map<string, number>();
      const currentAbilities = new Map<string, number>();
      let allAboveThreshold = true;

      for (const tId of topicIds) {
        const theta0 = sampleNormal(studentPrng, 1000, 150);
        initialAbilities.set(tId, theta0);
        currentAbilities.set(tId, theta0);
        if (theta0 < config.masteryThreshold) {
          allAboveThreshold = false;
        }
      }

      const sState: SimulationStudentState = {
        studentId: user._id.toString(),
        seed: seedVal,
        arm,
        learningModel: config.learningModel,
        trueAbilities: currentAbilities,
        initialAbilities,
        startedAboveMastery: allAboveThreshold,
        masteryReachedAtItem: allAboveThreshold ? 0 : null,
        itemsAnswered: 0,
        totalCorrect: 0,
        observedAccuracy: 0,
        impliedAccuracySum: 0,
        meanImpliedAccuracy: 0,
        sessionsCompleted: 0,
        chunksCompleted: 0,
      };

      studentStates.push(sState);
      if (arm === 'oracle_p_target') {
        oraclePTargetStrategy.setStudentAbilities(sState.studentId, currentAbilities);
      }

      studentIndex++;
    }
  }

  // 5. Execution Loop: Simulate across sessions and chunks
  let totalAnswersProcessed = 0;

  for (let sessionIdx = 0; sessionIdx < sessionsPerStudent; sessionIdx++) {
    // Advance simulated clock between sessions (simulating realistic student pacing)
    simClock.advanceHours(56); // 2.33 days

    const concurrency = config.concurrency || 5;
    for (let i = 0; i < studentStates.length; i += concurrency) {
      const studentBatch = studentStates.slice(i, i + concurrency);
      await Promise.all(
        studentBatch.map(async (student) => {
          const studentPrng = createPRNG(`session-${sessionIdx}-student-${student.studentId}`);
          const tokenUser = {
            id: student.studentId,
            type: 'student',
            departmentId: dept._id,
          };

          // 5a. Start practice session through real PracticeService
          const sessionResult = await practiceService.startSession(
            student.studentId,
            {
              courseId: course._id.toString(),
              totalQuestions: config.schedule.itemsPerSession,
              mode: 'quick',
              strategy: student.arm,
              questionType: 'OBJECTIVE_ONLY',
            },
            tokenUser
          );

          const sessionId = (sessionResult as any).session?._id?.toString() || (sessionResult as any)._id?.toString();
          let nextQuestions: any[] = (sessionResult as any).session?.questionsServed || (sessionResult as any).questionsServed || [];

          // 5b. Chunk loop
          while (nextQuestions.length > 0) {
            // Collect unanswered served items
            const unanswered = nextQuestions.filter(
              (q: any) => q.selectedAnswer === undefined && q.writtenAnswer === undefined
            );

            if (unanswered.length === 0) break;

            const answersToSubmit: any[] = [];

            for (const item of unanswered) {
              const qId = (item.questionId?._id || item.questionId).toString();
              const meta = itemMetaMap.get(qId);
              const tId = meta?.topicId || topicIds[0];
              const trueTheta = student.trueAbilities.get(tId) ?? 1000;
              const diff = meta ? meta.difficulty : (item.eloRating || 1000);
              const disc = meta ? meta.discrimination : 1.0;
              const c = meta ? meta.guessingFloor : config.guessingFloor;

              const pTrue = calculateResponseProbability(trueTheta, diff, disc, c);
              const u = studentPrng();
              const isCorrect = u < pTrue;
              const selectedAnswer = isCorrect ? 'A' : 'B';
              const timeTaken = 30 + Math.floor(studentPrng() * 15); // realistic 30-45 seconds

              answersToSubmit.push({
                questionId: qId,
                selectedAnswer,
                timeTaken,
              });

              // Latent true ability update
              const gain = calculateLearningGain(
                config.learningModel,
                pTrue,
                isCorrect,
                config.learningRate
              );
              student.trueAbilities.set(tId, trueTheta + gain);
              if (student.arm === 'oracle_p_target') {
                oraclePTargetStrategy.setStudentAbilities(student.studentId, student.trueAbilities);
              }

              // Track student metrics
              student.itemsAnswered++;
              totalAnswersProcessed++;
              if (isCorrect) student.totalCorrect++;
              student.impliedAccuracySum += pTrue;

              // Check mastery
              if (student.masteryReachedAtItem === null) {
                let reached = true;
                for (const id of topicIds) {
                  if ((student.trueAbilities.get(id) ?? 0) < config.masteryThreshold) {
                    reached = false;
                    break;
                  }
                }
                if (reached) {
                  student.masteryReachedAtItem = student.itemsAnswered;
                }
              }
            }

            // 5c. Submit chunk answers through real submitChunkAnswers
            const chunkResult = await practiceService.submitChunkAnswers(
              student.studentId,
              sessionId,
              { answers: answersToSubmit }
            );

            student.chunksCompleted++;

            if (chunkResult.isCompleted || !chunkResult.nextQuestions || chunkResult.nextQuestions.length === 0) {
              break;
            }

            nextQuestions = chunkResult.nextQuestions;
          }

          student.sessionsCompleted++;
        })
      );
    }

    console.log(`[Pilot Progress] Session cycle ${sessionIdx + 1}/${sessionsPerStudent} complete (${totalAnswersProcessed}/${config.totalTargetAnswers} answers)...`);
  }

  const durationMs = Date.now() - startTime;
  const answersPerSecond = Math.round((totalAnswersProcessed / (durationMs / 1000)) * 100) / 100;
  const memUsage = process.memoryUsage();

  // 6. Aggregate per-arm metrics
  const perArmSummary: Record<string, any> = {};

  for (const arm of config.arms) {
    const armStudents = studentStates.filter((s) => s.arm === arm);
    const validForMastery = armStudents.filter((s) => !s.startedAboveMastery);
    const masteredCount = validForMastery.filter((s) => s.masteryReachedAtItem !== null).length;
    const masteryFraction = validForMastery.length > 0 ? masteredCount / validForMastery.length : 0;

    const itemsToMasteryList = validForMastery
      .filter((s) => s.masteryReachedAtItem !== null)
      .map((s) => s.masteryReachedAtItem!)
      .sort((a, b) => a - b);

    const medianItemsToMastery = itemsToMasteryList.length > 0
      ? itemsToMasteryList[Math.floor(itemsToMasteryList.length / 2)]
      : null;

    const totalArmAnswers = armStudents.reduce((sum, s) => sum + s.itemsAnswered, 0);
    const totalArmCorrect = armStudents.reduce((sum, s) => sum + s.totalCorrect, 0);
    const totalArmImplied = armStudents.reduce((sum, s) => sum + s.impliedAccuracySum, 0);

    const meanObservedAccuracy = totalArmAnswers > 0 ? totalArmCorrect / totalArmAnswers : 0;
    const meanImpliedAccuracy = totalArmAnswers > 0 ? totalArmImplied / totalArmAnswers : 0;

    const gains = armStudents.map((s) => {
      let initialSum = 0;
      let finalSum = 0;
      for (const tId of topicIds) {
        initialSum += s.initialAbilities.get(tId) ?? 1000;
        finalSum += s.trueAbilities.get(tId) ?? 1000;
      }
      return (finalSum - initialSum) / topicIds.length;
    });
    const meanTrueGain = gains.reduce((sum, g) => sum + g, 0) / (gains.length || 1);
    const ciTrueGain = computeBootstrapCI(gains, 1000);
    const leitnerReviewItemsServed = await AdaptiveDecisionLog.countDocuments({ strategy: arm, bucket: 'leitner_review' });

    const tau = itemsPerStudent;
    const masteryEvents = validForMastery.map((s) => ({
      studentId: s.studentId,
      itemsAnswered: s.itemsAnswered,
      mastered: s.masteryReachedAtItem !== null,
      timeToMastery: s.masteryReachedAtItem ?? tau,
    }));
    const survival = computeKaplanMeier(masteryEvents, tau);

    perArmSummary[arm] = {
      studentsCount: armStudents.length,
      totalAnswers: totalArmAnswers,
      masteryFraction: Math.round(masteryFraction * 1000) / 1000,
      restrictedMeanTimeToMastery: survival.restrictedMeanTimeToMastery,
      medianItemsToMastery,
      leitnerReviewItemsServed,
      startedAboveMasteryCount: armStudents.filter((s) => s.startedAboveMastery).length,
      meanObservedAccuracy: Math.round(meanObservedAccuracy * 1000) / 1000,
      meanImpliedAccuracy: Math.round(meanImpliedAccuracy * 1000) / 1000,
      meanTrueGain: Math.round(meanTrueGain * 10) / 10,
      ciTrueGain,
      kaplanMeierCurve: survival.kaplanMeierCurve,
    };
  }

  const randomArmMetrics = perArmSummary['random'] || {};
  const metrics: PilotMetrics = {
    totalAnswers: totalAnswersProcessed,
    durationMs,
    answersPerSecond,
    memoryUsageMb: {
      heapUsed: Math.round((memUsage.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotal: Math.round((memUsage.heapTotal / 1024 / 1024) * 10) / 10,
      rss: Math.round((memUsage.rss / 1024 / 1024) * 10) / 10,
    },
    randomArmMasteryFraction: randomArmMetrics.masteryFraction ?? 0,
    randomArmMedianItemsToMastery: randomArmMetrics.medianItemsToMastery ?? null,
    perArmSummary,
  };

  // 7. Save Provenance
  const provenance = generateProvenance(config, config.seeds);
  saveProvenance(provenance, 'reports/simulation');

  return metrics;
}
