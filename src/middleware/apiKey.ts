import { Request, Response, NextFunction } from 'express';
import { db } from '../config/db';

export async function validateApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  const key = req.headers['x-api-key'] as string | undefined;
  if (!key) {
    res.status(401).json({ error: 'Missing X-API-Key header' });
    return;
  }

  const suite = await db.suite.findFirst({ where: { webhookKey: key, isActive: true } });
  if (!suite) {
    res.status(401).json({ error: 'Invalid API key' });
    return;
  }

  (req as any).webhookSuite = suite;
  next();
}
