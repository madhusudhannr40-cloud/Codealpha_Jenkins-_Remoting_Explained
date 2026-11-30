import { Router } from 'express';
import * as agentController from '../controllers/agentController.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

const router = Router();

router.get('/', asyncHandler(agentController.getAgents));
router.get('/:id', asyncHandler(agentController.getAgent));
router.post('/', asyncHandler(agentController.createAgent));
router.put('/:id', asyncHandler(agentController.updateAgent));
router.delete('/:id', asyncHandler(agentController.deleteAgent));
router.post('/:id/ping', asyncHandler(agentController.pingAgent));

export default router;
