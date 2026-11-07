import fs from 'fs';
import path from 'path';
import { L2LogisticRegression } from './logisticRegression';
import { extractFeatures, FEATURE_NAMES } from './featureExtractor';
import { ModelMetrics } from './types';

/**
 * Generates synthetic attempt dataset following 3PL IRT and pedagogical state dynamics.
 */
export function generateDataset(nSamples: number = 2000, seed: number = 42): { X: number[][]; y: number[] } {
  // Simple LCG PRNG for determinism
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const randNorm = (mean: number, std: number) => {
    const u1 = Math.max(1e-10, rand());
    const u2 = rand();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return mean + z * std;
  };

  const X: number[][] = [];
  const y: number[] = [];

  for (let i = 0; i < nSamples; i++) {
    const studentElo = randNorm(1020, 140);
    const questionElo = randNorm(1000, 160);
    const topicAttempts = Math.floor(rand() * 40);
    const recentCount = Math.min(5, topicAttempts);
    const recentAnswers = Array.from({ length: recentCount }, () => rand() > 0.35);
    const sessionItemIndex = Math.floor(rand() * 10);
    const totalSessionItems = 10;
    const missStreak = rand() < 0.25 ? Math.floor(rand() * 3) + 1 : 0;
    const hasLeitner = rand() < 0.3;
    const leitnerCard = hasLeitner
      ? {
          lastReviewedAt: new Date(Date.now() - rand() * 10 * 86400 * 1000),
          intervalDays: Math.floor(rand() * 7) + 1,
        }
      : undefined;
    const questionAvgAnswerTime = randNorm(30, 8);

    // 3PL ground truth probability of success
    const thetaNorm = studentElo / 400.0;
    const bNorm = questionElo / 400.0;
    const c = 0.25; // Guessing floor
    const logit = 1.702 * (thetaNorm - bNorm);
    const irtProb = c + (1.0 - c) / (1.0 + Math.exp(-logit));

    // Pedagogical modifiers
    const fatigueDeduction = (sessionItemIndex / 10.0) * 0.05;
    const streakDiscouragement = missStreak * 0.03;
    const finalProb = Math.min(0.98, Math.max(0.05, irtProb - fatigueDeduction - streakDiscouragement));

    // Bernoulli outcome
    const outcome = rand() < finalProb ? 1 : 0;

    const feats = extractFeatures({
      studentElo,
      questionElo,
      topicAttempts,
      recentAnswers,
      sessionItemIndex,
      totalSessionItems,
      missStreak,
      leitnerCard,
      questionAvgAnswerTime,
    });

    X.push(feats);
    y.push(outcome);
  }

  return { X, y };
}

export function runTrainingPipeline(): { trainMetrics: ModelMetrics; testMetrics: ModelMetrics; weights: Record<string, number>; bias: number } {
  console.log('--- Training In-Process TypeScript L2 Logistic Regression Model ---');
  const { X, y } = generateDataset(2500, 1337);

  // 80% Train, 20% Held-Out Test Split
  const splitIndex = Math.floor(X.length * 0.8);
  const XTrain = X.slice(0, splitIndex);
  const yTrain = y.slice(0, splitIndex);
  const XTest = X.slice(splitIndex);
  const yTest = y.slice(splitIndex);

  console.log(`Dataset size: ${X.length} (Train: ${XTrain.length}, Held-Out Test: ${XTest.length})`);

  const model = new L2LogisticRegression(FEATURE_NAMES);
  const history = model.train(XTrain, yTrain, {
    learningRate: 0.08,
    l2Lambda: 0.02,
    maxEpochs: 250,
    batchSize: 32,
    tolerance: 1e-6,
  });

  console.log(`Optimization completed in ${history.epochsCompleted} epochs with loss ${history.finalLoss.toFixed(4)}`);

  const trainMetrics = model.evaluate(XTrain, yTrain);
  const testMetrics = model.evaluate(XTest, yTest);

  console.log('Train Metrics:', trainMetrics);
  console.log('Held-Out Test Metrics:', testMetrics);
  console.log('Learned Weights:', model.getWeights());
  console.log('Learned Bias:', model.getBias());

  // Save model artifacts
  const modelsDir = path.join(process.cwd(), 'models');
  if (!fs.existsSync(modelsDir)) {
    fs.mkdirSync(modelsDir, { recursive: true });
  }

  const modelPath = path.join(modelsDir, 'lr_success_predictor.json');
  fs.writeFileSync(
    modelPath,
    JSON.stringify(
      {
        ...model.save(),
        evaluation: { train: trainMetrics, test: testMetrics },
      },
      null,
      2
    )
  );
  console.log(`Model successfully serialized to: ${modelPath}`);

  return {
    trainMetrics,
    testMetrics,
    weights: model.getWeights(),
    bias: model.getBias(),
  };
}

if (require.main === module) {
  runTrainingPipeline();
}

