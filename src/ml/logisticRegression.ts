import { TrainingOptions, ModelMetrics, SerializedModel } from './types';
import { FEATURE_NAMES } from './featureExtractor';

export class L2LogisticRegression {
  private weights: number[];
  private bias: number;
  private featureNames: string[];

  constructor(featureNames: string[] = FEATURE_NAMES) {
    this.featureNames = [...featureNames];
    this.weights = new Array(this.featureNames.length).fill(0);
    this.bias = 0;
  }

  /**
   * Numerically stable sigmoid function.
   */
  public static sigmoid(z: number): number {
    if (z >= 40) return 1.0;
    if (z <= -40) return 0.0;
    return 1.0 / (1.0 + Math.exp(-z));
  }

  /**
   * Dot product of weights and input vector plus bias.
   */
  private computeLogit(x: number[]): number {
    let sum = this.bias;
    for (let i = 0; i < this.weights.length; i++) {
      sum += this.weights[i] * (x[i] || 0);
    }
    return sum;
  }

  /**
   * Predicts probability P(Y = 1 | x) for a single example.
   */
  public predictSingle(x: number[]): number {
    return L2LogisticRegression.sigmoid(this.computeLogit(x));
  }

  /**
   * Predicts probability array for batch of examples.
   */
  public predictProbability(X: number[][]): number[] {
    return X.map((x) => this.predictSingle(x));
  }

  /**
   * Binary classification prediction based on threshold.
   */
  public predict(X: number[][], threshold: number = 0.5): number[] {
    return this.predictProbability(X).map((p) => (p >= threshold ? 1 : 0));
  }

  /**
   * Fits the logistic regression model using L2-regularized Mini-Batch Gradient Descent.
   */
  public train(X: number[][], y: number[], options?: TrainingOptions): { epochsCompleted: number; finalLoss: number } {
    const lr = options?.learningRate ?? 0.05;
    const lambda = options?.l2Lambda ?? 0.01;
    const maxEpochs = options?.maxEpochs ?? 200;
    const tol = options?.tolerance ?? 1e-5;
    const batchSize = Math.min(X.length, options?.batchSize ?? 32);

    const nSamples = X.length;
    const nFeatures = this.featureNames.length;

    // Xavier/He-like small random initialization
    this.weights = new Array(nFeatures).fill(0).map(() => (Math.random() - 0.5) * 0.01);
    this.bias = 0;

    let previousLoss = Infinity;
    let epochsCompleted = 0;

    for (let epoch = 0; epoch < maxEpochs; epoch++) {
      epochsCompleted++;

      // Create random batch indices
      const indices = Array.from({ length: nSamples }, (_, i) => i);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }

      for (let start = 0; start < nSamples; start += batchSize) {
        const batchIdx = indices.slice(start, start + batchSize);
        const bSize = batchIdx.length;

        const gradW = new Array(nFeatures).fill(0);
        let gradB = 0;

        for (const idx of batchIdx) {
          const xi = X[idx];
          const yi = y[idx];
          const pi = this.predictSingle(xi);
          const error = pi - yi;

          for (let f = 0; f < nFeatures; f++) {
            gradW[f] += error * (xi[f] || 0);
          }
          gradB += error;
        }

        // Apply gradient step with L2 penalty on weights (bias is unregularized)
        for (let f = 0; f < nFeatures; f++) {
          const l2Penalty = lambda * this.weights[f];
          this.weights[f] -= lr * (gradW[f] / bSize + l2Penalty);
        }
        this.bias -= lr * (gradB / bSize);
      }

      // Check convergence via overall epoch loss
      const currentLoss = this.computeLoss(X, y, lambda);
      if (Math.abs(previousLoss - currentLoss) < tol) {
        break;
      }
      previousLoss = currentLoss;
    }

    return { epochsCompleted, finalLoss: previousLoss };
  }

  /**
   * Computes Cross-Entropy loss + L2 regularization penalty.
   */
  public computeLoss(X: number[][], y: number[], lambda: number = 0.01): number {
    const N = X.length;
    if (N === 0) return 0;

    let bce = 0;
    const eps = 1e-12;

    for (let i = 0; i < N; i++) {
      const p = Math.min(1.0 - eps, Math.max(eps, this.predictSingle(X[i])));
      bce -= y[i] * Math.log(p) + (1.0 - y[i]) * Math.log(1.0 - p);
    }
    bce /= N;

    // L2 regularization term
    let l2Sum = 0;
    for (const w of this.weights) {
      l2Sum += w * w;
    }
    const l2Term = (lambda / (2 * N)) * l2Sum;

    return bce + l2Term;
  }

  /**
   * Computes rigorous evaluation metrics on a test dataset.
   */
  public evaluate(X: number[][], y: number[]): ModelMetrics {
    const N = X.length;
    if (N === 0) {
      return { logLoss: 0, accuracy: 0, aucRoc: 0.5, brierScore: 0, sampleCount: 0, positiveRate: 0 };
    }

    const probabilities = this.predictProbability(X);
    let correct = 0;
    let bce = 0;
    let brierSum = 0;
    let positiveCount = 0;
    const eps = 1e-12;

    for (let i = 0; i < N; i++) {
      const p = Math.min(1.0 - eps, Math.max(eps, probabilities[i]));
      const predLabel = p >= 0.5 ? 1 : 0;
      if (predLabel === y[i]) correct++;
      if (y[i] === 1) positiveCount++;

      bce -= y[i] * Math.log(p) + (1.0 - y[i]) * Math.log(1.0 - p);
      brierSum += Math.pow(p - y[i], 2);
    }

    // AUC-ROC computation via Mann-Whitney U test / rank-sum
    const aucRoc = this.calculateAucRoc(probabilities, y);

    return {
      logLoss: Number((bce / N).toFixed(4)),
      accuracy: Number((correct / N).toFixed(4)),
      aucRoc: Number(aucRoc.toFixed(4)),
      brierScore: Number((brierSum / N).toFixed(4)),
      sampleCount: N,
      positiveRate: Number((positiveCount / N).toFixed(4)),
    };
  }

  /**
   * Computes AUC-ROC using rank order statistic.
   */
  private calculateAucRoc(scores: number[], labels: number[]): number {
    const n = scores.length;
    const items = scores.map((score, idx) => ({ score, label: labels[idx] }));
    items.sort((a, b) => a.score - b.score);

    let nPos = 0;
    let nNeg = 0;
    for (let i = 0; i < n; i++) {
      if (items[i].label === 1) nPos++;
      else nNeg++;
    }

    if (nPos === 0 || nNeg === 0) return 0.5;

    // Handle ties using average ranks
    let rankSumPos = 0;
    let i = 0;
    while (i < n) {
      let j = i;
      while (j < n && items[j].score === items[i].score) {
        j++;
      }
      const avgRank = (i + 1 + j) / 2.0;
      for (let k = i; k < j; k++) {
        if (items[k].label === 1) {
          rankSumPos += avgRank;
        }
      }
      i = j;
    }

    const u = rankSumPos - (nPos * (nPos + 1)) / 2.0;
    return u / (nPos * nNeg);
  }

  public getWeights(): Record<string, number> {
    const result: Record<string, number> = {};
    for (let i = 0; i < this.featureNames.length; i++) {
      result[this.featureNames[i]] = Number(this.weights[i].toFixed(4));
    }
    return result;
  }

  public getBias(): number {
    return Number(this.bias.toFixed(4));
  }

  public save(): SerializedModel {
    return {
      featureNames: [...this.featureNames],
      weights: [...this.weights],
      bias: this.bias,
      trainedAt: new Date().toISOString(),
    };
  }

  public static load(data: SerializedModel): L2LogisticRegression {
    const model = new L2LogisticRegression(data.featureNames);
    model.weights = [...data.weights];
    model.bias = data.bias;
    return model;
  }
}
