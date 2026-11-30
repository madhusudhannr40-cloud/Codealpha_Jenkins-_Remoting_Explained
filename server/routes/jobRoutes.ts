import { Router } from 'express';
import * as jobController from '../controllers/jobController.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

const router = Router();

router.get('/', asyncHandler(jobController.getJobs));
router.get('/:id', asyncHandler(jobController.getJob));
router.post('/', asyncHandler(jobController.createJob));
router.put('/:id', asyncHandler(jobController.updateJob));
router.delete('/:id', asyncHandler(jobController.deleteJob));

export default router;
