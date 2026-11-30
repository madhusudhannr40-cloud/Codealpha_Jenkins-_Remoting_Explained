import { getDb } from '../db/database.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { Job, JobStatus } from '../types/models.ts';

const VALID_JOB_STATUSES: JobStatus[] = ['IDLE', 'RUNNING', 'DISABLED'];

export interface JobInput {
  name?: string;
  description?: string;
  command?: string;
  agent_label?: string;
  status?: JobStatus;
}

export function listJobs(): Job[] {
  const db = getDb();
  return db.prepare('SELECT * FROM jobs ORDER BY id DESC').all() as Job[];
}

export function getJobById(id: number): Job {
  const db = getDb();
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as Job | undefined;
  if (!job) {
    throw new AppError(404, `Job with ID ${id} not found.`);
  }
  return job;
}

export function createJob(input: JobInput): Job {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const command = typeof input.command === 'string' ? input.command.trim() : '';
  const agentLabel = typeof input.agent_label === 'string' ? input.agent_label.trim() : '';
  const status: JobStatus = input.status ?? 'IDLE';

  if (!name || name.length < 2 || name.length > 100) {
    throw new AppError(400, 'Job name must be between 2 and 100 characters.');
  }
  if (!command || command.length < 1) {
    throw new AppError(400, 'Build command or script is required.');
  }
  if (!agentLabel || agentLabel.length < 1 || agentLabel.length > 100) {
    throw new AppError(400, 'Target agent label is required (e.g. "linux" or "any").');
  }
  if (!VALID_JOB_STATUSES.includes(status)) {
    throw new AppError(400, `Invalid job status. Allowed: ${VALID_JOB_STATUSES.join(', ')}.`);
  }

  const now = new Date().toISOString();
  const db = getDb();
  const result = db.prepare(`
    INSERT INTO jobs (name, description, command, agent_label, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(name, description, command, agentLabel, status, now);

  return getJobById(result.lastInsertRowid as number);
}

export function updateJob(id: number, input: JobInput): Job {
  const existing = getJobById(id);

  const name = input.name !== undefined ? String(input.name).trim() : existing.name;
  const description = input.description !== undefined ? String(input.description).trim() : existing.description;
  const command = input.command !== undefined ? String(input.command).trim() : existing.command;
  const agentLabel = input.agent_label !== undefined ? String(input.agent_label).trim() : existing.agent_label;
  const status: JobStatus = input.status !== undefined ? input.status : existing.status;

  if (!name || name.length < 2 || name.length > 100) {
    throw new AppError(400, 'Job name must be between 2 and 100 characters.');
  }
  if (!command || command.length < 1) {
    throw new AppError(400, 'Build command or script is required.');
  }
  if (!agentLabel || agentLabel.length < 1 || agentLabel.length > 100) {
    throw new AppError(400, 'Target agent label is required.');
  }
  if (!VALID_JOB_STATUSES.includes(status)) {
    throw new AppError(400, `Invalid job status. Allowed: ${VALID_JOB_STATUSES.join(', ')}.`);
  }

  const db = getDb();
  db.prepare(`
    UPDATE jobs
    SET name = ?, description = ?, command = ?, agent_label = ?, status = ?
    WHERE id = ?
  `).run(name, description, command, agentLabel, status, id);

  return getJobById(id);
}

export function deleteJob(id: number): { deleted: boolean; id: number } {
  const existing = getJobById(id);
  if (existing.status === 'RUNNING') {
    throw new AppError(409, `Cannot delete job "${existing.name}" while a build is currently running.`);
  }
  const db = getDb();
  db.prepare('DELETE FROM jobs WHERE id = ?').run(id);
  return { deleted: true, id };
}

export function setJobStatus(id: number, status: JobStatus): void {
  const db = getDb();
  db.prepare('UPDATE jobs SET status = ? WHERE id = ?').run(status, id);
}
