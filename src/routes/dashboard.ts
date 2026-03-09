import { Router, Request, Response } from 'express';
import { db } from '../config/db';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const [totalRuns, recentRuns, suiteHealth, failureTrend] = await Promise.all([
      db.run.count(),
      db.run.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { suite: { select: { name: true } } },
      }),
      db.suite.findMany({
        where: { isActive: true },
        include: {
          runs: {
            take: 10,
            orderBy: { createdAt: 'desc' },
            select: { status: true, durationMs: true, passedTests: true, failedTests: true, totalTests: true },
          },
          _count: { select: { scripts: true } },
        },
        orderBy: { name: 'asc' },
      }),
      db.run.findMany({
        where: {
          createdAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
          status: { in: ['PASSED', 'FAILED'] },
        },
        select: { createdAt: true, failedTests: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const totalTests = await db.testResult.count();
    const failedTests = await db.testResult.count({ where: { status: 'FAILED' } });
    const passRate = totalTests > 0 ? Math.round(((totalTests - failedTests) / totalTests) * 100) : 0;

    const avgDuration = await db.run.aggregate({
      _avg: { durationMs: true },
      where: { status: { in: ['PASSED', 'FAILED'] }, durationMs: { not: null } },
    });

    // Most failing scripts
    const failingScripts = await db.testResult.groupBy({
      by: ['scriptName'],
      _count: { id: true },
      where: { status: 'FAILED' },
      orderBy: { _count: { id: 'desc' } },
      take: 5,
    });

    const suiteStats = suiteHealth.map(suite => {
      const runs = suite.runs;
      const passedRuns = runs.filter(r => r.status === 'PASSED').length;
      const avgMs = runs.reduce((a, b) => a + (b.durationMs || 0), 0) / (runs.length || 1);
      const lastRun = runs[0] || null;
      return {
        ...suite,
        successRate: runs.length > 0 ? Math.round((passedRuns / runs.length) * 100) : null,
        avgDurationMs: Math.round(avgMs),
        lastRunStatus: lastRun?.status || null,
      };
    });

    // Build failure trend chart data (last 14 days)
    const trend = buildTrend(14, failureTrend);

    res.render('dashboard', {
      title: 'Dashboard',
      user: { email: req.session.userEmail },
      metrics: {
        totalRuns,
        passRate,
        failedTests,
        avgDurationMs: Math.round(avgDuration._avg.durationMs || 0),
      },
      recentRuns,
      suiteStats,
      failingScripts,
      trendLabels: JSON.stringify(trend.labels),
      trendData: JSON.stringify(trend.data),
    });
  } catch (err) {
    console.error('[Dashboard]', err);
    res.status(500).render('error', { title: 'Error', message: 'Failed to load dashboard', status: 500, user: { email: req.session.userEmail } });
  }
});

function buildTrend(
  days: number,
  runs: { createdAt: Date; failedTests: number }[]
): { labels: string[]; data: number[] } {
  const labels: string[] = [];
  const data: number[] = [];
  const now = new Date();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    labels.push(label);

    const dayFailed = runs
      .filter(r => {
        const rd = new Date(r.createdAt);
        return rd.getDate() === d.getDate() &&
          rd.getMonth() === d.getMonth() &&
          rd.getFullYear() === d.getFullYear();
      })
      .reduce((sum, r) => sum + (r.failedTests || 0), 0);

    data.push(dayFailed);
  }

  return { labels, data };
}

export default router;
