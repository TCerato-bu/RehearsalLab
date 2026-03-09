import 'dotenv/config';
import '../src/config/env';
import { db } from '../src/config/db';
import { enqueueRun } from '../src/services/queue';
import * as CronParser from 'cron-parser';

async function run(): Promise<void> {
  console.log('[Scheduler] Checking for suites due to run...');

  const suites = await db.suite.findMany({
    where: { isActive: true, cronSchedule: { not: null } },
  });

  const now = new Date();
  let enqueued = 0;

  for (const suite of suites) {
    if (!suite.cronSchedule) continue;

    try {
      const interval = CronParser.parseExpression(suite.cronSchedule, {
        currentDate: now,
        utc: true,
      });

      // Get the previous scheduled time
      const prev = interval.prev().toDate();
      const diffMs = now.getTime() - prev.getTime();

      // If the previous scheduled time was within the last 10 minutes, enqueue
      if (diffMs <= 10 * 60 * 1000) {
        // Check if there's already a run triggered by scheduler in the last 10 minutes
        const recentRun = await db.run.findFirst({
          where: {
            suiteId: suite.id,
            trigger: 'SCHEDULED',
            createdAt: { gte: new Date(now.getTime() - 10 * 60 * 1000) },
          },
        });

        if (!recentRun) {
          const newRun = await db.run.create({
            data: {
              suiteId: suite.id,
              environment: suite.environment,
              trigger: 'SCHEDULED',
              status: 'PENDING',
            },
          });
          await enqueueRun(newRun.id, suite.id);
          console.log(`[Scheduler] Enqueued scheduled run for suite "${suite.name}" (${suite.cronSchedule})`);
          enqueued++;
        } else {
          console.log(`[Scheduler] Suite "${suite.name}" already has a recent scheduled run, skipping.`);
        }
      }
    } catch (err) {
      console.error(`[Scheduler] Failed to evaluate cron for suite "${suite.name}":`, err);
    }
  }

  console.log(`[Scheduler] Done. ${enqueued} run(s) enqueued.`);
  await db.$disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error('[Scheduler] Fatal error:', err);
  process.exit(1);
});
