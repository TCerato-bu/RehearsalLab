import 'dotenv/config';
import './config/env'; // fail-fast on missing vars
import { Worker } from 'bullmq';
import { getRedisConnection } from './config/redis';
import { processRunJob, RunJobPayload } from './jobs/runSuiteJob';
import { QUEUE_NAME } from './services/queue';

console.log('[Worker] Starting BullMQ worker...');

const worker = new Worker<RunJobPayload>(
  QUEUE_NAME,
  async (job) => {
    console.log(`[Worker] Processing job ${job.id} (run ${job.data.runId})`);
    await processRunJob(job);
    console.log(`[Worker] Job ${job.id} completed`);
  },
  {
    connection: getRedisConnection(),
    concurrency: 2,
  }
);

worker.on('completed', (job) => {
  console.log(`[Worker] Job ${job.id} completed successfully`);
});

worker.on('failed', (job, err) => {
  console.error(`[Worker] Job ${job?.id} failed:`, err.message);
});

worker.on('error', (err) => {
  console.error('[Worker] Worker error:', err);
});

process.on('SIGTERM', async () => {
  console.log('[Worker] SIGTERM received, closing gracefully...');
  await worker.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('[Worker] SIGINT received, closing gracefully...');
  await worker.close();
  process.exit(0);
});
