import type { Request, Response } from 'express';
import { parsePositiveId } from '../middleware/errorHandler.ts';
import * as buildService from '../services/buildService.ts';

export function getBuilds(req: Request, res: Response): void {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const builds = buildService.listBuilds(status);
  res.json(builds);
}

export function getBuild(req: Request, res: Response): void {
  const id = parsePositiveId(req.params.id, 'build ID');
  const build = buildService.getBuildById(id);
  res.json(build);
}

export function runBuild(req: Request, res: Response): void {
  const jobId = parsePositiveId(req.params.jobId, 'job ID');
  const build = buildService.triggerBuild(jobId);
  res.status(201).json(build);
}

export function getBuildLogs(req: Request, res: Response): void {
  const id = parsePositiveId(req.params.id, 'build ID');
  const data = buildService.getBuildLogs(id);
  res.json(data);
}
