# AI Adaptive Exam Preparation System - Score Prediction Model
**Institution:** Lagos State University of Science and Technology (LASUSTECH)  
**Department:** Computer Engineering (B.Eng.)  
**Document Purpose:** Mathematical specification and defense guide for the adaptive scoring engine.

---

## 1. Overview and Core Philosophy

In traditional Computer-Based Testing (CBT), a student's score is simply raw percentage accuracy:
$$\text{Score}_{\text{raw}} = \frac{\text{Questions Correct}}{\text{Total Questions}} \times 100$$

### Why Raw Accuracy is Inadequate for Adaptive Systems
In an adaptive testing environment, questions are chosen dynamically according to student ability. A strong student who is continuously served high-difficulty questions (e.g. 1500 Elo) and scores 70% has demonstrated vastly superior competency compared to a struggling student who is served easy questions (e.g. 700 Elo) and scores 70%.

Therefore, our system separates **learning adaptation** from **exam score prediction**:
1. **The Question Difficulty vs. Student Ability Logistic Function (Item Response / Elo)** models true latent competency.
2. **Syllabus Coverage & Weighting** guarantees that the prediction matches the institution's official course outline.
3. **Confidence Interval Estimation** transparently reflects data sufficiency rather than misleading students with a false sense of precision.

---

## 2. Mathematical Formulation

### 2.1 Topic-Level Expected Probability of Correctness
For every syllabus topic $t$ in a course $C$, the student's probability of correctly answering a representative exam question is given by the logistic Bradley-Terry / Elo expectation formula:

$$P_t(\text{correct}) = \frac{1}{1 + 10^{\frac{\text{refElo}_C - \text{studentElo}_t}{400}}}$$

Where:
- $\text{refElo}_C$: The **Course Reference Elo**, defined as the median Elo difficulty of all validated questions in that course's question bank (fallback: $1000$).
- $\text{studentElo}_t$: The student's calibrated mastery rating for topic $t$.
- $400$: The standard logistic scale factor. A $+400$ point advantage over reference difficulty yields a $\approx 91\%$ predicted success rate; an equal rating ($1000$ vs $1000$) yields exactly $50\%$.

### 2.2 Unattempted Topics (Prior Distribution)
If a student has never attempted a topic, the system applies an uninformative prior:
- $\text{studentElo}_t = 1000$ (Prior Elo)
- $\text{Confidence}_t = 0.0 \implies \text{Uncertainty}_t = 1.0$
- $P_t(\text{correct}) = 0.50$ (50% baseline assumption before evidence is observed).

### 2.3 Syllabus Topic Weighting
Each topic has a syllabus weight $w_t \in (0, 1]$ such that $\sum_{t \in C} w_t = 1.0$.
- **Default:** Equal distribution across all $N$ topics in the course:
  $$w_t = \frac{1}{N}$$
- **Config Override:** Departments can specify exact syllabus weights in `src/config/examScore.config.ts`, which are auto-normalized to $1.0$.

### 2.4 Subject Predicted Exam Score
The overall predicted score for subject $C$ is the weighted sum of predicted topic probabilities:

$$\text{PredictedSubjectScore} = \left( \sum_{t=1}^{N} w_t \cdot P_t(\text{correct}) \right) \times 100$$

This score is strictly clamped between $0.0$ and $100.0$.

---

## 3. Dynamic Adjustments: Difficulty, Recency & Proctor Integrity

To prevent stale data or anomalous attempts from skewing the final score, the effective topic Elo is adjusted:

$$\text{effectiveStudentElo}_t = \text{baseStudentElo}_t + \Delta \text{Elo}_{\text{adjusted}}$$

Where $\Delta \text{Elo}_{\text{adjusted}}$ incorporates:

### 3.1 Continuous Exponential Recency Decay
Older attempts carry less predictive weight regarding current readiness. Each attempt $i$ from $\Delta t_i$ days ago has a temporal decay factor:
$$\text{recencyWeight}_i = e^{-\lambda \cdot \Delta t_i}, \quad \text{where } \lambda = \frac{\ln(2)}{\text{halfLifeDays}}$$
*(Default half-life: 21 days).*

### 3.2 Anti-Cheat / Proctor Trust Weighting
If a session is flagged for academic integrity violations (rapid answering, tab switching, clipboard paste) such that $\text{trustScore} < 80$, the session is classified as low-trust.
- Both the attempt's sample weight in the denominator AND its contribution in the difficulty adjustment numerator are discounted by $\text{lowTrustMultiplier}$ ($0.5$):
  $$w_i = e^{-\lambda \cdot \Delta t_i} \times (\text{trustScore}_i < 80 \ ? \ 0.5 : 1.0)$$
  $$\text{difficultyDelta}_i = (\text{questionElo}_i - \text{refElo}) \times (\text{isCorrect}_i \ ? \ +1 : -1) \times (\text{trustScore}_i < 80 \ ? \ 0.5 : 1.0)$$
This ensures that compromised attempts cannot dominate the student's historical ability estimate.

### 3.3 Difficulty Sensitivity
Answering questions harder than the course standard ($\text{questionElo} > \text{refElo}$) adds positive performance credit; missing questions below standard penalizes performance:
$$\Delta \text{Elo}_{\text{adjusted}} = \left( \frac{\sum_i w_i \cdot \text{difficultyDelta}_i}{\sum_i w_i} \right) \times \text{difficultyAdjustmentWeight}$$
*(Clamped to $\pm 150$ Elo points to preserve stability).*

---

## 4. Confidence Interval & Data Sufficiency Gate

Rather than a single speculative number, the engine provides a confidence range:
$$[\max(0, \text{PredictedScore} - \text{Margin}), \quad \min(100, \text{PredictedScore} + \text{Margin})]$$

### 4.1 Syllabus Coverage & Minimum Attempt Gate
A topic is only counted as "attempted" toward syllabus coverage if the student has answered at least $\text{minAttemptsPerCountedTopic}$ ($3$ questions) in that topic.
The required number of distinct qualifying topics is:
$$\text{RequiredTopics} = \min\left(N, \ \max(\lceil 0.25 \times N \rceil, \ 2)\right)$$

If $\text{CountedTopics} < \text{RequiredTopics}$, or if total questions across the course $< 5$:
The system returns status `INSUFFICIENT_DATA` and sets `predictedScore = null`, refusing to produce an unfounded prediction.

### 4.2 Margin of Error Formula & Strict Cap
As student practice increases and syllabus coverage nears $100\%$, the uncertainty narrows toward the irreducible minimum margin ($\pm 3.5$ marks):
$$\text{Margin} = \text{baseMinMargin} + (\text{baseMaxMargin} - \text{baseMinMargin}) \times \bar{U} \times \left(1 + 0.5 \cdot \frac{1 - C}{C}\right)$$
Where $\bar{U} = \sum w_t \cdot (1 - \text{confidence}_t)$.
The margin is strictly capped at $\text{maxAllowedMargin} = \pm 25$ marks, and all interval bounds are strictly clamped to $[0, 100]$.

---

## 5. Official LASUSTECH Grading Scale (NUC 6-Band Standard)

Scores are mapped into LASUSTECH's official degree classification:

| Score Range (%) | Grade Letter | Grade Point | Academic Classification |
| :---: | :---: | :---: | :---: |
| **70.00 – 100.00** | **A** | **5.00** | Excellent (First Class trajectory) |
| **60.00 – 69.99** | **B** | **4.00** | Very Good (Second Class Upper) |
| **50.00 – 59.99** | **C** | **3.00** | Good (Second Class Lower) |
| **45.00 – 49.99** | **D** | **2.00** | Fair (Third Class) |
| **40.00 – 44.99** | **E** | **1.00** | Pass |
| **0.00 – 39.99** | **F** | **0.00** | Fail |

---

## 6. Limitations of the Model

1. **Uncalibrated Empirical Validation:** The predicted score is an item-response logistic estimate derived from question difficulty ratings and practice sessions. It has not yet been correlated against empirical, high-stakes final semester exam marks from real student cohorts. Full empirical validation requires collecting end-of-semester results across LASUSTECH student cohorts.
2. **Heuristic Confidence Margin Floor:** The minimum margin floor ($\pm 3.5$ marks) is an engineered heuristic reflecting natural day-to-day variance and test-retest fluctuation in real examination conditions, rather than a theoretical zero-variance estimate.
3. **Median Question Elo as Reference Standard:** The course standard ($\text{refElo}$) relies on the median difficulty of items in the course question bank. If the bank is skewed toward overly easy or overly difficult questions, the baseline reference standard will shift accordingly. Ongoing question exposure calibration (updating question Elo from student outcomes) is required to maintain accuracy.

---

## 7. Defense Prep: Questions & Explanations for Panel / Supervisor

**Q1: Why use Elo/logistic prediction rather than just average session percentage?**  
*Answer:* In adaptive testing, question difficulty fluctuates. Raw percentage treats a student scoring 70% on beginner questions the same as a student scoring 70% on university-level synthesis questions. The logistic model explicitly calibrates student ability against question difficulty.

**Q2: How does the system handle topics a student hasn't practiced yet?**  
*Answer:* Unattempted topics use the prior distribution (Elo 1000 with 0% confidence). If coverage across the syllabus is below $\max(25\%, 2 \text{ distinct topics})$, or if topics have fewer than 3 attempts, the system deliberately refuses to emit a score, reporting `INSUFFICIENT_DATA`. This prevents false confidence before a student has explored the syllabus.

**Q3: How does the proctoring/anti-cheat system interact with scoring?**  
*Answer:* Sessions with suspicious events (trust score $< 80$) have their weights halved ($50\%$ discount) in both the numerator and denominator of the difficulty adjustment model, protecting the score prediction from being artificially inflated by compromised attempts.

**Q4: Where are scores stored for progress tracking?**  
*Answer:* A dedicated `ScoreSnapshot` collection stores persistent, timestamped records indexed uniquely on `sessionId`. Snapshots are generated idempotently only after all questions (including subjective AI-graded theory) have reached `completed` status.
