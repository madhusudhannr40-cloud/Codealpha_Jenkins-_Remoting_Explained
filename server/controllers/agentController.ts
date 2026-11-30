import type { Request, Response } from 'express';
import { parsePositiveId } from '../middleware/errorHandler.ts';
import * as agentService from '../services/agentService.ts';

export function getAgents(_req: Request, res: Response): void {
  const agents = agentService.listAgents();
  res.json(agents);
}

export function getAgent(req: Request, res: Response): void {
  const id = parsePositiveId(req.params.id, 'agent ID');
  const agent = agentService.getAgentById(id);
  res.json(agent);
}

export function createAgent(req: Request, res: Response): void {
  const agent = agentService.createAgent(req.body ?? {});
  res.status(201).json(agent);
}

export function updateAgent(req: Request, res: Response): void {
  const id = parsePositiveId(req.params.id, 'agent ID');
  const agent = agentService.updateAgent(id, req.body ?? {});
  res.json(agent);
}

export function deleteAgent(req: Request, res: Response): void {
  const id = parsePositiveId(req.params.id, 'agent ID');
  const result = agentService.deleteAgent(id);
  res.json(result);
}

export function pingAgent(req: Request, res: Response): void {
  const id = parsePositiveId(req.params.id, 'agent ID');
  const agent = agentService.pingAgent(id);
  res.json(agent);
}
