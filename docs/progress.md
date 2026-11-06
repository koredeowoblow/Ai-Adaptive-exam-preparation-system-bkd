# Project Progress & Audit Trail

AI-based adaptive exam preparation system (LASUSTECH B.Eng. Computer Engineering).

---

## Milestone 0 (M0): Pilot Follow-ups & Engine Calibration

### What was done
1. **Clock Injection Audit & Enhancement**:
   - Confirmed domain clock injection (`IClock`, `SimulatedClock`, `SystemClock`) in `PracticeService` and `ScoreService`.
   - Injected clock support into `ReviewDeckService` (`setClock(simClock)` with production guard) so that Leitner review intervals are evaluated against simulated domain time rather than real wall-clock time.
   - Added decision log tracking for Leitner reviews: `leitnerReviewItemsServed` per arm via `AdaptiveDecisionLog.countDocuments({ strategy: arm, bucket: 'leitner_review' })`.

2. **Learning Model Formulation**:
   - Implemented and verified all three latent learning gain models in `src/simulation/math.ts`:
     - Model A: `INDEPENDENT_DIFFICULTY` ($\Delta\theta = \eta \cdot \text{multiplier}$, constant learning per item).
     - Model B: `PEAK_50_PERCENT` ($\Delta\theta = 4\eta P(1-P) \cdot \text{multiplier}$, inverted-U curve peaking at $P=0.50$).
     - Model C: `ZONE_PROXIMAL_DEV` ($\Delta\theta = \eta \cdot \exp(-0.5 \cdot ((P - 0.70)/0.20)^2) \cdot \text{multiplier}$, Gaussian window centered at $70\%$ target success).

3. **Guessing Floor Parameterization**:
   - Parameterized 2PL IRT response probability in `src/simulation/math.ts`:
     $$P(\text{correct}) = c + \frac{1 - c}{1 + 10^{-a(\theta - b)/400}}$$
   - Configured $c = 0.25$ for 4-option MCQs as the primary setting, with $c = 0.0$ configured for robustness checks.

4. **Mastery Threshold & Budget Calibration (Random Arm 20% to 60%)**:
   - Fixed student item budget at 200 items across 10 sessions (20 items/session, 4 chunks of 5 items).
   - Calibrated empirical mastery thresholds per learning model:
     - `INDEPENDENT_DIFFICULTY`: threshold $\theta = 1100$ $\implies$ Random arm completion = **50.0%**.
     - `PEAK_50_PERCENT`: threshold $\theta = 1100$ $\implies$ Random arm completion = **25.0%**.
     - `ZONE_PROXIMAL_DEV`: threshold $\theta = 1040$ $\implies$ Random arm completion = **25.0%**.
   - All calibrated Random arm completion fractions land strictly within the required $20\%$ to $60\%$ range.

5. **Headline Metric Upgrade (Survival Analysis & RMST)**:
   - Replaced "median items among completers" with Restricted Mean Survival Time (RMST) with right-censoring at $\tau = 200$ items:
     $$\text{RMST}(\tau) = \int_0^\tau S(t) \, dt$$
   - Implemented Kaplan-Meier product-limit estimator $S(t) = \prod_{t_i \le t} (1 - d_i / n_i)$ in `src/simulation/survival.ts`.
   - Implemented non-parametric 95% bootstrap confidence intervals (1,000 resamples) for latent ability gain $\Delta\theta$.

### Decisions Made
- Replaced completers-only median with RMST($\tau = 200$) across the entire cohort to eliminate survival conditioning bias.
- Retained living `MasteryRecord.eloRating` as the source of truth for living scoring, marking reconstructed historical snapshots as `reconstructed: true, isApproximate: true`.
- Zero new backend dependencies: survival analysis, PRNG (Mulberry32), and Box-Muller transforms implemented in pure TypeScript.

### Test Results
- Full test suite: **21 suites passed, 174 tests passed, 0 failed**.
- Test execution time: ~115 seconds in-band on MongoMemoryServer.
- Commit hash: `ac3bf5c`

---

## Milestone 2 (M2): Grounded LLM Tutor Layer with Fallback & Caching

### What was done
1. **Grounded Tutor Explanation Generation (`GroqProvider`)**:
   - Implemented `generateTutorExplanation` in `src/providers/groq.provider.ts` using Groq `llama-3.3-70b-versatile`.
   - Structured JSON output containing `explanation`, `keyTakeaway`, `steps`, and `mistakePatternTip`.
   - Mathematical calculation verification: automatically checks calculated values against stored ground truth and retries if deviation occurs.
   - Tailored academic level-pitching (100L through 500L engineering depth) and mode adaptation (`standard`, `simpler`, `steps`, `similar_question`).

2. **Async AI Worker & Queue Integration (`ai.job.ts`)**:
   - Added `tutorExplanation` case in BullMQ `aiQueue` worker with 15-second timeout guard.

3. **Multi-Tier Performance & Cost Control (`TutorService`)**:
   - Keyed Redis caching by `tutor:cache:{questionId}:{level}:{mode}` with 24-hour TTL (86,400s) to serve repeated identical requests at zero LLM cost.
   - Enforced per-student daily quota (default 50 requests/day) via atomic Redis counters `tutor:ratelimit:{studentId}:{YYYY-MM-DD}` returning 429 when exhausted.
   - Robust fallback: if LLM generation fails or times out (15,000ms), gracefully falls back to stored textbook explanation with `source: 'fallback'`.

4. **Privacy-Preserving Pedagogical Context**:
   - Sends strictly non-PII context: student academic level (e.g. 400), bottom 3 weak topics by Elo, and recent mistake themes.

5. **REST API Endpoints & Routes**:
   - `POST /api/v1/tutor/explain`: Generates or retrieves cached explanation grounded in question ground truth.
   - `GET /api/v1/tutor/mistake-tip`: Returns compact actionable feedback on recurring misconception patterns.

6. **Engine Hardening**:
   - Fixed recovery CAS race condition in `src/services/practice.service.ts` so concurrent retry callers correctly wait in polling loop and return identical question batches.

### Decisions Made
- Normalized academic level to numerical representation (`400L` -> `400`) for cross-student Redis cache hits at equivalent study stages.
- Ground truth immutability: LLM prompts are anchored to verified database correct answers to eliminate hallucinations.
- All tests execute on MongoMemoryServer with zero external network dependencies.

### Test Results
- Tutor service test suite: **5 passed, 0 failed**.
- Full test suite: **22 suites passed, 179 tests passed, 0 failed**.
- Commit hash: `1826545`
