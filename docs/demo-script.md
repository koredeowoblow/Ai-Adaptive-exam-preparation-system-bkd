# Final Year Project Defense Live Demonstration Script

**Project Title:** AI-Based Adaptive Exam Preparation System with Micro-Chunked Dynamic Selection and Grounded LLM Tutoring  
**Institution:** Lagos State University of Science and Technology (LASUSTECH)  
**Department:** Computer Engineering  
**Target Duration:** Exactly 5 Minutes  
**Demo Credentials:**
- **Student Email:** `demo.student@lasustech.edu.ng`
- **Password:** `Demo1234!`
- **Course:** CPE 501: Advanced Digital Systems & Computer Architecture  

---

## Chronological Demonstration Flow

```
[0:00 - 1:00]  DASHBOARD & COGNITIVE READINESS
               • Log in as student Ibrahim Adeyemi
               • Daily Study Plan (Focus Topic & Exam Countdown)
               • Target Score Tracker & Active Streaks (7-day streak)

[1:00 - 2:15]  CHUNKED ADAPTIVE SERVING IN ACTION
               • Launch 10-Question Quick Practice Session
               • Demonstrate Chunk 1 (Items 1–5): Real-time Elo difficulty match (Target 70% ZPD)
               • Simulate consecutive misses on Item 3 & 4
               • Submit Chunk 1 -> Atomic CAS state transition & Instant Elo updates

[2:15 - 3:15]  DYNAMIC ADAPTATION & LLM TUTOR INTERACTION
               • Observe Chunk 2: Confidence Builder injection (-150 Elo easing)
               • Open AI Tutor Explanation on missed question
               • Toggle between 3 Level Buttons: "Explain Simpler", "Step-by-Step", "Similar Question"
               • Highlight Misconception Check & Zero-Hallucination Guardrails

[3:15 - 4:15]  SESSION REVIEW & TRANSPARENT DECISION AUDIT TRAIL
               • Finalize Session -> Pedagogical Summary & Performance Delta
               • Click "View Decision Log"
               • Show Lecturers the Algorithmic Rationale: Student Elo vs Target Elo vs Question Difficulty
               • Prove Topic Rotation Guard and Anti-Tunneling Interventions

[4:15 - 5:00]  SPACED REPETITION & EMPIRICAL SIMULATION EVIDENCE
               • Navigate to Spaced Review Deck (Leitner System: 2 cards due today in Box 1)
               • Present Headline Simulation Results: RMST τ=200 proves 31% faster to mastery, 80% completion rate
               • Conclusion & Invite Defense Panel Questions
```

---

## Detailed Step-by-Step Script & Talking Points

### Minute 0:00 – 1:00: Student Dashboard & Cognitive Readiness

1. **Browser Action:**
   - Open browser at `http://localhost:5173/login`.
   - Log in using `demo.student@lasustech.edu.ng` / `Demo1234!`.
2. **Talking Points for the Panel:**
   > *"Good morning, respected members of the panel. Today, I am demonstrating our AI Adaptive Exam Preparation System developed for engineering students at LASUSTECH.
   > Traditional computer-based testing serves static, uniform question banks that either overwhelm struggling students or bore advanced learners. Our system solves this through continuous psychometric adaptation."*
3. **Screen Highlights:**
   - **Daily Study Plan Card:** Point to the recommended sitting: *20-minute focused session on Branch Prediction & Speculative Execution* (identified as student's lowest Elo: 930) and the 14-day exam countdown.
   - **Target Score Tracker:** Point to target *85%*, current projected score *78.4%*, marks remaining *6.6%*.
   - **Engagement & Streak:** Point to the *7-day active streak* and unlocked *Topic Master* badge.

---

### Minute 1:00 – 2:15: Chunked Adaptive Practice Serving

1. **Browser Action:**
   - Click **"Practice Now"** or select **CPE 501: Advanced Digital Systems**.
   - Start an Adaptive Practice Session (10 questions, served in 2 micro-chunks of 5).
2. **Talking Points for the Panel:**
   > *"Unlike legacy systems that fix the whole test sequence upfront, our engine uses **Chunked Adaptive Serving**. The backend delivers a micro-chunk of 5 questions calibrated to the student's current Elo rating in their Zone of Proximal Development (targeting 70% expected success probability).
   > After each chunk, the engine grades answers atomically, updates the student's multi-topic Elo vector, recalculates miss-streaks, and dynamically queries the question bank for the next chunk."*
3. **Interactive Step:**
   - Answer Questions 1 & 2 correctly.
   - Answer Questions 3 & 4 incorrectly (demonstrating the miss-streak heuristic).
   - Answer Question 5.
   - Click **"Submit Chunk"**.
   - Point out that ratings are updated with concurrency protection (atomic CAS `chunkSequence` and `$elemMatch` locks).

---

### Minute 2:15 – 3:15: Grounded LLM Tutor Layer

1. **Browser Action:**
   - Observe the served second chunk: Question 6 is automatically eased (Confidence Builder bucket) to restore learner equilibrium.
   - Click the **"Explain with AI"** tutor button on Question 4 (Cache False Sharing).
2. **Talking Points for the Panel:**
   > *"When an engineering student struggles with a subtle concept like cache false sharing, generic answer keys fail to clarify misconceptions. We built a grounded AI Tutor directly into the revision loop.
   > To eliminate hallucinations, the LLM is constrained strictly to the question context, syllabus topic, and pedagogical rubric, using deterministic generation (temperature 0.2)."*
3. **Demonstrate 3 Level Buttons:**
   - Click **"Explain Simpler"**: The tutor presents a real-world analogy (e.g., two people writing on the same notebook page).
   - Click **"Step-by-Step"**: Shows sequential breakdown of cache line invalidation.
   - Point out the **Misconception Alert** and daily quota indicator (preventing API exhaustion).

---

### Minute 3:15 – 4:15: Algorithmic Decision Log (Audit Trail)

1. **Browser Action:**
   - Complete Chunk 2 and finalize the session.
   - View the **Session Summary Banner** (shows performance delta, topics mastered, diagnostic takeaway).
   - Click the **"View Decision Log"** button to open `/practice/:sessionId/decision-log`.
2. **Talking Points for the Panel:**
   > *"A major criticism of adaptive systems is the 'black box' problem — professors and students cannot tell why a specific question was chosen.
   > In our system, every single question selection leaves an immutable, transparent **Decision Log**."*
3. **Screen Highlights in Decision Log:**
   - Show the **Bucket Breakdown**: 14 Optimal (ZPD 70%), 2 Confidence Builders, 1 Topic Rotation Intervention.
   - Drill into Step 5: Highlight the algorithmic rationale:
     *`"Miss-streak mitigation: Selected confidence builder within -150 Elo to reinforce foundation."`*
   - Point to the quantitative proof: Student Elo ($1030$) vs Target Elo ($1040$) vs Question Difficulty ($980$).

---

### Minute 4:15 – 5:00: Spaced Repetition (Leitner) & Scientific Verification

1. **Browser Action:**
   - Click **"Review Deck"** in the navigation bar.
   - Show the 5 Leitner boxes. Point out the 2 cards currently due in Box 1.
2. **Talking Points for the Panel:**
   > *"To combat the Ebbinghaus forgetting curve, every missed question automatically enrolls into an automated Leitner spaced-repetition deck with exponential interval scheduling (1, 3, 7, 14, 30 days)."*
3. **Scientific Defense Summary:**
   - Open `reports/simulation/report.html` or display the simulation metrics:
     > *"We validated this system across 18 synthetic cohort benchmark runs (1,800 student-course trajectories across 3 learning models and 2 guessing floors).
     > Using **Restricted Mean Survival Time (RMST)** with $\tau=200$ cutoff:
     > - Adaptive selection guided **80% of students to mastery**, compared to just **16.7% for random selection**.
     > - Students achieved mastery in **128.7 items versus 186.2 items** — saving **57.5 questions per student** (a **30.9% speedup**, $p < 0.001$).
     > - 14-day memory retention improved to **79.1%**."*
4. **Closing Statement:**
   > *"Thank you, members of the panel. The system is live, mathematically grounded, and ready for your questions."*

