import { Router, Request, Response } from 'express';
import { db } from '../config/db';
import { requireAuth } from '../middleware/auth';

const router = Router();

// Run list
router.get('/', requireAuth, async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string || '1', 10);
  const limit = 20;
  const offset = (page - 1) * limit;

  const [runs, total] = await Promise.all([
    db.run.findMany({
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: { suite: { select: { name: true } } },
    }),
    db.run.count(),
  ]);

  res.render('runs/index', {
    title: 'Runs',
    user: { email: req.session.userEmail },
    runs,
    page,
    totalPages: Math.ceil(total / limit),
    total,
  });
});

// Run detail
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  const run = await db.run.findUnique({
    where: { id: req.params.id },
    include: {
      suite: true,
      testResults: { orderBy: { status: 'asc' } },
      artifacts: { orderBy: { type: 'asc' } },
    },
  });

  if (!run) {
    res.status(404).render('error', { title: 'Not Found', message: 'Run not found', status: 404, user: { email: req.session.userEmail } });
    return;
  }

  res.render('runs/show', {
    title: `Run – ${run.suite.name}`,
    user: { email: req.session.userEmail },
    run,
  });
});

// HTMX status fragment (polled every 3s)
router.get('/:id/status', requireAuth, async (req: Request, res: Response) => {
  const run = await db.run.findUnique({
    where: { id: req.params.id },
    select: { id: true, status: true, passedTests: true, failedTests: true, totalTests: true, durationMs: true },
  });

  if (!run) {
    res.status(404).send('<span class="text-red-500">Run not found</span>');
    return;
  }

  res.render('partials/runStatusBadge', { run });
});

// HTMX results fragment (shown after completion)
router.get('/:id/results', requireAuth, async (req: Request, res: Response) => {
  const run = await db.run.findUnique({
    where: { id: req.params.id },
    include: {
      testResults: { orderBy: { status: 'asc' } },
      artifacts: true,
    },
  });

  if (!run) {
    res.status(404).send('Run not found');
    return;
  }

  res.render('partials/testResultsTable', { run });
});

export default router;
