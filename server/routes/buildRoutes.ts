import { Router } from 'express';
import * as buildController from '../controllers/buildController.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

const router = Router();

router.get('/', asyncHandler(buildController.getBuilds));
router.get('/:id', asyncHandler(buildController.getBuild));
router.post('/run/:jobId', asyncHandler(buildController.runBuild));
router.get('/:id/logs', asyncHandler(buildController.getBuildLogs));

export default router;
