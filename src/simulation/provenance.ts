import { execSync } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface ProvenanceRecord {
  gitCommitHash: string;
  isGitDirty: boolean;
  uncommittedFiles: string[];
  configChecksum: string;
  seedList: (number | string)[];
  nodeVersion: string;
  osPlatform: string;
  timestamp: string;
}

export function generateProvenance(
  config: any,
  seedList: (number | string)[]
): ProvenanceRecord {
  let gitCommitHash = 'UNKNOWN';
  let isGitDirty = false;
  let uncommittedFiles: string[] = [];

  try {
    gitCommitHash = execSync('git rev-parse HEAD', { encoding: 'utf-8' }).trim();
    const statusOutput = execSync('git status --porcelain', { encoding: 'utf-8' }).trim();
    if (statusOutput.length > 0) {
      isGitDirty = true;
      uncommittedFiles = statusOutput
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
    }
  } catch (err) {
    console.warn('[Provenance] Failed to read git status:', err);
  }

  const configString = JSON.stringify(config, Object.keys(config).sort());
  const configChecksum = crypto.createHash('sha256').update(configString).digest('hex');

  return {
    gitCommitHash,
    isGitDirty,
    uncommittedFiles,
    configChecksum,
    seedList,
    nodeVersion: process.version,
    osPlatform: process.platform,
    timestamp: new Date().toISOString(),
  };
}

export function saveProvenance(record: ProvenanceRecord, outDir: string = 'reports/simulation'): string {
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const filePath = path.join(outDir, 'provenance.json');
  fs.writeFileSync(filePath, JSON.stringify(record, null, 2), 'utf-8');
  return filePath;
}

