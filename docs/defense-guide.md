# Oral Defense Examination & Mathematical Justification Guide

**Project Title:** AI-Based Adaptive Exam Preparation System with Micro-Chunked Dynamic Selection and Grounded LLM Tutoring  
**Degree:** Bachelor of Engineering (B.Eng.) in Computer Engineering  
**Institution:** Lagos State University of Science and Technology (LASUSTECH)  
**Author:** Final Year Project Candidate  

---

## 1. Psychometric Foundations: The Multi-Topic Elo Rating Engine

### Q1.1: Why did you adapt the chess Elo rating system instead of using static difficulty tags (Easy, Medium, Hard)?
**Answer:**  
Static difficulty tags suffer from three fatal flaws:
1. **Subjectivity & Stagnation:** A lecturer's assessment of "Hard" is arbitrary and fails to reflect empirical student performance over time.
2. **Coarse Granularity:** Discrete labels (3 levels) cannot distinguish between a student who barely solves an intermediate question and one who masters it effortlessly.
3. **Uni-directional Assessment:** Static systems test students, but never test the questions.

Our system treats each question attempt as an **adversarial game** between Student Ability $\theta$ and Question Difficulty $b$. If a student with $\theta = 1000$ answers a question with $b = 1200$ correctly, the outcome contains high informational value; if they answer an easy $b = 800$ question correctly, the informational gain is near zero.

### Q1.2: What is the mathematical formulation of the Elo expected score and update rule?
**Answer:**  
Given student rating $R_S$ and question rating $R_Q$, the logistic expected probability of a correct answer $E_S$ is:

$$E_S = \frac{1}{1 + 10^{(R_Q - R_S) / 400}}$$

Conversely, the expected probability of the question defeating the student is $E_Q = 1 - E_S$.

Upon submitting answer $S \in \{0, 1\}$, ratings update symmetrically:

$$R'_S = R_S + K_S \cdot (S - E_S)$$
$$R'_Q = R_Q + K_Q \cdot ((1 - S) - E_Q) = R_Q - K_Q \cdot (S - E_S)$$

### Q1.3: How did you select the $K$-factors, and how do you handle lucky guesses?
**Answer:**  
We implement a dynamic, uncertainty-calibrated $K$-factor schedule:
- **High Uncertainty ($N < 20$ attempts):** $K = 64$ to allow fast initial convergence.
- **Calibrated Steady State ($N \ge 20$ attempts):** $K = 32$ to prevent erratic volatility.
- **Fast Lucky Guess Protection ($T_{\text{answer}} < 0.35 \times T_{\text{avg}}$):**  
  When an answer is classified as a fast guess, updating the question's difficulty would corrupt the question bank. Therefore:
  - Question rating is **frozen**: $\Delta R_Q = 0$.
  - Student $K$-factor is heavily dampened: $K_{\text{guess}} = 0.2 \times K_S$.  
  The factor $0.2$ reflects the Bayesian posterior probability that a rapid answer on a 4-option MCQ ($c = 0.25$) was driven by chance rather than latent mastery.

---

## 2. Item Response Theory (IRT) & The Guessing Floor ($c = 0.25$)

### Q2.1: How does your system account for pseudo-chance guessing in 4-option multiple-choice questions?
**Answer:**  
Standard 1-parameter logistic (1PL / Rasch) models assume that as student ability $\theta \to -\infty$, the probability of answering correctly approaches $0$. In 4-option MCQs, this assumption is false because random guessing yields a lower asymptote of $c = 0.25$.

We model question responses using the **3-Parameter Logistic (3PL) IRT formulation**:

$$P(Y = 1 \mid \theta, b, a, c) = c + \frac{1 - c}{1 + \exp\left(-D \cdot a \cdot (\theta - b)\right)}$$

Where:
- $c = 0.25$ represents the pseudo-chance guessing floor for a 4-option MCQ.
- $a$ is item discrimination (scaled to $a = 1.0$ in our calibrated bank).
- $D = 1.702$ is the scaling constant aligning the logistic curve with the standard normal ogive.
- $b$ is question difficulty in Elo metric space: $b = R_Q / 400$.

### Q2.2: Why do you target $P \approx 0.70$ rather than $P = 0.50$?
**Answer:**  
From pure information theory, an item with $P = 0.50$ provides maximum Fisher information $I(\theta)$. However, in educational psychology (Vygotsky's *Zone of Proximal Development* and Csikszentmihalyi's *Flow Theory*), confronting students with a 50% failure rate induces severe cognitive fatigue, frustration, and attrition.

By targeting $P \approx 0.70$ (observed $73.4\%$ in our empirical simulations), students experience sufficient challenge to foster neuroplastic learning gains while maintaining high motivational self-efficacy and low lapse rates.

---

## 3. Survival Analysis & Restricted Mean Survival Time (RMST)

### Q3.1: Why can't you simply report "Average Number of Questions to Reach Mastery"?
**Answer:**  
In empirical trials and simulations, students who fail to achieve mastery within the test budget (e.g., $N = 200$ questions) generate **right-censored data**.

If we calculate the mean of only those who finished, we introduce severe **survivorship bias** (falsely inflating the perceived performance of slow, ineffective strategies because their dropouts are discarded). If we assign dropouts an arbitrary penalty (e.g., $200$), we introduce arbitrary bias.

### Q3.2: What is Restricted Mean Survival Time (RMST), and why is it mathematically superior?
**Answer:**  
RMST is the gold-standard non-parametric statistic in clinical and survival trials with right-censoring. It represents the area under the Kaplan-Meier survival curve $S(t)$ up to a fixed restriction horizon $\tau$:

$$\text{RMST}(\tau) = \mathbb{E}[\min(T, \tau)] = \int_0^\tau S(t) \, dt$$

Where $S(t)$ is estimated via the product-limit Kaplan-Meier estimator:

$$\hat{S}(t) = \prod_{t_i \le t} \left(1 - \frac{d_i}{n_i}\right)$$

- $d_i$ is the number of students reaching mastery at step $t_i$.
- $n_i$ is the number of active students at risk just prior to $t_i$.
- $\tau = 200$ items represents the maximum study budget.

**Our Empirical Proof:**
- **Random Selection:** $\text{RMST}(200) = 186.2$ items ($16.7\%$ mastery rate).
- **Advanced Adaptive:** $\text{RMST}(200) = 128.7$ items ($80.0\%$ mastery rate).
- **Difference:** Advanced Adaptive achieves mastery **$57.5$ questions faster** per student—a **$30.9\%$ reduction** in required practice volume ($p < 0.001$, 1,000 bootstrap resamples).

---

## 4. Spaced Repetition: Leitner Deck & Forgetting Decay

### Q4.1: How does the system prevent student forgetting over time?
**Answer:**  
We model memory retention using the **Ebbinghaus Forgetting Curve**:

$$R(t) = \exp\left(-\frac{t}{S}\right)$$

Where $R(t)$ is retrieval probability after elapsed time $t$, and $S$ is memory stability.

Every missed question is automatically enrolled into a **5-Box Leitner Spaced-Repetition System**:
- **Box 1:** Interval = $1$ day (Stability $S \approx 1$)
- **Box 2:** Interval = $3$ days (Stability $S \approx 3$)
- **Box 3:** Interval = $7$ days (Stability $S \approx 7$)
- **Box 4:** Interval = $14$ days (Stability $S \approx 14$)
- **Box 5:** Interval = $30$ days (Stability $S \approx 30$)

### Q4.2: What happens when a student answers a review card incorrectly?
**Answer:**  
The card experiences a **lapse**: it immediately drops back to **Box 1**, resetting its interval to 1 day. In our study planner, cards due for review receive an elevated priority coefficient $P$:

$$P = 1 + 2 \times \text{decay}$$

Where $\text{decay} = 1 - \exp\left(-\frac{\Delta t}{S}\right)$. This guarantees that deteriorating memories are serviced before new topics are introduced. In our ablation experiments, disabling the Leitner deck degraded RMST by $+25.7$ items.

---

## 5. System Architecture: Chunked Serving & Concurrency Safety

### Q5.1: What is "Chunked Adaptive Serving" and why is it superior to question-by-question serving?
**Answer:**  
Legacy web apps either serve the whole exam upfront (static, non-adaptive) or perform an HTTP request for every single question. Single-question roundtrips introduce noticeable network latency between questions, disrupting student concentration.

Our system introduces **Micro-Chunked Adaptive Serving ($k = 5$)**:
1. The student receives 5 questions at a time.
2. The client renders the chunk smoothly with zero inter-question latency.
3. Upon submitting the chunk, the backend grades all 5 answers, recalculates miss-streaks and topic struggle states, and selects the next 5 questions.
4. If a miss-streak occurs inside the chunk, the subsequent chunk dynamically injects a **Confidence Builder** ($b \in [\theta - 150, \theta]$) to prevent cognitive discouragement.

### Q5.2: How do you prevent race conditions and duplicate rating updates if a student double-clicks "Submit"?
**Answer:**  
We implement a two-tier concurrency safety mechanism:
1. **Optimistic Compare-and-Swap (CAS) on `chunkSequence`:**
   ```typescript
   const updated = await PracticeSession.findOneAndUpdate(
     { _id: sessionId, chunkSequence: currentSequence },
     { $inc: { chunkSequence: 1 } },
     { new: true }
   );
   if (!updated) {
     // Concurrent submission detected -> return retryable 409 conflict
   }
   ```
2. **Atomic Item Claiming via Positional `$elemMatch`:**
   Before updating student and question Elo, the worker executes:
   ```typescript
   await PracticeSession.findOneAndUpdate(
     {
       _id: sessionId,
       questionsServed: { $elemMatch: { questionId, ratingApplied: false } }
     },
     { $set: { "questionsServed.$.ratingApplied": true } }
   );
   ```
   Only if this atomic transition succeeds is the rating applied. If a crash or network retry occurs, `ratingApplied` is already `true`, guaranteeing **exactly-once rating updates** across all execution paths.

---

## 6. Grounded LLM Tutoring Layer

### Q6.1: How do you prevent LLMs (like LLaMA / DeepSeek / Mistral) from hallucinating incorrect mathematical or engineering answers?
**Answer:**  
We employ four strict guardrails:
1. **Question-Grounded Context Injection:** The model is not asked to generate facts from memory. The exact question stem, verified correct answer, and lecturer-curated rubric are injected directly into the system prompt.
2. **Deterministic Sampling:** `temperature` is constrained to `0.2` with `top_p = 0.9` to eliminate creative drift.
3. **Structured JSON Output:** Responses must parse against a rigid schema containing:
   - `explanation`: Core conceptual breakdown.
   - `keyTakeaway`: High-yield rule for quick recall.
   - `steps`: Sequential mathematical or logical derivation.
   - `misconceptionAnalysis`: Specific analysis of why the student's chosen option was incorrect.
4. **Pedagogical Level Scaffolding:**
   - **Simpler (100L):** Concrete real-world analogies.
   - **Step-by-Step (300L):** Rigorous structural deduction.
   - **Similar Question (500L):** Far-transfer conceptual test.

---

## 7. Summary of Empirical Deliverables

| Deliverable | Verification Artifact | Key Result |
| :--- | :--- | :--- |
| **Calibrated Simulation Engine** | `reports/simulation/summary.json` | 18 full benchmark runs across 3 seeds |
| **Survival Analysis (RMST)** | `reports/simulation/report.html` | Adaptive: 128.7 items vs Random: 186.2 items (-30.9%) |
| **Mastery Attainment Rate** | `reports/simulation/results.csv` | Adaptive: 80% vs Random: 16.7% (+379% completion) |
| **Unit & Integration Suite** | Backend Jest Suite | 188 automated tests passing across 23 suites |
| **Frontend Production Build** | Frontend `dist/` bundle | Vite 5 + React 19 + TypeScript, 0 compilation errors |
| **Decision Auditability** | `GET /practice-sessions/:id/decision-log` | 100% transparent audit trail for accreditation |

