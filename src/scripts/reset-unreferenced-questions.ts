import dns from "dns";
dns.setServers(["8.8.8.8", "1.1.1.1"]);

import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { connectDatabase } from "../config/db";
import { Question } from "../models/question.model";
import { logger } from "../utils/logger";
import { isLocalOrDevDatabaseUri } from "./seed";

/**
 * Safely deletes unreferenced generated questions before a compact catalog re-seed,
 * preserving every Question document referenced by PracticeSessions, ReviewCards,
 * or AdaptiveDecisionLogs so student history stays 100% intact.
 */
async function resetUnreferencedQuestions() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run in production environment.");
  }
  if (process.env.SEED_CONFIRM !== "true") {
    throw new Error("SEED_CONFIRM=true is required.");
  }
  const rawUri = process.env.MONGODB_URI || "";
  if (!isLocalOrDevDatabaseUri(rawUri)) {
    throw new Error("Database URI is not marked local/dev (set SEED_ALLOW_REMOTE=true if intended).");
  }

  await connectDatabase();
  const db = mongoose.connection.db!;

  const [sessionQIds, reviewQIds, logQIds] = await Promise.all([
    db.collection("practicesessions").distinct("questionsServed.questionId"),
    db.collection("reviewcards").distinct("questionId"),
    db.collection("adaptivedecisionlogs").distinct("questionId"),
  ]);

  const preservedIds = Array.from(
    new Set([...sessionQIds, ...reviewQIds, ...logQIds].map(String))
  ).map((id) => new mongoose.Types.ObjectId(id));

  logger.info(`Preserving ${preservedIds.length} referenced questions.`);
  const delRes = await Question.deleteMany({ _id: { $nin: preservedIds } });
  const afterStats = await db.stats();

  logger.info(
    `Deleted ${delRes.deletedCount} unreferenced bloated questions. DB now -> dataSize: ${(
      afterStats.dataSize / 1048576
    ).toFixed(2)} MB, indexSize: ${(afterStats.indexSize / 1048576).toFixed(2)} MB`
  );

  await mongoose.disconnect();
}

resetUnreferencedQuestions()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error(`Reset failed: ${err?.message || err}`);
    process.exit(1);
  });
