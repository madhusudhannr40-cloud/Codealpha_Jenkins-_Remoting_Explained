import { getDb } from '../db/database.ts';
import type { Agent, Build, DashboardSummary } from '../types/models.ts';
import { getSettings } from './settingsService.ts';

export function getDashboardSummary(): DashboardSummary {
  const db = getDb();

  const agentStats = db
    .prepare(`
      SELECT
        COUNT(*) AS totalAgents,
        SUM(CASE WHEN status = 'ONLINE' THEN 1 ELSE 0 END) AS onlineAgents,
        SUM(CASE WHEN status = 'OFFLINE' THEN 1 ELSE 0 END) AS offlineAgents,
        SUM(CASE WHEN status = 'BUSY' THEN 1 ELSE 0 END) AS busyAgents
      FROM agents
    `)
    .get() as {
    totalAgents: number;
    onlineAgents: number | null;
    offlineAgents: number | null;
    busyAgents: number | null;
  };

  const jobStats = db.prepare('SELECT COUNT(*) AS totalJobs FROM jobs').get() as { totalJobs: number };

  const buildStats = db
    .prepare(`
      SELECT
        COUNT(*) AS totalBuilds,
        SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END) AS successfulBuilds,
        SUM(CASE WHEN status = 'FAILURE' THEN 1 ELSE 0 END) AS failedBuilds,
        SUM(CASE WHEN status = 'RUNNING' THEN 1 ELSE 0 END) AS runningBuilds,
        SUM(CASE WHEN status = 'QUEUED' THEN 1 ELSE 0 END) AS queuedBuilds
      FROM builds
    `)
    .get() as {
    totalBuilds: number;
    successfulBuilds: number | null;
    failedBuilds: number | null;
    runningBuilds: number | null;
    queuedBuilds: number | null;
  };

  const totalBuilds = buildStats.totalBuilds || 0;
  const successfulBuilds = buildStats.successfulBuilds || 0;
  const failedBuilds = buildStats.failedBuilds || 0;
  const completedBuilds = successfulBuilds + failedBuilds;
  const successRate = completedBuilds > 0 ? Math.round((successfulBuilds / completedBuilds) * 100) : 0;

  const agents = db.prepare('SELECT * FROM agents ORDER BY id ASC').all() as Agent[];

  const recentBuilds = db
    .prepare(`
      SELECT
        b.*,
        j.name AS job_name,
        j.agent_label AS agent_label,
        a.name AS agent_name
      FROM builds b
      INNER JOIN jobs j ON j.id = b.job_id
      LEFT JOIN agents a ON a.id = b.agent_id
      ORDER BY b.id DESC
      LIMIT 8
    `)
    .all() as Build[];

  const settings = getSettings();

  return {
    metrics: {
      totalAgents: agentStats.totalAgents || 0,
      onlineAgents: agentStats.onlineAgents || 0,
      offlineAgents: agentStats.offlineAgents || 0,
      busyAgents: agentStats.busyAgents || 0,
      totalJobs: jobStats.totalJobs || 0,
      totalBuilds,
      successfulBuilds,
      failedBuilds,
      runningBuilds: buildStats.runningBuilds || 0,
      queuedBuilds: buildStats.queuedBuilds || 0,
      successRate,
    },
    agents,
    recentBuilds,
    settings,
  };
}
