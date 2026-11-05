import mongoose from 'mongoose';
import { practiceService } from '../src/services/practice.service';
import { practiceRepository } from '../src/repositories/practice.repository';
import { questionRepository } from '../src/repositories/question.repository';
import { studentRepository } from '../src/repositories/student.repository';
import { adaptiveService } from '../src/services/adaptive.service';
import { scoreService } from '../src/services/score.service';
import { reviewDeckService } from '../src/services/reviewDeck.service';
import { AdaptiveDecisionLog } from '../src/models/adaptiveDecisionLog.model';

jest.mock('../src/repositories/practice.repository');
jest.mock('../src/repositories/question.repository');
jest.mock('../src/repositories/student.repository');
jest.mock('../src/services/adaptive.service');
jest.mock('../src/services/score.service');
jest.mock('../src/services/reviewDeck.service');
jest.mock('../src/models/practice.model');
jest.mock('../src/models/adaptiveDecisionLog.model');

describe('Chunked Adaptive Serving & Live Sitting Integration Test', () => {
  const studentId = new mongoose.Types.ObjectId().toString();
  const courseId = new mongoose.Types.ObjectId().toString();
  const sessionId = new mongoose.Types.ObjectId().toString();

  const topicA = new mongoose.Types.ObjectId().toString();
  const topicB = new mongoose.Types.ObjectId().toString();

  const ratings = [
    { topicId: topicA, eloRating: 1200, confidence: 0.5, lastAttemptedAt: new Date() },
    { topicId: topicB, eloRating: 1100, confidence: 0.5, lastAttemptedAt: new Date() },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (adaptiveService.processAnswer as jest.Mock).mockResolvedValue(undefined);
    (reviewDeckService.getDueCards as jest.Mock).mockResolvedValue([]);
    (reviewDeckService.recordAnswerReview as jest.Mock).mockResolvedValue(undefined);
    (scoreService.recordSessionScoreSnapshot as jest.Mock).mockResolvedValue(undefined);
    (AdaptiveDecisionLog.insertMany as jest.Mock).mockResolvedValue([]);
  });

  it('adapts dynamically within a sitting across chunks (miss-streak, time signals, rotation guard)', async () => {
    // 1. Setup questions for Chunk 1
    const chunk1Questions = [
      { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C1_Q1', correctAnswer: 'A', medianAnswerTime: 30 },
      { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C1_Q2', correctAnswer: 'B', medianAnswerTime: 30 },
      { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C1_Q3', correctAnswer: 'C', medianAnswerTime: 30 },
      { _id: new mongoose.Types.ObjectId(), topicId: topicB, eloRating: 950,  type: 'MULTIPLE_CHOICE', questionText: 'C1_Q4', correctAnswer: 'D', medianAnswerTime: 30 },
      { _id: new mongoose.Types.ObjectId(), topicId: topicB, eloRating: 950,  type: 'MULTIPLE_CHOICE', questionText: 'C1_Q5', correctAnswer: 'A', medianAnswerTime: 30 },
    ];

    // Mock question repository
    (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
      const q = chunk1Questions.find((item) => item.topicId === topicId) || chunk1Questions[0];
      return Promise.resolve([q]);
    });
    (questionRepository.findManyByIds as jest.Mock).mockImplementation((ids: string[]) => {
      return Promise.resolve(chunk1Questions.filter((q) => ids.includes(q._id.toString())));
    });

    // Mock student repository (learning mode)
    (studentRepository.findById as jest.Mock).mockResolvedValue({
      _id: studentId,
      level: '100L',
      nextExamDate: new Date(Date.now() + 30 * 86400000).toISOString(),
    });

    (adaptiveService.getStudentTopicRatings as jest.Mock).mockResolvedValue(ratings);
    (adaptiveService.selectPriorityTopic as jest.Mock).mockReturnValue(ratings[0]);
    (practiceRepository.findSessionsByStudentPaginated as jest.Mock).mockResolvedValue([]);

    // Mock session document
    const mockQuestionsServed: any[] = chunk1Questions.map((q) => ({
      submissionId: `sub_${q._id}`,
      questionId: q,
      topicId: q.topicId,
      difficulty: q.eloRating,
      gradingStatus: 'PENDING',
      flags: [],
      adaptiveDecision: {
        strategy: 'advanced_adaptive',
        bucket: 'optimal',
        targetElo: 1053,
      },
    }));

    const mockSessionDoc: any = {
      _id: sessionId,
      studentId,
      courseId,
      status: 'active',
      totalQuestions: 10,
      questionsServed: mockQuestionsServed,
      questionsAnswered: 0,
      antiCheatEvents: [],
      strategy: 'advanced_adaptive',
      seed: 'integration-seed-sitting',
      save: jest.fn().mockResolvedValue(true),
    };

    (practiceRepository.findById as jest.Mock).mockResolvedValue(mockSessionDoc);

    // 2. Student answers Chunk 1:
    // Q1: correct, 25s
    // Q2: correct, 20s
    // Q3: correct, 75s (STRUGGLE)
    // Q4: incorrect, 1.5s (GUESS)
    // Q5: incorrect, 20s
    // Notice: Last 2 answers (Q4, Q5) are wrong -> consecutiveMisses = 2 in this sitting!
    const chunk1Submission = {
      answers: [
        { questionId: chunk1Questions[0]._id.toString(), selectedAnswer: 'A', timeTaken: 25 },
        { questionId: chunk1Questions[1]._id.toString(), selectedAnswer: 'B', timeTaken: 20 },
        { questionId: chunk1Questions[2]._id.toString(), selectedAnswer: 'C', timeTaken: 90 }, // > 2.5x expected (75s) -> STRUGGLE
        { questionId: chunk1Questions[3]._id.toString(), selectedAnswer: 'WrongOpt', timeTaken: 1.5 }, // < 25% median -> GUESS
        { questionId: chunk1Questions[4]._id.toString(), selectedAnswer: 'WrongOpt', timeTaken: 20 },
      ],
    };

    // Prepare questions for Chunk 2
    const chunk2Questions = [
      { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 900, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q6', correctAnswer: 'B' },
      { _id: new mongoose.Types.ObjectId(), topicId: topicB, eloRating: 950, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q7', correctAnswer: 'C' },
      { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q8', correctAnswer: 'A' },
      { _id: new mongoose.Types.ObjectId(), topicId: topicB, eloRating: 950, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q9', correctAnswer: 'D' },
      { _id: new mongoose.Types.ObjectId(), topicId: topicA, eloRating: 1050, type: 'MULTIPLE_CHOICE', questionText: 'C2_Q10', correctAnswer: 'B' },
    ];

    let chunk2Index = 0;
    (questionRepository.findManyOptimalQuestions as jest.Mock).mockImplementation((topicId, targetElo) => {
      const q = chunk2Questions[chunk2Index % chunk2Questions.length];
      chunk2Index++;
      return Promise.resolve([q]);
    });

    // 3. Submit Chunk 1
    const chunk1Response = await practiceService.submitChunkAnswers(studentId, sessionId, chunk1Submission);

    // Assertions on Chunk 1 processing
    expect(mockSessionDoc.questionsAnswered).toBe(5);
    expect(chunk1Response.isCompleted).toBe(false);
    expect(chunk1Response.nextQuestions.length).toBe(5);

    // Verify time signals were attached to Chunk 1 answers
    const q3Served = mockSessionDoc.questionsServed.find((q: any) => q.questionId._id.toString() === chunk1Questions[2]._id.toString());
    expect(q3Served.flags).toContain('STRUGGLE');

    const q4Served = mockSessionDoc.questionsServed.find((q: any) => q.questionId._id.toString() === chunk1Questions[3]._id.toString());
    expect(q4Served.flags).toContain('GUESS');

    // Verify Chunk 2 generation responded to current sitting miss streak!
    // Because Q4 and Q5 were missed, first question of Chunk 2 must be confidence builder!
    const firstChunk2Item = chunk1Response.nextQuestions[0];
    expect(firstChunk2Item.adaptiveDecision.bucket).toBe('confidence_builder');
    expect(firstChunk2Item.flags).toContain('CONFIDENCE_BUILDER');
    expect(firstChunk2Item.flags).toContain('MISS_STREAK_ACTIVE');

    // Total questions served is now 10 (full session)
    expect(mockSessionDoc.questionsServed.length).toBe(10);

    // 4. Submit Chunk 2 (all correct)
    (questionRepository.findManyByIds as jest.Mock).mockImplementation((ids: string[]) => {
      return Promise.resolve(chunk2Questions.filter((q) => ids.includes(q._id.toString())));
    });

    const chunk2Submission = {
      answers: chunk2Questions.map((q) => ({
        questionId: q._id.toString(),
        selectedAnswer: q.correctAnswer,
        timeTaken: 25,
      })),
    };

    const chunk2Response = await practiceService.submitChunkAnswers(studentId, sessionId, chunk2Submission);

    // 5. Verify final session completion
    expect(chunk2Response.isCompleted).toBe(true);
    expect(mockSessionDoc.status).toBe('completed');
    expect(mockSessionDoc.questionsAnswered).toBe(10);
    // 3 correct in chunk 1 + 5 correct in chunk 2 = 8 / 10 = 80%
    expect(mockSessionDoc.score).toBe(80);
    expect(scoreService.recordSessionScoreSnapshot).toHaveBeenCalledWith(sessionId);
  });
});
