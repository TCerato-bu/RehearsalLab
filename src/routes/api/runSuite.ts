import { Router, Request, Response } from 'express';
import { validateApiKey } from '../../middleware/apiKey';
import { db } from '../../config/db';
import { enqueueRun } from '../../services/queue';
import { Suite } from '@prisma/client';

const router = Router();

router.post('/run-suite', validateApiKey, async (req: Request, res: Response) => {
  const suite = (req as any).webhookSuite as Suite;
  const { environment } = req.body as { environment?: string };

  const run = await db.run.create({
    data: {
      suiteId: suite.id,
      environment: environment || suite.environment,
      trigger: 'WEBHOOK',
      status: 'PENDING',
    },
  });

  await enqueueRun(run.id, suite.id);
  res.status(202).json({ runId: run.id, status: 'PENDING' });
});

export default router;
