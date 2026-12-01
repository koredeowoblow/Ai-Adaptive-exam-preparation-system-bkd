import dns from "dns";
dns.setServers(["8.8.8.8", "1.1.1.1"]);

import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { connectDatabase } from "../config/db";
import { Question } from "../models/question.model";
import { SeedDiagramDataUris, SeedDiagrams, type SeedDiagramKey } from "./seed-diagrams";
import { logger } from "../utils/logger";

/**
 * Replaces embedded ~4.5 KB SVG base64 data URIs in MongoDB questions
 * with compact `/api/v1/diagrams/<key>.svg` paths (~42 bytes each),
 * freeing ~140+ MB on Atlas without changing any visual diagram or ObjectId.
 */
async function migrateDiagramUrls() {
  await connectDatabase();

  const before = await mongoose.connection.db!.stats();
  logger.info(
    `Before migration -> dataSize: ${(before.dataSize / 1048576).toFixed(2)} MB, indexSize: ${(before.indexSize / 1048576).toFixed(2)} MB`
  );

  let topLevelUpdated = 0;
  let subPartUpdated = 0;

  for (const key of Object.keys(SeedDiagramDataUris) as SeedDiagramKey[]) {
    const legacyUri = SeedDiagramDataUris[key];
    const cleanUrl = SeedDiagrams[key];

    const res1 = await Question.updateMany(
      { diagramUrl: legacyUri },
      { $set: { diagramUrl: cleanUrl } }
    );
    topLevelUpdated += res1.modifiedCount;

    const res2 = await Question.updateMany(
      { "subParts.diagramUrl": legacyUri },
      { $set: { "subParts.$[elem].diagramUrl": cleanUrl } },
      { arrayFilters: [{ "elem.diagramUrl": legacyUri }] }
    );
    subPartUpdated += res2.modifiedCount;
  }

  const after = await mongoose.connection.db!.stats();
  logger.info(
    `Diagram URL migration complete! Updated top-level: ${topLevelUpdated}, sub-parts: ${subPartUpdated}`
  );
  logger.info(
    `After migration -> dataSize: ${(after.dataSize / 1048576).toFixed(2)} MB, indexSize: ${(after.indexSize / 1048576).toFixed(2)} MB`
  );

  await mongoose.disconnect();
}

migrateDiagramUrls()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error(`Migration failed: ${err?.message || err}`);
    process.exit(1);
  });
