import { getDb } from '../db/database.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { Build, BuildLogEntry, BuildStatus, LogLevel, LogSource } from '../types/models.ts';
import { findAvailableAgentForLabel, setAgentExecutionState } from './agentService.ts';
import { getJobById, setJobStatus } from './jobService.ts';
import { remotingTransport } from './remotingService.ts';
import { getSettings } from './settingsService.ts';

const VALID_BUILD_STATUSES: BuildStatus[] = ['QUEUED', 'RUNNING', 'SUCCESS', 'FAILURE'];

function appendBuildLog(
  buildId: number,
  source: LogSource,
  level: LogLevel,
  message: string
): void {
  const db = getDb();
  const timestamp = new Date().toISOString();
  db.prepare(`
    INSERT INTO build_logs (build_id, source, level, message, timestamp)
    VALUES (?, ?, ?, ?, ?)
  `).run(buildId, source, level, message, timestamp);

  const line = `[${timestamp}] [${source}] ${message}`;
  db.prepare(`
    UPDATE builds
    SET console_output = CASE
      WHEN console_output = '' THEN ?
      ELSE console_output || char(10) || ?
    END
    WHERE id = ?
  `).run(line, line, buildId);
}

export function listBuilds(statusFilter?: string): Build[] {
  const db = getDb();
  const baseQuery = `
    SELECT
      b.*,
      j.name AS job_name,
      j.agent_label AS agent_label,
      a.name AS agent_name
    FROM builds b
    INNER JOIN jobs j ON j.id = b.job_id
    LEFT JOIN agents a ON a.id = b.agent_id
  `;

  if (statusFilter && statusFilter !== 'ALL') {
    const upper = statusFilter.toUpperCase() as BuildStatus;
    if (!VALID_BUILD_STATUSES.includes(upper)) {
      throw new AppError(400, `Invalid build status filter "${statusFilter}".`);
    }
    return db.prepare(`${baseQuery} WHERE b.status = ? ORDER BY b.id DESC`).all(upper) as Build[];
  }

  return db.prepare(`${baseQuery} ORDER BY b.id DESC`).all() as Build[];
}

export function getBuildById(id: number): Build {
  const db = getDb();
  const build = db
    .prepare(`
      SELECT
        b.*,
        j.name AS job_name,
        j.agent_label AS agent_label,
        a.name AS agent_name
      FROM builds b
      INNER JOIN jobs j ON j.id = b.job_id
      LEFT JOIN agents a ON a.id = b.agent_id
      WHERE b.id = ?
    `)
    .get(id) as Build | undefined;

  if (!build) {
    throw new AppError(404, `Build #${id} not found.`);
  }
  return build;
}

export function getBuildLogs(buildId: number): { build: Build; logs: BuildLogEntry[] } {
  const build = getBuildById(buildId);
  const db = getDb();
  const logs = db
    .prepare('SELECT * FROM build_logs WHERE build_id = ? ORDER BY id ASC')
    .all(buildId) as BuildLogEntry[];
  return { build, logs };
}

export function triggerBuild(jobId: number): Build {
  const job = getJobById(jobId);

  if (job.status === 'DISABLED') {
    throw new AppError(409, `Job "${job.name}" is DISABLED and cannot be triggered.`);
  }
  if (job.status === 'RUNNING') {
    throw new AppError(409, `Job "${job.name}" already has an active build in progress.`);
  }

  const settings = getSettings();
  const db = getDb();
  const now = new Date().toISOString();

  // Create QUEUED build immediately
  const insertResult = db
    .prepare(`
      INSERT INTO builds (job_id, agent_id, status, execution_mode, console_output, created_at)
      VALUES (?, NULL, 'QUEUED', ?, '', ?)
    `)
    .run(job.id, settings.execution_mode, now);

  const buildId = insertResult.lastInsertRowid as number;
  appendBuildLog(
    buildId,
    'CONTROLLER',
    'INFO',
    `Build #${buildId} queued by "${settings.controller_name}" for job "${job.name}" (required label: "${job.agent_label}", mode: ${settings.execution_mode}).`
  );

  // Attempt agent assignment
  const matchedAgent = findAvailableAgentForLabel(job.agent_label);

  if (!matchedAgent) {
    const failedAt = new Date().toISOString();
    appendBuildLog(
      buildId,
      'ERROR',
      'ERROR',
      `Scheduling failed: no ONLINE and AVAILABLE agent matches label "${job.agent_label}". Check Agents page to bring a matching node online.`
    );
    db.prepare(`
      UPDATE builds
      SET status = 'FAILURE', started_at = ?, completed_at = ?, duration = 0
      WHERE id = ?
    `).run(failedAt, failedAt, buildId);
    return getBuildById(buildId);
  }

  // Reserve agent and mark job/build as RUNNING
  const startedAt = new Date().toISOString();
  setAgentExecutionState(matchedAgent.id, 'BUSY');
  setJobStatus(job.id, 'RUNNING');
  db.prepare(`
    UPDATE builds
    SET agent_id = ?, status = 'RUNNING', started_at = ?
    WHERE id = ?
  `).run(matchedAgent.id, startedAt, buildId);

  appendBuildLog(
    buildId,
    'CONTROLLER',
    'INFO',
    `Controller assigned Build #${buildId} to agent "${matchedAgent.name}" (${matchedAgent.connection_type}).`
  );

  // Run simulated build execution asynchronously so UI observes QUEUED/RUNNING -> SUCCESS/FAILURE
  const startMs = Date.now();
  void (async () => {
    try {
      const result = await remotingTransport.executeJobOnAgent(
        buildId,
        job,
        matchedAgent,
        settings,
        (source, level, message) => {
          appendBuildLog(buildId, source, level, message);
        }
      );

      const completedAt = new Date().toISOString();
      const duration = Math.max(1, Date.now() - startMs);
      const finalStatus: BuildStatus = result.success ? 'SUCCESS' : 'FAILURE';

      appendBuildLog(
        buildId,
        'CONTROLLER',
        result.success ? 'INFO' : 'ERROR',
        `Build #${buildId} finished with status ${finalStatus} in ${duration} ms (${result.summary})`
      );

      db.prepare(`
        UPDATE builds
        SET status = ?, completed_at = ?, duration = ?
        WHERE id = ?
      `).run(finalStatus, completedAt, duration, buildId);
    } catch (err) {
      const completedAt = new Date().toISOString();
      const duration = Math.max(1, Date.now() - startMs);
      const msg = err instanceof Error ? err.message : 'Unexpected remoting error';
      appendBuildLog(buildId, 'ERROR', 'ERROR', `Build #${buildId} crashed: ${msg}`);
      db.prepare(`
        UPDATE builds
        SET status = 'FAILURE', completed_at = ?, duration = ?
        WHERE id = ?
      `).run(completedAt, duration, buildId);
    } finally {
      // Restore agent to ONLINE only if it wasn't manually taken OFFLINE
      try {
        const latestAgent = db.prepare('SELECT status FROM agents WHERE id = ?').get(matchedAgent.id) as
          | { status: string }
          | undefined;
        if (latestAgent && latestAgent.status !== 'OFFLINE') {
          setAgentExecutionState(matchedAgent.id, 'ONLINE');
        }
      } catch {
        // Ignore if agent was deleted
      }
      setJobStatus(job.id, 'IDLE');
    }
  })();

  return getBuildById(buildId);
}
