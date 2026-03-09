import { Router, Request, Response } from 'express';
import { db } from '../config/db';
import { requireAuth } from '../middleware/auth';
import { enqueueRun } from '../services/queue';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// List suites
router.get('/', requireAuth, async (req: Request, res: Response) => {
  const suites = await db.suite.findMany({
    orderBy: { name: 'asc' },
    include: {
      _count: { select: { scripts: true, runs: true } },
      runs: { take: 1, orderBy: { createdAt: 'desc' }, select: { status: true, createdAt: true } },
    },
  });
  res.render('suites/index', {
    title: 'Suites',
    user: { email: req.session.userEmail },
    suites,
  });
});

// New suite form
router.get('/new', requireAuth, (_req: Request, res: Response) => {
  res.render('suites/new', {
    title: 'New Suite',
    user: { email: _req.session.userEmail },
    errors: [],
    values: {},
  });
});

// Create suite
router.post('/', requireAuth, async (req: Request, res: Response) => {
  const { name, description, environment, parallelWorkers, cronSchedule, notifyOnFailure, notifyEmails, isActive } = req.body as Record<string, string>;

  if (!name?.trim()) {
    res.render('suites/new', {
      title: 'New Suite',
      user: { email: req.session.userEmail },
      errors: ['Suite name is required.'],
      values: req.body,
    });
    return;
  }

  const emailList = (notifyEmails || '').split(/[\s,]+/).filter(Boolean);
  const webhookKey = uuidv4();

  const suite = await db.suite.create({
    data: {
      name: name.trim(),
      description: description?.trim() || null,
      environment: environment?.trim() || 'staging',
      parallelWorkers: parseInt(parallelWorkers || '1', 10),
      cronSchedule: cronSchedule?.trim() || null,
      notifyOnFailure: notifyOnFailure === 'on',
      notifyEmails: emailList,
      isActive: isActive !== 'off',
      webhookKey,
    },
  });

  res.redirect(`/suites/${suite.id}`);
});

// Suite detail
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  const suite = await db.suite.findUnique({
    where: { id: req.params.id },
    include: {
      scripts: { orderBy: { createdAt: 'desc' } },
      runs: { take: 20, orderBy: { createdAt: 'desc' } },
    },
  });

  if (!suite) {
    res.status(404).render('error', { title: 'Not Found', message: 'Suite not found', status: 404, user: { email: req.session.userEmail } });
    return;
  }

  res.render('suites/show', {
    title: suite.name,
    user: { email: req.session.userEmail },
    suite,
  });
});

// Edit suite form
router.get('/:id/edit', requireAuth, async (req: Request, res: Response) => {
  const suite = await db.suite.findUnique({ where: { id: req.params.id } });
  if (!suite) {
    res.status(404).render('error', { title: 'Not Found', message: 'Suite not found', status: 404, user: { email: req.session.userEmail } });
    return;
  }
  res.render('suites/edit', {
    title: `Edit – ${suite.name}`,
    user: { email: req.session.userEmail },
    suite,
    errors: [],
  });
});

// Update suite
router.post('/:id/edit', requireAuth, async (req: Request, res: Response) => {
  const { name, description, environment, parallelWorkers, cronSchedule, notifyOnFailure, notifyEmails, isActive } = req.body as Record<string, string>;

  const emailList = (notifyEmails || '').split(/[\s,]+/).filter(Boolean);

  await db.suite.update({
    where: { id: req.params.id },
    data: {
      name: name?.trim(),
      description: description?.trim() || null,
      environment: environment?.trim() || 'staging',
      parallelWorkers: parseInt(parallelWorkers || '1', 10),
      cronSchedule: cronSchedule?.trim() || null,
      notifyOnFailure: notifyOnFailure === 'on',
      notifyEmails: emailList,
      isActive: isActive !== 'off',
    },
  });

  res.redirect(`/suites/${req.params.id}`);
});

// Trigger manual run
router.post('/:id/run', requireAuth, async (req: Request, res: Response) => {
  const suite = await db.suite.findUnique({
    where: { id: req.params.id },
    select: { id: true, environment: true, isActive: true },
  });

  if (!suite) {
    res.status(404).json({ error: 'Suite not found' });
    return;
  }

  const run = await db.run.create({
    data: {
      suiteId: suite.id,
      environment: suite.environment,
      trigger: 'MANUAL',
      status: 'PENDING',
    },
  });

  await enqueueRun(run.id, suite.id);
  res.redirect(`/runs/${run.id}`);
});

// Delete suite
router.post('/:id/delete', requireAuth, async (req: Request, res: Response) => {
  await db.suite.delete({ where: { id: req.params.id } });
  res.redirect('/suites');
});

export default router;
