# Frontend - Backend API Contract (Phase 2)

This document formalizes the exact API contract implemented across the backend (`Ai adaptive exam preparation system`) and consumed by the frontend (`Ai adaptive exam preparation system_frontend`).

---

## 1. Chunked Adaptive Practice Sessions

### 1.1 Submit Chunk Answers
- **Endpoint:** `POST /api/v1/practice-sessions/:id/submit-chunk`
- **Auth:** Bearer JWT (`student` role, session owner)
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "answers": [
    {
      "questionId": "65b...",
      "selectedAnswer": "B",
      "writtenAnswer": "O(N log N)",
      "timeTaken": 18.4,
      "flagged": false
    }
  ]
}
```
- **Response `200 OK`:**
```json
{
  "status": "success",
  "data": {
    "sessionId": "65b...",
    "chunkSequence": 2,
    "completed": false,
    "nextChunk": [
      {
        "_id": "65c...",
        "content": "What is the amortized complexity...",
        "options": [...],
        "type": "multiple_choice",
        "difficulty": "medium",
        "topicId": "65a..."
      }
    ],
    "remainingCount": 15,
    "gradedItems": [
      {
        "questionId": "65b...",
        "isCorrect": true,
        "score": 1,
        "isGuess": false,
        "explanation": "QuickSort achieves O(N log N)..."
      }
    ]
  }
}
```
- **Error Responses:**
  - `400 Bad Request`: Validation failure (empty answers, missing questionId).
  - `403 Forbidden`: IDOR protection (session owned by another student).
  - `409 Conflict`: Concurrent submit detected (contains `{ error: "CONCURRENT_CHUNK_SUBMIT", retryable: true, currentSequence: N }`). Frontend client automatically performs exponential backoff retry.

---

### 1.2 Session Pedagogical Summary
- **Endpoint:** `GET /api/v1/practice-sessions/:id/summary`
- **Auth:** Bearer JWT (`student` owner or `lecturer`/`admin`)
- **Response `200 OK`:**
```json
{
  "status": "success",
  "data": {
    "sessionId": "65b...",
    "totalQuestions": 20,
    "correctCount": 15,
    "accuracy": 0.75,
    "totalTimeSpent": 480,
    "topicsImproved": [
      {
        "topicId": "65a...",
        "topicName": "Binary Search Trees",
        "startElo": 1020,
        "currentElo": 1058,
        "delta": 38
      }
    ],
    "weakTopics": [
      {
        "topicId": "65a...",
        "topicName": "Dynamic Programming",
        "elo": 960
      }
    ],
    "feedback": "Strong command shown on Tree traversals. Allocate additional practice toward sub-problem memoization in Dynamic Programming.",
    "diagnosticTakeaway": "75% accuracy indicates you are operating precisely in your optimal learning zone."
  }
}
```

---

### 1.3 Adaptive Selection Decision Log (Audit Trail)
- **Endpoint:** `GET /api/v1/practice-sessions/:id/decision-log`
- **Auth:** Bearer JWT (`student` owner or `lecturer`/`admin`)
- **Response `200 OK`:**
```json
{
  "status": "success",
  "data": {
    "sessionId": "65b...",
    "strategy": "advanced_adaptive",
    "totalDecisions": 20,
    "bucketBreakdown": {
      "optimal": 14,
      "above": 2,
      "explore": 1,
      "confidence_builder": 2,
      "leitner_review": 1
    },
    "auditHighlights": {
      "confidenceBuildersTriggered": 2,
      "rotationGuardInterventions": 3,
      "streakBreaks": 1
    },
    "decisions": [
      {
        "step": 1,
        "questionId": "65c...",
        "questionText": "What is the time complexity of...",
        "topicId": "65a...",
        "topicName": "Data Structures",
        "studentElo": 1010,
        "targetElo": 1035,
        "questionElo": 1040,
        "bucket": "optimal",
        "flags": ["target_match", "streak_zero"],
        "reason": "Optimal difficulty match targeting 70% expected success in student ZPD."
      }
    ]
  }
}
```

---

## 2. LLM Grounded Tutor Layer

### 2.1 Contextual Adaptive Explanation
- **Endpoint:** `POST /api/v1/tutor/explain`
- **Auth:** Bearer JWT (`student`)
- **Request Body:**
```json
{
  "questionId": "65c...",
  "studentAnswer": "O(N^2)",
  "level": "simpler"
}
```
*Levels supported:* `"simpler"` | `"steps"` | `"similar_question"`
- **Response `200 OK`:**
```json
{
  "status": "success",
  "data": {
    "explanation": "Think of binary search like opening a dictionary in the middle...",
    "keyTakeaway": "Binary search halves the search space each step.",
    "steps": [
      "1. Find middle index",
      "2. Compare target with middle",
      "3. Eliminate half the search space"
    ],
    "misconceptionAnalysis": "You selected O(N^2) which represents a nested loop scan, not a divide-and-conquer approach.",
    "dailyQuotaRemaining": 47,
    "cached": false
  }
}
```

### 2.2 Quick Mistake Tip
- **Endpoint:** `GET /api/v1/tutor/mistake-tip?questionId=65c...&studentAnswer=O(N^2)`
- **Auth:** Bearer JWT (`student`)
- **Response `200 OK`:**
```json
{
  "status": "success",
  "data": {
    "tip": "Remember: repeatedly dividing an array of size N by 2 takes logarithmic time O(log N), not quadratic O(N^2)."
  }
}
```

---

## 3. Student Dashboard & Engagement Endpoints

### 3.1 Daily Study Plan
- **Endpoint:** `GET /api/v1/study-plans/daily`
- **Auth:** Bearer JWT (`student`)
- **Response `200 OK`:**
```json
{
  "status": "success",
  "data": {
    "date": "2026-11-07",
    "recommendedFocusTopic": {
      "topicId": "65a...",
      "topicName": "Graph Algorithms",
      "currentElo": 940,
      "priority": "HIGH"
    },
    "dueFlashcardsCount": 8,
    "recommendedSittingDurationMinutes": 20,
    "examCountdown": {
      "daysRemaining": 14,
      "examDate": "2026-11-21"
    }
  }
}
```

### 3.2 Target Score Tracker
- **Endpoint:** `GET /api/v1/students/target-progress`
- **Auth:** Bearer JWT (`student`)
- **Response `200 OK`:**
```json
{
  "status": "success",
  "data": {
    "targetScore": 85,
    "currentEstimatedScore": 72.4,
    "marksRemaining": 12.6,
    "historicalTrend": [
      { "date": "2026-11-01", "estimatedScore": 64.0 },
      { "date": "2026-11-07", "estimatedScore": 72.4 }
    ],
    "onTrack": true
  }
}
```
- **Update Target:** `PUT /api/v1/students/target-score`
- **Body:** `{ "targetScore": 90 }`

### 3.3 Active Streaks & Milestones
- **Endpoint:** `GET /api/v1/students/streak-and-milestones`
- **Auth:** Bearer JWT (`student`)
- **Response `200 OK`:**
```json
{
  "status": "success",
  "data": {
    "currentStreakDays": 5,
    "longestStreakDays": 12,
    "badges": [
      { "id": "first_mastery", "name": "Topic Master", "unlocked": true, "unlockedAt": "2026-11-02" },
      { "id": "streak_7", "name": "Weekly Warrior", "unlocked": false, "progress": 5, "total": 7 },
      { "id": "hundred_questions", "name": "Centurion", "unlocked": true, "unlockedAt": "2026-11-05" }
    ]
  }
}
```

