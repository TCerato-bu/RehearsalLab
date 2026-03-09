import { Job } from 'bullmq';
import path from 'path';
import fs from 'fs';
import { db } from '../config/db';
import { env } from '../config/env';
import { runPlaywright, writePlaywrightConfig } from '../services/runner';
import { uploadFile, getPresignedUrl, detectArtifactType } from '../services/artifacts';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { s3, BUCKET } from '../config/storage';
import { sendFailureEmail } from '../services/email';
import { generateFailureSummary } from '../services/ai';

export interface RunJobPayload {
  runId: string;
  suiteId: string;
}

function walkDir(dir: string): string[] {
  const files: string[] = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkDir(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

async function downloadFromS3(storageKey: string, destPath: string): Promise<void> {
  const cmd = new GetObjectCommand({ Bucket: BUCKET, Key: storageKey });
  const resp = await s3.send(cmd);
  if (!resp.Body) throw new Error(`Empty response for key ${storageKey}`);
  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  const writeStream = fs.createWriteStream(destPath);
  await new Promise<void>((resolve, reject) => {
    (resp.Body as NodeJS.ReadableStream).pipe(writeStream)
      .on('finish', resolve)
      .on('error', reject);
  });
}

export async function processRunJob(job: Job<RunJobPayload>): Promise<void> {
  const { runId, suiteId } = job.data;
  const tmpDir = `/tmp/rehearsal-${runId}`;
  const scriptsDir = path.join(tmpDir, 'scripts');
  const artifactsDir = path.join(tmpDir, 'artifacts');

  console.log(`[Job] Starting run ${runId} for suite ${suiteId}`);

  // Step 2: Mark RUNNING
  await db.run.update({
    where: { id: runId },
    data: { status: 'RUNNING', startedAt: new Date() },
  });

  try {
    // Step 3: Fetch suite + scripts
    const suite = await db.suite.findUniqueOrThrow({
      where: { id: suiteId },
      include: { scripts: true },
    });

    if (suite.scripts.length === 0) {
      throw new Error('Suite has no scripts to run.');
    }

    // Step 4: Download scripts from S3
    fs.mkdirSync(scriptsDir, { recursive: true });
    fs.mkdirSync(artifactsDir, { recursive: true });

    for (const script of suite.scripts) {
      const dest = path.join(scriptsDir, script.filename);
      await downloadFromS3(script.storageKey, dest);
      console.log(`[Job] Downloaded script: ${script.filename}`);
    }

    // Step 5: Write playwright.config.js
    writePlaywrightConfig(tmpDir, suite.parallelWorkers, env.PLAYWRIGHT_TIMEOUT_MS);

    // Step 6: Build env vars
    const suiteEnv: Record<string, string> = {};
    if (suite.envVars && typeof suite.envVars === 'object') {
      for (const [k, v] of Object.entries(suite.envVars as Record<string, unknown>)) {
        suiteEnv[k] = String(v);
      }
    }

    // Step 7-8: Run Playwright + parse results
    const runnerResult = await runPlaywright(tmpDir, suiteEnv, env.PLAYWRIGHT_TIMEOUT_MS);
    console.log(`[Job] Run ${runId} complete: ${runnerResult.passedTests} passed, ${runnerResult.failedTests} failed`);

    // Persist TestResults
    if (runnerResult.results.length > 0) {
      await db.testResult.createMany({
        data: runnerResult.results.map(r => ({
          runId,
          scriptName: r.scriptName,
          status: r.status,
          durationMs: r.durationMs,
          errorMessage: r.errorMessage,
          errorStack: r.errorStack,
          retries: r.retries,
        })),
      });
    }

    // Step 9: Upload artifacts
    const artifactFiles = walkDir(artifactsDir);
    for (const filePath of artifactFiles) {
      const filename = path.relative(artifactsDir, filePath);
      const storageKey = `runs/${runId}/artifacts/${filename}`;
      const sizeBytes = fs.statSync(filePath).size;

      await uploadFile(filePath, storageKey);
      const storageUrl = await getPresignedUrl(storageKey);
      const type = detectArtifactType(filename);

      await db.artifact.create({
        data: {
          runId,
          type,
          filename,
          storageKey,
          storageUrl,
          sizeBytes,
        },
      });
      console.log(`[Job] Uploaded artifact: ${filename}`);
    }

    // Step 10: Update run final status
    const finalStatus = runnerResult.failedTests > 0 ? 'FAILED' : 'PASSED';
    let aiSummary: string | null = null;

    // Step 11: AI summary
    if (runnerResult.failedTests > 0 && runnerResult.failedTests <= 50) {
      const failures = runnerResult.results
        .filter(r => r.status === 'FAILED' || r.status === 'TIMED_OUT')
        .map(r => ({
          scriptName: r.scriptName,
          errorMessage: r.errorMessage,
          errorStack: r.errorStack,
        }));
      aiSummary = await generateFailureSummary(suite.name, suite.environment, failures);
    }

    await db.run.update({
      where: { id: runId },
      data: {
        status: finalStatus,
        completedAt: new Date(),
        durationMs: runnerResult.durationMs,
        totalTests: runnerResult.totalTests,
        passedTests: runnerResult.passedTests,
        failedTests: runnerResult.failedTests,
        aiSummary,
      },
    });

    // Step 12: Send failure email
    if (suite.notifyOnFailure && runnerResult.failedTests > 0 && suite.notifyEmails.length > 0) {
      const failedTestNames = runnerResult.results
        .filter(r => r.status === 'FAILED' || r.status === 'TIMED_OUT')
        .map(r => r.scriptName);

      await sendFailureEmail({
        to: suite.notifyEmails,
        suiteName: suite.name,
        environment: suite.environment,
        runId,
        totalTests: runnerResult.totalTests,
        passedTests: runnerResult.passedTests,
        failedTests: runnerResult.failedTests,
        failedTestNames,
        startedAt: new Date(),
      });
    }

  } catch (err) {
    console.error(`[Job] Run ${runId} encountered an error:`, err);

    await db.run.update({
      where: { id: runId },
      data: {
        status: 'ERROR',
        completedAt: new Date(),
      },
    });

    // Attempt failure email on error
    try {
      const suite = await db.suite.findUnique({
        where: { id: suiteId },
        select: { name: true, environment: true, notifyOnFailure: true, notifyEmails: true },
      });
      if (suite?.notifyOnFailure && suite.notifyEmails.length > 0) {
        await sendFailureEmail({
          to: suite.notifyEmails,
          suiteName: suite.name,
          environment: suite.environment,
          runId,
          totalTests: 0,
          passedTests: 0,
          failedTests: 0,
          failedTestNames: [`Worker error: ${(err as Error).message}`],
          startedAt: new Date(),
        });
      }
    } catch (emailErr) {
      console.error('[Job] Failed to send error notification email:', emailErr);
    }

    throw err;
  } finally {
    // Step 13: Clean up tmp dir
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      console.log(`[Job] Cleaned up ${tmpDir}`);
    } catch (cleanErr) {
      console.error('[Job] Cleanup error:', cleanErr);
    }
  }
}
