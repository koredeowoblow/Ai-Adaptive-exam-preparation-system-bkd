# Adaptive Question Selection Engine (Phase 1: Chunk A & Chunk B)
**Institution:** Lagos State University of Science and Technology (LASUSTECH)  
**Department:** Computer Engineering (B.Eng.)  
**Document Purpose:** Mathematical specification, architectural design, and defense guide for the adaptive question selection engine.

---

## 1. Psychometric Foundations: Elo as an Online Rasch (1PL IRT) Model

In Item Response Theory (IRT), the **Rasch Model** (One-Parameter Logistic / 1PL) defines the probability of a student with latent ability $\theta$ correctly answering an item with difficulty $b$ as:

$$P(\text{correct} \mid \theta, b) = \frac{1}{1 + e^{-(\theta - b)}} = \frac{1}{1 + 10^{\frac{b - \theta}{400 \cdot \ln(10) / 1.7}}} \approx \frac{1}{1 + 10^{\frac{Q_{\text{Elo}} - S_{\text{Elo}}}{400}}}$$

### Why Elo for Computer Engineering CBT?
Traditional offline IRT models (e.g., Bilog-MG, marginal maximum likelihood estimation) require gathering tens of thousands of student responses across a static exam before computing static difficulty values.
In contrast, our system utilizes the **Elo rating algorithm**, which acts as an **online, sequential stochastic gradient descent (SGD)** estimator of the Rasch parameters:
- $\theta_s \equiv S_{\text{Elo}}$ (Student Topic Mastery)
- $b_i \equiv Q_{\text{Elo}}$ (Question Difficulty)

Each time a student answers a question, both the student's estimated mastery and the question's calibrated difficulty update dynamically in real time without batch downtime.

---

## 2. The 70% Target Success Rate & Elo Calibration

### 2.1 Pedagogical Rationale: The Zone of Proximal Development
In educational psychology (Vygotsky's *Zone of Proximal Development* and Csíkszentmihályi's *Flow Theory*):
- A target success rate of **50%** causes frustration, cognitive fatigue, and discouragement.
- A target success rate of **90%+** leads to boredom and negligible knowledge gain.
- **70% Success Rate** is the psychometric sweet spot: questions are challenging enough to stimulate conceptual growth while maintaining confidence and engagement.

### 2.2 Derivation of the $-147$ Elo Offset
Using the Elo logistic formula:
$$P(\text{correct}) = \frac{1}{1 + 10^{\frac{Q_{\text{Elo}} - S_{\text{Elo}}}{400}}} = 0.70$$

Solving for $Q_{\text{Elo}} - S_{\text{Elo}}$:
$$1 + 10^{\frac{Q_{\text{Elo}} - S_{\text{Elo}}}{400}} = \frac{1}{0.70} \approx 1.42857$$
$$10^{\frac{Q_{\text{Elo}} - S_{\text{Elo}}}{400}} = 0.42857$$
$$\frac{Q_{\text{Elo}} - S_{\text{Elo}}}{400} = \log_{10}(0.42857) \approx -0.36798$$
$$Q_{\text{Elo}} - S_{\text{Elo}} = 400 \times (-0.36798) \approx -147.19$$
$$\mathbf{Q_{\text{target}} \approx S_{\text{Elo}} - 147}$$

To present a question that a student has a 70% chance of answering correctly, the engine targets a question whose Elo is **147 points below the student's current topic Elo**.

---

## 3. Exploration Strategy Buckets

To balance mastery reinforcement with discovery, question selection draws from three calibrated probability buckets:

| Bucket | Probability | Target Question Elo ($Q_{\text{target}}$) | Expected $P(\text{correct})$ | Pedagogical Purpose |
| :--- | :---: | :---: | :---: | :--- |
| **Optimal** | $70\%$ | $S_{\text{Elo}} - 147$ | **$70\%$** | Core adaptive learning in the Zone of Proximal Development. |
| **Above (Push)** | $20\%$ | $S_{\text{Elo}}$ | **$50\%$** | Pushes boundaries to test upper mastery and accelerate calibration. |
| **Explore** | $10\%$ | $S_{\text{Elo}} - 147 \pm 200$ | $45\% - 88\%$ | Broadens exploration to discover unexpected strengths or gaps. |

---

## 4. Topic Rotation Guard (Anti-Fatigue)

### 4.1 The Problem
In priority-based selection, if a student has an exceptionally weak topic, a naive algorithm will serve 10 consecutive questions from that same topic, inducing cognitive fatigue.

### 4.2 The Rule
The engine inspects the sequence of served questions within the active session:
- **Max Consecutive Limit:** No more than **3 questions in a row** may come from the same topic.
- When topic $T$ hits 3 consecutive questions, it is temporarily disqualified for the next selection, forcing rotation to the next highest-priority topic.

### 4.3 Relaxation Rule
If a course has only **1 topic** defined in its syllabus, or if all other topics have exhausted their unserved questions, the rotation guard automatically relaxes and allows continuation on topic $T$, logging the flag `'ROTATION_GUARD_RELAXED'`.

---

## 5. Miss-Streak Confidence Rebuilding

### 5.1 The Rule
If a student encounters a streak of consecutive incorrect answers:
$$\text{consecutiveMisses} \ge 2$$
The engine overrides normal bucket probabilities and selects a **Confidence-Builder** question:
$$Q_{\text{target}} = S_{\text{Elo}} - 300$$

### 5.2 Expected Outcome
At $Q_{\text{target}} = S_{\text{Elo}} - 300$:
$$P(\text{correct}) = \frac{1}{1 + 10^{\frac{-300}{400}}} = \frac{1}{1 + 10^{-0.75}} = \frac{1}{1 + 0.1778} \approx \mathbf{84.9\%}$$

The student is given an ~85% probability question to rebuild confidence and break discouragement spirals.
- **Session Cap:** Strictly capped at `maxConfidenceBuildersPerSession = 3` in `src/config/adaptive.config.ts` so sessions do not dilute academic rigor.

---

## 6. Chunked Adaptive Serving Architecture

### 6.1 The Intra-Session Adaptation Challenge
In a monolithic pre-generation architecture, all questions for a session are selected at session startup (`startSession`). Under that model, 0 responses exist when questions 2–10 are chosen, meaning miss streaks, topic fatigue, and struggle events *during* the session cannot alter question selection.

### 6.2 Chunked Serving Design
To achieve true dynamic adaptation within a sitting:
1. **Adaptive Sessions (`quick`, `diagnostic`):**
   - The engine serves questions in small chunks of size `chunkSize = 5` (configurable in `adaptive.config.ts`).
   - The student completes and submits the chunk via `POST /api/v1/practice-sessions/:id/submit-chunk`.
   - The engine grades MCQs immediately, analyzes time signals, updates student Elo, and inspects the live sitting's answer history (`session.questionsServed`).
   - If the student missed 2 consecutive items at the end of Chunk 1, `consecutiveMisses = 2` is detected live, and the first question of Chunk 2 is dynamically served as an 85% confidence-builder ($S_{\text{Elo}} - 300$).
   - Topic rotation history (`recentTopicHistory`) is preserved across chunk boundaries so a topic served 3 times at the tail of Chunk 1 cannot be served first in Chunk 2.
2. **Fixed Mode Sessions (`mock`, exam mode):**
   - Mock exams generate all questions upfront in a single fixed batch, simulating actual LASUSTECH computer-based exam conditions without mid-exam difficulty steering.
3. **Previous-Session Tail Fallback Window:**
   - If a student begins a brand-new session, the previous session's miss streak is only carried over if the previous session finished within `previousSessionWindowHours = 24` hours. Older sessions reset the miss streak to 0.

---

## 7. Soft Time Signals: Guess & Struggle Detection

### 7.1 Treating Client Time as a Soft Signal
Client-reported `timeTaken` cannot be treated as an absolute punitive metric because of client-side clock drift, browser tab switching, network transmission latency, or minor offline pauses. Therefore, the engine treats `timeTaken` strictly as an **informative soft signal** rather than a hard fraud determinant.

### 7.2 Question-Relative Guess Detection (MCQ Only)
A fixed 4-second cutoff misclassifies fast recall on short questions and misses guesses on 200-word reading passages. The engine calculates an item-specific threshold:
- **Empirical Baseline:** If `avgAnswerTime` exists and the item has sufficient clean observations (`nonGuessCount >= minNonGuessCount`, default 5), or if a historical `medianAnswerTime` is recorded:
  $\text{BaselineTime} = \text{avgAnswerTime} \quad (\text{if } \text{nonGuessCount} \ge 5) \quad \text{else } \text{medianAnswerTime}$
  $\text{Threshold}_{\text{guess}} = \max\left(2.0\text{s}, \, \text{BaselineTime} \times 0.25\right)$
- **Length Fallback:** If insufficient answer observations exist (< 5 non-guess submissions), the engine derives a fallback from prompt and options reading length:
  $\text{LengthFallback} = \frac{\text{CharCount}(\text{Prompt} + \text{Options}) \times 40\text{ms}}{1000}$
  $\text{Threshold}_{\text{guess}} = \max\left(2.0\text{s}, \, \text{LengthFallback} \times 0.25\right)$

If an answer is **incorrect** and submitted under this threshold:
- The answer is tagged with the `'GUESS'` flag.
- **K-Factor Dampening:** In the student's Elo update, $K_{\text{student}}$ is scaled down by `reducedEloKMultiplier = 0.2`. This prevents a wild, rushed guess from artificially crashing the student's mastery estimate.
- Fast *correct* answers are **never** flagged as guesses (preserving reward for sharp recall).
- Guess detection applies exclusively to Multiple Choice Questions (`MCQ_ONLY`).

### 7.3 Struggle Detection
When a student takes disproportionately long to answer:
$$\text{Threshold}_{\text{struggle}} = \max\left(60\text{s}, \, \text{ExpectedTime} \times 2.5\right)$$
Answers submitted beyond this threshold receive the `'STRUGGLE'` flag, indicating high cognitive friction on that topic concept.

---

## 8. Leitner Spaced Repetition Review Deck Integration

### 8.1 Spaced Repetition Interleaving
The system integrates an automated Leitner 5-box spaced repetition deck (`ReviewCard`).
When generating adaptive chunks:
- The engine checks for review cards whose `nextReviewDate \le \text{now}` for that student and course.
- Up to `quotaPerChunk = 1` due card is interleaved into each chunk.
- **No-Repeat Window Bypass:** Standard adaptive selection excludes questions answered in the last 3 sessions. However, due review cards **deliberately bypass** this exclusion. Spaced repetition explicitly requires re-testing material at scheduled intervals ($1\text{d} \to 3\text{d} \to 7\text{d} \to 14\text{d} \to 30\text{d}$) to halt Ebbinghaus forgetting curves.
- Bypassed cards are logged under bucket `'leitner_review'` with flag `'BYPASS_RECENT_EXCLUSION'`.

### 8.2 Dual-State Synchronization
When a student answers a review card item:
1. **Continuous Mastery Update:** The student's continuous topic Elo updates via the 1PL IRT Elo formula.
2. **Discrete Box Schedule Update:**
   - **Correct:** Card advances to $\min(5, \text{Box} + 1)$, and `nextReviewDate` expands according to the Leitner interval.
   - **Incorrect:** Card drops back to **Box 1** (`intervalDays = 1`, due immediately), `totalLapses` increments, and `consecutiveCorrect` resets to 0.

---

## 9. Exam Countdown Mode & Revision Mastery Decay

### 9.1 Target Date Resolution Hierarchy
The engine resolves the relevant exam date using a strict priority order:
1. `student.courseExamDates.get(courseId)` (course-specific exam timetable).
2. `student.nextExamDate` (fallback general semester exam date).
3. If no date is set or the date has already passed ($\Delta_{\text{days}} \le 0$), the engine defaults to standard **Learning Mode**.

### 9.2 Countdown Operational Phases

| Days Remaining ($\Delta$) | Phase | Selection Behavior |
| :--- | :--- | :--- |
| $\Delta > 14\text{ days}$ | **Learning Mode** | Standard 70% target, weakness + uncertainty priority. |
| $3 < \Delta \le 14\text{ days}$ | **Revision Mode** | Prioritizes high-weight syllabus topics exhibiting mastery decay. |
| $\Delta \le 3\text{ days}$ | **Mock Suggestion** | Surfaces recommendations to take timed full-length CBT mocks (not forced). |

### 9.3 Revision Priority Formula: Mastery Decay Modeling
In Revision Mode, topic selection is steered by syllabus weight and time since last practice:
$$\text{Priority}_i = W_i \times \left(1.0 + 2.0 \cdot \text{DecayFactor}_i\right) \times \left(\frac{2000 - S_{\text{Elo}, i}}{1000}\right)$$

Where:
- $W_i$: Syllabus topic weight from config (default $1/N$, or course-level overrides).
- $\text{DecayFactor}_i = 1 - e^{-\lambda \cdot t_{\text{days}}}$ with a 7-day half-life ($\lambda = \frac{\ln(2)}{7}$).
- If a topic has never been practiced, $\text{DecayFactor}_i = 1.0$.

Topics with heavy syllabus weight that have not been practiced recently are elevated to the front of revision sessions to prevent pre-exam memory decay. The coefficient `revisionDecayMultiplier = 2.0` scales the relative boost given to decayed topics ($1.0 + 2.0 \cdot \text{DecayFactor}$).

> [!NOTE] Modeling Assumptions
> The 7-day half-life for revision decay ($\lambda_{\text{rev}} = \frac{\ln(2)}{7}$) and the 21-day half-life for semester score decay ($\lambda_{\text{score}} = \frac{\ln(2)}{21}$) are explicitly configured modeling assumptions. They model the empirical contrast between rapid working-memory retrieval decay in the final 14-day pre-exam countdown sprint versus broader conceptual retention over a full university semester. Both parameters are isolated in `adaptive.config.ts` and `examScore.config.ts` for empirical calibration against future post-exam student validation data.

---

## 10. Defense Presentation Q&A

### Q1: "Why use chunked adaptive serving instead of serving one question at a time?"
> **Answer:** "Serving one question at a time incurs unnecessary network overhead and latency on every submission. Serving a monolithic batch of 10 or 20 questions upfront completely blinds the algorithm to intra-sitting performance (miss streaks, struggle, cognitive fatigue). Chunked serving (5 questions per chunk) strikes the optimal engineering balance: low network chattiness while giving the adaptive engine live feedback points to alter difficulty, build confidence, and prevent topic fatigue within the very same study sitting."

### Q2: "Why does the Leitner review card bypass the 3-session exclusion rule?"
> **Answer:** "The 3-session exclusion rule exists to prevent boring repetition of questions the student just practiced. However, spaced repetition relies on the Ebbinghaus forgetting curve: when a card is due for review, it *must* be served at that scheduled time to consolidate memory into long-term storage. Excluding it would defeat the mathematical schedule of the Leitner system. Thus, due review cards intentionally bypass the exclusion window while maintaining session-level uniqueness."

### Q3: "How do you defend against students manipulating time signals?"
> **Answer:** "Time is treated strictly as an informative soft signal, not a hard grading penalty. Guess detection only activates on *incorrect* answers submitted faster than 25% of the question's reading time, and its sole effect is reducing the Elo adjustment factor ($K$) so a careless misclick does not distort the student's mastery profile. Hard anti-cheat enforcement is handled separately by proctoring beacons."
