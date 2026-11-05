# API Specification: Chunked Adaptive Practice & Answer Submission

This document defines the REST API contract for starting adaptive practice sessions and submitting chunked answers in the AI-Based Adaptive Exam Preparation System.

---

## 1. Start Session

Initializes a new practice, mock, or diagnostic sitting. For adaptive practice mode (`quick`), the system prepares the first question chunk (default 5 items) while tracking the requested session total.

- **Endpoint:** `POST /api/v1/practice-sessions/start`
- **Authentication:** Bearer JWT (Student role required)
- **Content-Type:** `application/json`

### Request Body (`StartSessionDTO`)

| Field | Type | Required | Description |
|---|---|---|---|
| `courseId` | `string` | **Yes** | Valid 24-character hexadecimal MongoDB ObjectId of the course. |
| `totalQuestions` | `number` | No | Desired total questions for the sitting (default: `10`). Clamped automatically by student level cap (e.g. 100L max 30). |
| `questionType` | `string` | No | Mix type: `'MIXED'` (default), `'OBJECTIVE_ONLY'`, or `'THEORY_ONLY'`. |
| `mode` | `string` | No | Sitting mode: `'quick'` (adaptive practice, default), `'mock'`, or `'diagnostic'`. |
| `strategy` | `string` | No | Selection engine strategy: `'advanced_adaptive'` (default), `'baseline_elo'`, or `'random'`. |
| `seed` | `string` | No | Seed string for reproducible simulations. **Security Contract:** Stripped by validation schema in production (`NODE_ENV === 'production'`); production sessions always generate a cryptographically random UUIDv4 server-side. |

#### Example Request

```json
{
  "courseId": "651a2b3c4d5e6f7a8b9c0d1e",
  "totalQuestions": 15,
  "questionType": "OBJECTIVE_ONLY",
  "mode": "quick",
  "strategy": "advanced_adaptive"
}
```

### Response (`201 Created`)

```json
{
  "status": "success",
  "data": {
    "session": {
      "_id": "673f10a2b3c4d5e6f7a8b901",
      "studentId": "650a1b2c3d4e5f6a7b8c9d0e",
      "courseId": {
        "_id": "651a2b3c4d5e6f7a8b9c0d1e",
        "title": "Data Structures & Algorithms",
        "code": "CPE 311"
      },
      "status": "active",
      "mode": "quick",
      "totalQuestions": 15,
      "questionsAnswered": 0,
      "chunkSequence": 0,
      "timeBudget": 900,
      "questionsServed": [
        {
          "submissionId": "batch_9a8b7c6d-1234-5678-9abc-def012345678",
          "questionId": {
            "_id": "652c3d4e5f6a7b8c9d0e1f2a",
            "topicId": "651b2c3d4e5f6a7b8c9d0e12",
            "type": "MULTIPLE_CHOICE",
            "questionText": "What is the worst-case time complexity of QuickSort?",
            "options": [
              { "key": "A", "text": "O(n log n)" },
              { "key": "B", "text": "O(n^2)" },
              { "key": "C", "text": "O(log n)" },
              { "key": "D", "text": "O(n)" }
            ],
            "eloRating": 1150
          },
          "topicId": "651b2c3d4e5f6a7b8c9d0e12",
          "difficulty": 1150,
          "gradingStatus": "PENDING"
        }
      ]
    },
    "clampedMessage": null,
    "nextQuestion": null
  }
}
```

> **Security & Integrity Note:** The returned session payload is strictly sanitized via `sanitizeSessionForClient`. Correct answers, model answers, rubrics, detailed explanations, anti-cheat audit logs, and internal random seeds are deleted before the payload leaves the server.

---

## 2. Submit Chunk Answers

Submits answers for all questions served in the current sitting chunk. Processes time signals, updates student topic ratings and Leitner review schedules, and dynamically serves the next chunk (or finalizes the session if all questions are completed).

- **Endpoint:** `POST /api/v1/practice-sessions/:id/submit-chunk`
- **Authentication:** Bearer JWT (Student owner)
- **Content-Type:** `application/json`

### Request Body (`SubmitBatchAnswersDTO`)

| Field | Type | Required | Description |
|---|---|---|---|
| `answers` | `array` | **Yes** | Array of answers for the current chunk (minimum 1 item). |
| `answers[].questionId` | `string` | **Yes** | Valid ObjectId matching an unanswered question currently served in the chunk. |
| `answers[].selectedAnswer` | `string` | No | Selected option key for MCQ (e.g. `'A'`, `'B'`). |
| `answers[].writtenAnswer` | `string` | No | Free-text response for theory or short-answer questions. |
| `answers[].timeTaken` | `number` | No | Time taken on this question in seconds ($0 \le \text{timeTaken} \le 7200$). Used for soft time-signal telemetry (`GUESS` / `STRUGGLE`). |
| `answers[].subPartAnswers` | `array` | No | Array of sub-part answers for multipart questions: `[{ partId, label, writtenAnswer }]`. |

#### Example Request

```json
{
  "answers": [
    {
      "questionId": "652c3d4e5f6a7b8c9d0e1f2a",
      "selectedAnswer": "B",
      "timeTaken": 24
    },
    {
      "questionId": "652c3d4e5f6a7b8c9d0e1f2b",
      "selectedAnswer": "A",
      "timeTaken": 1.2
    },
    {
      "questionId": "652c3d4e5f6a7b8c9d0e1f2c",
      "selectedAnswer": "C",
      "timeTaken": 95
    }
  ]
}
```

---

### Response: Next Chunk Served (`isCompleted: false`)

Returned when additional questions remain in the session (`remainingToServe > 0`).

```json
{
  "status": "success",
  "data": {
    "session": {
      "_id": "673f10a2b3c4d5e6f7a8b901",
      "status": "active",
      "totalQuestions": 15,
      "questionsAnswered": 5,
      "chunkSequence": 1
    },
    "nextQuestions": [
      {
        "submissionId": "batch_e2f1a3b4-5678-9abc-def0-123456789abc",
        "questionId": {
          "_id": "652c3d4e5f6a7b8c9d0e1f30",
          "topicId": "651b2c3d4e5f6a7b8c9d0e14",
          "type": "MULTIPLE_CHOICE",
          "questionText": "Which data structure is used for Breadth-First Search?",
          "options": [
            { "key": "A", "text": "Stack" },
            { "key": "B", "text": "Queue" },
            { "key": "C", "text": "Tree" },
            { "key": "D", "text": "Graph" }
          ],
          "eloRating": 980
        },
        "topicId": "651b2c3d4e5f6a7b8c9d0e14",
        "difficulty": 980,
        "gradingStatus": "PENDING",
        "adaptiveDecision": {
          "strategy": "advanced_adaptive",
          "bucket": "optimal",
          "targetElo": 1003,
          "reason": "Optimal 70% zone for topic 651b2c3d4e5f6a7b8c9d0e14"
        }
      }
    ],
    "isCompleted": false
  }
}
```

---

### Response: Session Finalized (`isCompleted: true`)

Returned when the final chunk has been submitted and all session questions are graded.

```json
{
  "status": "success",
  "data": {
    "session": {
      "_id": "673f10a2b3c4d5e6f7a8b901",
      "status": "completed",
      "totalQuestions": 15,
      "questionsAnswered": 15,
      "correctAnswers": 12,
      "score": 80.0,
      "trustScore": 1.0,
      "endedAt": "2026-11-05T16:15:00.000Z"
    },
    "nextQuestions": [],
    "isCompleted": true
  }
}
```

---

## 3. Error Responses & Hardening Guarantees

The endpoint enforces strict security and state transition constraints:

| Status Code | Error Message | Trigger Condition |
|---|---|---|
| **400 Bad Request** | `Answers array cannot be empty` | Submitted `answers` payload is empty or missing. |
| **400 Bad Request** | `Cannot submit answers to a completed session` | Session is no longer `active` (`completed`, `cancelled`, etc.). |
| **400 Bad Request** | `Current chunk has already been submitted` | All questions currently served have already recorded answers. |
| **400 Bad Request** | `Submitted answers must strictly match currently served unanswered questions in this chunk` | Submitting answers for questions not currently served or from previous chunks. |
| **400 Bad Request** | `Invalid timeTaken: must be a positive integer of seconds (max 7200s)` | Negative seconds or unrealistic duration exceeding 2 hours ($>7200\text{s}$). |
| **403 Forbidden** | `Forbidden` | Authenticated student ID does not match the session owner (`session.studentId`). |
| **404 Not Found** | `Session not found` | The `:id` does not match any existing practice session. |
| **409 Conflict** | `Concurrent chunk submission detected or chunk already processed` | Concurrent requests detected via atomic Compare-And-Swap (`chunkSequence`). |

