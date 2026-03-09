import { Router } from 'express';
import authRouter from './auth';
import dashboardRouter from './dashboard';
import suitesRouter from './suites';
import scriptsRouter from './scripts';
import runsRouter from './runs';
import apiRunSuiteRouter from './api/runSuite';

const router = Router();

router.use(authRouter);
router.use('/', dashboardRouter);
router.use('/suites', suitesRouter);
router.use('/suites/:suiteId/scripts', scriptsRouter);
router.use('/runs', runsRouter);
router.use('/api', apiRunSuiteRouter);

export default router;
