import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { connectDatabase } from '../src/config/db';
import { Department } from '../src/models/department.model';
import { Course } from '../src/models/course.model';
import { Topic } from '../src/models/topic.model';
import { Question } from '../src/models/question.model';
import { Student } from '../src/models/student.model';
import { Role } from '../src/models/role.model';
import { MasteryRecord } from '../src/models/mastery.model';
import { ReviewCard } from '../src/models/reviewDeck.model';
import { StreakRecord } from '../src/models/streak.model';
import { PracticeSession } from '../src/models/practice.model';
import { AdaptiveDecisionLog } from '../src/models/adaptiveDecisionLog.model';
import { ScoreSnapshot } from '../src/models/scoreSnapshot.model';
import { logger } from '../src/utils/logger';

export async function seedDefenseDemo() {
  logger.info('🚀 Initiating LASUSTECH Defense Demo Seeding Script...');
  await connectDatabase();

  // 1. Roles
  let studentRole = await Role.findOne({ name: 'student' });
  if (!studentRole) {
    studentRole = await Role.create({
      name: 'student',
      slug: 'student',
      description: 'Undergraduate Engineering Student with adaptive practice access',
      permissionIds: [],
    });
  }

  // 2. Department
  let dept = await Department.findOne({ name: 'Computer Engineering' });
  const adminId = new mongoose.Types.ObjectId();
  if (!dept) {
    dept = await Department.create({
      name: 'Computer Engineering',
      description: 'Department of Computer Engineering, Lagos State University of Science and Technology.',
      createdBy: adminId,
    });
  }

  // 3. Course: CPE 501
  let course = await Course.findOne({ code: 'CPE 501' });
  if (!course) {
    course = await Course.create({
      title: 'Advanced Digital Systems & Computer Architecture',
      code: 'CPE 501',
      departmentId: dept._id,
      level: 500,
      description: 'Pipelining, superscalar design, cache coherence protocols, and branch prediction architectures.',
    });
  }

  // 4. Topics
  const topicDefs = [
    { name: 'Pipeline Hazards & Forwarding', order: 1 },
    { name: 'Cache Coherence & Memory Hierarchy', order: 2 },
    { name: 'Branch Prediction & Speculative Execution', order: 3 },
    { name: 'Dynamic Scheduling & Tomasulo Algorithm', order: 4 },
  ];

  const topics: Record<string, any> = {};
  for (const t of topicDefs) {
    let doc = await Topic.findOne({ courseId: course._id, name: t.name });
    if (!doc) {
      doc = await Topic.create({
        courseId: course._id,
        name: t.name,
        order: t.order,
      });
    }
    topics[t.name] = doc;
  }

  // 5. Question Bank (Rich pedagogical questions with balanced Elo difficulties)
  const questionDefs = [
    // Pipeline Hazards (Topic 1)
    {
      topic: 'Pipeline Hazards & Forwarding',
      content: 'In a classic 5-stage RISC pipeline (IF, ID, EX, MEM, WB), data forwarding (bypassing) from EX/MEM to ID/EX resolves which type of hazard without stalling?',
      options: [
        { id: 'A', text: 'RAW (Read-After-Write) data hazard' },
        { id: 'B', text: 'WAR (Write-After-Read) anti-dependence' },
        { id: 'C', text: 'WAW (Write-After-Write) output dependence' },
        { id: 'D', text: 'Structural hazard on memory port' },
      ],
      correctAnswer: 'A',
      explanation: 'Forwarding routes the newly computed ALU result directly from the EX/MEM pipeline register to the ALU input for the next cycle, resolving Read-After-Write (RAW) data dependencies without injecting pipeline stalls.',
      eloRating: 980,
      avgAnswerTime: 22,
      nonGuessCount: 14,
    },
    {
      topic: 'Pipeline Hazards & Forwarding',
      content: 'Which pipeline hazard scenario strictly CANNOT be resolved solely by forwarding and fundamentally mandates at least one stall (bubble) cycle?',
      options: [
        { id: 'A', text: 'Load-use data hazard (LW immediately followed by dependent ALU operation)' },
        { id: 'B', text: 'ALU instruction followed by another ALU instruction' },
        { id: 'C', text: 'Branch instruction with static branch prediction' },
        { id: 'D', text: 'Store word instruction storing an accumulator value' },
      ],
      correctAnswer: 'A',
      explanation: 'For a Load-Use hazard, the data loaded from memory is not available until the MEM stage completes; thus, an immediately subsequent ALU operation requiring that operand in EX must stall for 1 cycle even with forwarding.',
      eloRating: 1040,
      avgAnswerTime: 28,
      nonGuessCount: 12,
    },
    {
      topic: 'Pipeline Hazards & Forwarding',
      content: 'What is the theoretical maximum speedup of an instruction pipeline with k stages executing n independent instructions as n approaches infinity?',
      options: [
        { id: 'A', text: 'k (equal to number of pipeline stages)' },
        { id: 'B', text: 'k / 2' },
        { id: 'C', text: 'n / k' },
        { id: 'D', text: 'log2(k)' },
      ],
      correctAnswer: 'A',
      explanation: 'Under ideal conditions without hazard stalls, speedup = (n * k) / (k + n - 1). As n -> inf, (n * k) / n = k.',
      eloRating: 920,
      avgAnswerTime: 18,
      nonGuessCount: 18,
    },

    // Cache Coherence (Topic 2)
    {
      topic: 'Cache Coherence & Memory Hierarchy',
      content: 'Under the standard MESI cache coherence protocol, what state transition occurs in Core 1 cache when Core 2 performs a BusRdX (read with intent to modify) on a line currently marked "Shared" in Core 1?',
      options: [
        { id: 'A', text: 'Core 1 transitions line from Shared to Invalid' },
        { id: 'B', text: 'Core 1 transitions line from Shared to Modified' },
        { id: 'C', text: 'Core 1 retains the line in Shared state' },
        { id: 'D', text: 'Core 1 transitions line from Shared to Exclusive' },
      ],
      correctAnswer: 'A',
      explanation: 'A BusRdX signals that another core is about to write to the cache line. To preserve sequential consistency, all other cores snooping this bus transaction must invalidate their cached copies.',
      eloRating: 1100,
      avgAnswerTime: 34,
      nonGuessCount: 10,
    },
    {
      topic: 'Cache Coherence & Memory Hierarchy',
      content: 'What is the primary architectural cause of false sharing in symmetric multi-core processors?',
      options: [
        { id: 'A', text: 'Independent variables used by different cores residing within the same cache line' },
        { id: 'B', text: 'Two cores attempting to lock the exact same mutex simultaneously' },
        { id: 'C', text: 'Virtual memory address collisions in the translation lookaside buffer (TLB)' },
        { id: 'D', text: 'Write-through policies overriding write-back caches' },
      ],
      correctAnswer: 'A',
      explanation: 'False sharing occurs when two threads running on different cores modify independent variables that happen to be allocated within the same cache block (e.g., 64 bytes), forcing continual coherence invalidations.',
      eloRating: 1160,
      avgAnswerTime: 38,
      nonGuessCount: 9,
    },
    {
      topic: 'Cache Coherence & Memory Hierarchy',
      content: 'Which cache write policy guarantees that memory always reflects the latest cache contents, but incurs substantial memory bus traffic?',
      options: [
        { id: 'A', text: 'Write-through' },
        { id: 'B', text: 'Write-back' },
        { id: 'C', text: 'Write-allocate' },
        { id: 'D', text: 'No-write-allocate' },
      ],
      correctAnswer: 'A',
      explanation: 'Write-through immediately writes all modifications to both cache and main memory simultaneously, generating significant bus bandwidth demand.',
      eloRating: 900,
      avgAnswerTime: 16,
      nonGuessCount: 20,
    },

    // Branch Prediction (Topic 3)
    {
      topic: 'Branch Prediction & Speculative Execution',
      content: 'In a 2-bit saturating counter branch prediction scheme (00=Strongly Not Taken, 01=Weakly Not Taken, 10=Weakly Taken, 11=Strongly Taken), how many consecutive mispredictions are required to invert a Strongly Taken prediction into a Taken decision?',
      options: [
        { id: 'A', text: 'Two consecutive mispredictions invert the outcome from Taken to Not Taken' },
        { id: 'B', text: 'One misprediction immediately inverts the prediction' },
        { id: 'C', text: 'Three mispredictions' },
        { id: 'D', text: 'Four mispredictions' },
      ],
      correctAnswer: 'A',
      explanation: 'A 2-bit saturating counter introduces hysteresis: state 11 (Strongly Taken) decrements on a misprediction to 10 (Weakly Taken, which still predicts Taken). A second consecutive misprediction decrements it to 01 (Weakly Not Taken), inverting the prediction.',
      eloRating: 1020,
      avgAnswerTime: 25,
      nonGuessCount: 15,
    },
    {
      topic: 'Branch Prediction & Speculative Execution',
      content: 'What vulnerability class was revealed by exploiting speculative execution and branch predictor training combined with cache timing side-channels?',
      options: [
        { id: 'A', text: 'Spectre' },
        { id: 'B', text: 'Heartbleed' },
        { id: 'C', text: 'Buffer Overflow' },
        { id: 'D', text: 'SYN Flood' },
      ],
      correctAnswer: 'A',
      explanation: 'Spectre exploits speculative execution where processor branch predictors are mistrained to execute instructions beyond security bounds, leaving microarchitectural traces in the CPU data cache.',
      eloRating: 1060,
      avgAnswerTime: 20,
      nonGuessCount: 16,
    },

    // Dynamic Scheduling (Topic 4)
    {
      topic: 'Dynamic Scheduling & Tomasulo Algorithm',
      content: 'In Tomasulo\'s dynamic scheduling algorithm, what mechanism completely eliminates WAR (anti-dependence) and WAW (output-dependence) register hazards?',
      options: [
        { id: 'A', text: 'Register renaming via reservation stations and Common Data Bus (CDB)' },
        { id: 'B', text: 'Static compiler loop unrolling' },
        { id: 'C', text: 'In-order instruction retirement queue' },
        { id: 'D', text: 'Branch target buffer tagging' },
      ],
      correctAnswer: 'A',
      explanation: 'Tomasulo uses reservation station tags to rename architectural registers to physical reservation buffers, dynamically mapping operand values directly through the Common Data Bus (CDB).',
      eloRating: 1220,
      avgAnswerTime: 42,
      nonGuessCount: 8,
    },
    {
      topic: 'Dynamic Scheduling & Tomasulo Algorithm',
      content: 'What is the role of the Reorder Buffer (ROB) when combined with Tomasulo\'s algorithm in modern out-of-order execution cores?',
      options: [
        { id: 'A', text: 'Ensures in-order commit/retirement to support precise interrupts' },
        { id: 'B', text: 'Performs dynamic branch prediction' },
        { id: 'C', text: 'Caches L1 instruction translations' },
        { id: 'D', text: 'Eliminates structural hazards in the floating-point unit' },
      ],
      correctAnswer: 'A',
      explanation: 'While instructions execute out-of-order in reservation stations, the Reorder Buffer guarantees they commit architectural state strictly in-order, ensuring precise exception handling.',
      eloRating: 1180,
      avgAnswerTime: 36,
      nonGuessCount: 11,
    },
  ];

  const questionDocs: any[] = [];
  for (const qDef of questionDefs) {
    const topicDoc = topics[qDef.topic];
    let qDoc = await Question.findOne({ questionText: qDef.content });
    if (!qDoc) {
      qDoc = await Question.create({
        type: 'MULTIPLE_CHOICE',
        questionText: qDef.content,
        options: qDef.options,
        correctAnswer: qDef.correctAnswer,
        explanation: qDef.explanation,
        topicId: topicDoc._id,
        eloRating: qDef.eloRating,
        avgAnswerTime: qDef.avgAnswerTime,
        nonGuessCount: qDef.nonGuessCount,
      });
    }
    questionDocs.push(qDoc);
  }

  // 6. Demo Student Account
  const demoEmail = 'demo.student@lasustech.edu.ng';
  let student = await Student.findOne({ email: demoEmail });
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash('Demo1234!', salt);

  if (!student) {
    student = await Student.create({
      name: 'Ibrahim Adeyemi (Demo Scholar)',
      email: demoEmail,
      passwordHash,
      departmentId: dept._id,
      level: '500L',
      enrolledCourseIds: [course._id],
      roleIds: [studentRole._id],
      targetScore: 85,
      targetGrade: 'A',
      targetCourseId: course._id,
      targetExamDate: '2026-12-15',
      isOnboarded: true,
    });
  } else {
    student.passwordHash = passwordHash;
    student.targetScore = 85;
    student.isOnboarded = true;
    await student.save();
  }

  // 7. Streak Record
  await StreakRecord.findOneAndUpdate(
    { studentId: student._id },
    {
      currentStreak: 7,
      longestStreak: 14,
      lastActivityDate: new Date(),
    },
    { upsert: true, new: true }
  );

  // 8. Mastery Records
  const masteryConfigs = [
    { topic: 'Pipeline Hazards & Forwarding', elo: 1120, attempted: 24, correct: 19 },
    { topic: 'Cache Coherence & Memory Hierarchy', elo: 1040, attempted: 18, correct: 12 },
    { topic: 'Branch Prediction & Speculative Execution', elo: 930, attempted: 14, correct: 7 }, // Weak topic
    { topic: 'Dynamic Scheduling & Tomasulo Algorithm', elo: 1080, attempted: 16, correct: 11 },
  ];

  for (const m of masteryConfigs) {
    const tDoc = topics[m.topic];
    await MasteryRecord.findOneAndUpdate(
      { studentId: student._id, topicId: tDoc._id },
      {
        courseId: course._id,
        eloRating: m.elo,
        questionsAttempted: m.attempted,
        questionsCorrect: m.correct,
        confidence: 0.85,
        lastAttemptedAt: new Date(),
        recentAnswers: [true, true, false, true, true],
      },
      { upsert: true, new: true }
    );
  }

  // 9. Leitner Review Deck (Box 1, Box 2, Box 3)
  const pastDay = new Date(Date.now() - 24 * 3600 * 1000);
  const futureTwoDays = new Date(Date.now() + 2 * 24 * 3600 * 1000);
  const futureSixDays = new Date(Date.now() + 6 * 24 * 3600 * 1000);

  // Clear existing review cards for clean demo state
  await ReviewCard.deleteMany({ studentId: student._id });

  await ReviewCard.create([
    {
      studentId: student._id,
      courseId: course._id,
      topicId: topics['Branch Prediction & Speculative Execution']._id,
      questionId: questionDocs[6]._id, // 2-bit counter
      box: 1,
      intervalDays: 1,
      consecutiveCorrect: 0,
      totalReviews: 2,
      totalLapses: 2,
      lastReviewedAt: pastDay,
      nextReviewDate: pastDay, // Due today!
    },
    {
      studentId: student._id,
      courseId: course._id,
      topicId: topics['Cache Coherence & Memory Hierarchy']._id,
      questionId: questionDocs[4]._id, // False sharing
      box: 1,
      intervalDays: 1,
      consecutiveCorrect: 0,
      totalReviews: 1,
      totalLapses: 1,
      lastReviewedAt: pastDay,
      nextReviewDate: pastDay, // Due today!
    },
    {
      studentId: student._id,
      courseId: course._id,
      topicId: topics['Pipeline Hazards & Forwarding']._id,
      questionId: questionDocs[1]._id, // Load-use hazard
      box: 2,
      intervalDays: 3,
      consecutiveCorrect: 1,
      totalReviews: 2,
      totalLapses: 0,
      lastReviewedAt: pastDay,
      nextReviewDate: futureTwoDays,
    },
    {
      studentId: student._id,
      courseId: course._id,
      topicId: topics['Dynamic Scheduling & Tomasulo Algorithm']._id,
      questionId: questionDocs[8]._id, // Tomasulo CDB
      box: 3,
      intervalDays: 7,
      consecutiveCorrect: 2,
      totalReviews: 3,
      totalLapses: 0,
      lastReviewedAt: pastDay,
      nextReviewDate: futureSixDays,
    },
  ]);

  // 10. Completed Practice Session 1 (Highlighting Chunked Adaptive Selection & High Score)
  const pastSession1 = await PracticeSession.findOneAndUpdate(
    { studentId: student._id, score: 80, status: 'completed' },
    {
      courseId: course._id,
      mode: 'quick',
      strategy: 'advanced_adaptive',
      status: 'completed',
      totalQuestions: 10,
      questionsAnswered: 10,
      correctAnswers: 8,
      score: 80,
      startedAt: new Date(Date.now() - 3600 * 1000 * 2),
      endedAt: new Date(Date.now() - 3600 * 1000 * 1.7),
      chunkSequence: 2,
      questionsServed: questionDocs.slice(0, 10).map((q, idx) => ({
        submissionId: `sub_demo1_${idx}`,
        questionId: q._id,
        topicId: q.topicId,
        difficulty: q.eloRating,
        selectedAnswer: idx === 3 || idx === 7 ? 'C' : q.correctAnswer,
        correct: idx !== 3 && idx !== 7,
        gradingStatus: 'GRADED',
        ratingApplied: true,
        score: idx === 3 || idx === 7 ? 0 : 1,
        timeTaken: 24,
        answeredAt: new Date(Date.now() - 3600 * 1000 * 1.8 + idx * 60 * 1000),
        feedback: idx === 3 || idx === 7 ? 'Incorrect choice.' : 'Correctly identified core principle.',
        adaptiveDecision: {
          strategy: 'advanced_adaptive',
          bucket: idx === 4 ? 'confidence_builder' : 'optimal',
          targetElo: 1040,
          reason: idx === 4 ? 'Easing target difficulty following miss' : 'Targeting 70% ZPD success probability',
          flags: idx === 4 ? ['miss_streak_easing'] : ['zpd_matched'],
        },
      })),
    },
    { upsert: true, new: true }
  );

  // 11. Decision Logs for Session 1 (Audit Trail Demo)
  await AdaptiveDecisionLog.deleteMany({ sessionId: pastSession1._id });
  for (let step = 1; step <= 10; step++) {
    const q = questionDocs[step - 1];
    await AdaptiveDecisionLog.create({
      sessionId: pastSession1._id,
      studentId: student._id,
      courseId: course._id,
      questionId: q._id,
      topicId: q.topicId,
      strategy: 'advanced_adaptive',
      bucket: step === 5 ? 'confidence_builder' : step === 8 ? 'explore' : 'optimal',
      studentElo: 1030 + step * 5,
      targetElo: 1040,
      questionElo: q.eloRating,
      mode: 'quick',
      flags: step === 5 ? ['miss_streak_easing'] : ['zpd_target_match'],
      reason: step === 5
        ? 'Miss-streak mitigation: Selected confidence builder within -150 Elo to reinforce foundation.'
        : 'Optimal difficulty selection targeting ~70% expected success in Zone of Proximal Development.',
      timestamp: new Date(Date.now() - 3600 * 1000 * 1.8 + step * 60 * 1000),
    });
  }

  // 12. Score Snapshot (Target Progress and Diagnostic Prediction)
  await ScoreSnapshot.deleteMany({ studentId: student._id });
  await ScoreSnapshot.create({
    sessionId: pastSession1._id,
    studentId: student._id,
    courseId: course._id,
    predictedScore: 78.4,
    confidenceRange: { min: 72.0, max: 84.8, margin: 6.4 },
    gradeBand: { letter: 'A', gradePoint: 5.0, remark: 'Excellent command' },
    status: 'VALID',
    coverage: 0.85,
    topicBreakdown: [
      {
        topicId: topics['Pipeline Hazards & Forwarding']._id,
        topicName: 'Pipeline Hazards & Forwarding',
        weight: 0.25,
        studentElo: 1120,
        predictedProbability: 0.82,
        topicScore: 82,
        confidence: 0.85,
        questionsAttempted: 24,
      },
      {
        topicId: topics['Cache Coherence & Memory Hierarchy']._id,
        topicName: 'Cache Coherence & Memory Hierarchy',
        weight: 0.25,
        studentElo: 1040,
        predictedProbability: 0.74,
        topicScore: 74,
        confidence: 0.8,
        questionsAttempted: 18,
      },
      {
        topicId: topics['Branch Prediction & Speculative Execution']._id,
        topicName: 'Branch Prediction & Speculative Execution',
        weight: 0.25,
        studentElo: 930,
        predictedProbability: 0.62,
        topicScore: 62,
        confidence: 0.75,
        questionsAttempted: 14,
      },
      {
        topicId: topics['Dynamic Scheduling & Tomasulo Algorithm']._id,
        topicName: 'Dynamic Scheduling & Tomasulo Algorithm',
        weight: 0.25,
        studentElo: 1080,
        predictedProbability: 0.78,
        topicScore: 78,
        confidence: 0.8,
        questionsAttempted: 16,
      },
    ],
    strongestTopics: ['Pipeline Hazards & Forwarding'],
    weakestTopics: ['Branch Prediction & Speculative Execution'],
  });

  logger.info('================================================================');
  logger.info('✅ LASUSTECH DEFENSE DEMO ENVIRONMENT SEEDED SUCCESSFULLY!');
  logger.info('================================================================');
  logger.info(`🎓 Student Account: ${demoEmail}`);
  logger.info(`🔑 Password:        Demo1234!`);
  logger.info(`📚 Course:          CPE 501: Advanced Digital Systems & Computer Architecture`);
  logger.info(`🎯 Target Score:    85% (Current: 78.4%, Gap: 6.6%)`);
  logger.info(`🔥 Active Streak:   7 Days (Longest: 14 Days)`);
  logger.info(`🗂️  Due Flashcards:  2 Cards Due in Box 1 (Leitner System)`);
  logger.info(`📋 Past Sessions:   Session ${pastSession1._id} ready for Decision Log Audit demo`);
  logger.info('================================================================');
}

if (require.main === module) {
  seedDefenseDemo()
    .then(() => {
      logger.info('Seeding finished cleanly.');
      process.exit(0);
    })
    .catch((err) => {
      logger.error('Error during demo seeding:', err);
      process.exit(1);
    });
}
