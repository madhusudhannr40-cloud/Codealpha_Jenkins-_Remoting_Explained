import { Router } from 'express';
import * as systemController from '../controllers/systemController.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

const router = Router();

router.get('/dashboard', asyncHandler(systemController.getDashboard));
router.get('/settings', asyncHandler(systemController.fetchSettings));
router.put('/settings', asyncHandler(systemController.saveSettings));

export default router;
