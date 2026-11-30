import type { Request, Response } from 'express';
import { parsePositiveId } from '../middleware/errorHandler.ts';
import * as jobService from '../services/jobService.ts';

export function getJobs(_req: Request, res: Response): void {
  const jobs = jobService.listJobs();
  res.json(jobs);
}

export function getJob(req: Request, res: Response): void {
  const id = parsePositiveId(req.params.id, 'job ID');
  const job = jobService.getJobById(id);
  res.json(job);
}

export function createJob(req: Request, res: Response): void {
  const job = jobService.createJob(req.body ?? {});
  res.status(201).json(job);
}

export function updateJob(req: Request, res: Response): void {
  const id = parsePositiveId(req.params.id, 'job ID');
  const job = jobService.updateJob(id, req.body ?? {});
  res.json(job);
}

export function deleteJob(req: Request, res: Response): void {
  const id = parsePositiveId(req.params.id, 'job ID');
  const result = jobService.deleteJob(id);
  res.json(result);
}
