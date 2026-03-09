import { Queue } from 'bullmq';
import { getRedisConnection } from '../config/redis';

export const QUEUE_NAME = 'run-suite';

let _queue: Queue | null = null;

export function getQueue(): Queue {
  if (!_queue) {
    _queue = new Queue(QUEUE_NAME, { connection: getRedisConnection() });
  }
  return _queue;
}

export async function enqueueRun(runId: string, suiteId: string): Promise<void> {
  const queue = getQueue();
  await queue.add('run', { runId, suiteId }, {
    attempts: 1,
    removeOnComplete: { age: 86400 },
    removeOnFail: { age: 86400 * 7 },
  });
  console.log(`[Queue] Enqueued run ${runId} for suite ${suiteId}`);
}
