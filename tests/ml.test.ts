import { extractFeatures, FEATURE_NAMES } from '../src/ml/featureExtractor';
import { L2LogisticRegression } from '../src/ml/logisticRegression';
import { generateDataset, runTrainingPipeline } from '../src/ml/trainAndEvaluate';

describe('ML Subsystem: In-Process TypeScript Logistic Regression', () => {
  describe('Feature Extraction', () => {
    it('extracts exactly 7 bounded numerical features', () => {
      const feats = extractFeatures({
        studentElo: 1200,
        questionElo: 1000,
        topicAttempts: 15,
        recentAnswers: [true, false, true, true],
        sessionItemIndex: 4,
        totalSessionItems: 10,
        missStreak: 2,
        questionAvgAnswerTime: 30,
      });

      expect(feats).toHaveLength(FEATURE_NAMES.length);
      expect(feats).toHaveLength(7);

      // eloDelta: (1200 - 1000) / 400 = 0.5
      expect(feats[0]).toBeCloseTo(0.5, 4);

      // logTopicAttempts: ln(1 + 15) = ln(16) ≈ 2.7725
      expect(feats[1]).toBeCloseTo(Math.log(16), 4);

      // recentTopicAccuracy: 3/4 = 0.75
      expect(feats[2]).toBeCloseTo(0.75, 4);

      // sessionProgress: 4/10 = 0.4
      expect(feats[3]).toBeCloseTo(0.4, 4);

      // missStreak: 2
      expect(feats[4]).toBe(2);

      // leitnerDecay: 0 when no card provided
      expect(feats[5]).toBe(0);

      // timeComplexityRatio: 30 / 30 = 1.0
      expect(feats[6]).toBeCloseTo(1.0, 4);
    });

    it('gracefully handles missing and boundary values without throwing', () => {
      const feats = extractFeatures({
        studentElo: 1000,
        questionElo: 1000,
        topicAttempts: 0,
        recentAnswers: [],
        sessionItemIndex: 12,
        totalSessionItems: 10,
        missStreak: 99, // Should clamp to 5
      });

      expect(feats[0]).toBe(0);
      expect(feats[2]).toBe(0.5); // Default neutral prior
      expect(feats[3]).toBe(1.0); // Clamped to 1.0
      expect(feats[4]).toBe(5);   // Clamped to 5
    });
  });

  describe('Logistic Regression Model', () => {
    it('guarantees numerical stability in sigmoid activation', () => {
      expect(L2LogisticRegression.sigmoid(100)).toBe(1.0);
      expect(L2LogisticRegression.sigmoid(-100)).toBe(0.0);
      expect(L2LogisticRegression.sigmoid(0)).toBe(0.5);
    });

    it('trains successfully, reduces loss, and achieves AUC > 0.65', () => {
      const { X, y } = generateDataset(800, 101);
      const model = new L2LogisticRegression(FEATURE_NAMES);

      const initialLoss = model.computeLoss(X, y, 0.01);
      const history = model.train(X, y, {
        learningRate: 0.1,
        l2Lambda: 0.01,
        maxEpochs: 150,
        batchSize: 32,
      });

      expect(history.epochsCompleted).toBeGreaterThan(0);
      expect(history.finalLoss).toBeLessThan(initialLoss);

      const metrics = model.evaluate(X, y);
      expect(metrics.aucRoc).toBeGreaterThan(0.65);
      expect(metrics.accuracy).toBeGreaterThan(0.60);
      expect(metrics.logLoss).toBeLessThan(initialLoss);
    });

    it('demonstrates L2 regularization weight penalty shrinkage', () => {
      const { X, y } = generateDataset(400, 202);

      // Model with tiny regularization
      const modelUnreg = new L2LogisticRegression(FEATURE_NAMES);
      modelUnreg.train(X, y, { learningRate: 0.1, l2Lambda: 0.0001, maxEpochs: 80 });
      const weightsUnreg = Object.values(modelUnreg.getWeights());
      const normUnreg = Math.sqrt(weightsUnreg.reduce((acc, w) => acc + w * w, 0));

      // Model with strong L2 regularization
      const modelReg = new L2LogisticRegression(FEATURE_NAMES);
      modelReg.train(X, y, { learningRate: 0.1, l2Lambda: 0.5, maxEpochs: 80 });
      const weightsReg = Object.values(modelReg.getWeights());
      const normReg = Math.sqrt(weightsReg.reduce((acc, w) => acc + w * w, 0));

      // Regularized weights must have smaller L2 norm
      expect(normReg).toBeLessThan(normUnreg);
    });

    it('serializes and deserializes cleanly with identical predictions', () => {
      const { X, y } = generateDataset(200, 303);
      const model = new L2LogisticRegression(FEATURE_NAMES);
      model.train(X, y, { maxEpochs: 30 });

      const serialized = model.save();
      const loadedModel = L2LogisticRegression.load(serialized);

      const predsOriginal = model.predictProbability(X);
      const predsLoaded = loadedModel.predictProbability(X);

      for (let i = 0; i < predsOriginal.length; i++) {
        expect(predsLoaded[i]).toBeCloseTo(predsOriginal[i], 6);
      }
    });

    it('executes full training and evaluation pipeline cleanly', () => {
      const results = runTrainingPipeline();
      expect(results.testMetrics.aucRoc).toBeGreaterThan(0.65);
      expect(results.weights).toHaveProperty('eloDelta');
      expect(results.weights.eloDelta).toBeGreaterThan(0); // Positive correlation with Elo advantage
    });
  });
});
