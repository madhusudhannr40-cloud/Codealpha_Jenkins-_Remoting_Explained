import { getDb } from '../db/database.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { SystemSettings } from '../types/models.ts';

const ALLOWED_KEYS: Array<keyof SystemSettings> = [
  'controller_name',
  'controller_url',
  'execution_mode',
  'step_delay_ms',
  'build_timeout_sec',
  'heartbeat_interval_sec',
  'strict_command_validation',
];

export function getSettings(): SystemSettings {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }

  return {
    controller_name: map.controller_name || 'jenkins-controller-primary',
    controller_url: map.controller_url || 'http://localhost:3000',
    execution_mode: map.execution_mode || 'SIMULATION',
    step_delay_ms: map.step_delay_ms || '350',
    build_timeout_sec: map.build_timeout_sec || '120',
    heartbeat_interval_sec: map.heartbeat_interval_sec || '30',
    strict_command_validation: map.strict_command_validation || 'true',
  };
}

export function updateSettings(input: Partial<SystemSettings>): SystemSettings {
  if (!input || typeof input !== 'object') {
    throw new AppError(400, 'Settings payload must be a JSON object.');
  }

  const db = getDb();
  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);

  const transaction = db.transaction(() => {
    for (const key of ALLOWED_KEYS) {
      if (input[key] === undefined) continue;
      const val = String(input[key]).trim();

      if (key === 'controller_name' && val.length < 2) {
        throw new AppError(400, 'Controller name must be at least 2 characters.');
      }
      if (key === 'execution_mode' && val !== 'SIMULATION') {
        throw new AppError(400, 'Only SIMULATION execution mode is enabled in this release.');
      }
      if (key === 'step_delay_ms') {
        const ms = Number(val);
        if (!Number.isFinite(ms) || ms < 50 || ms > 5000) {
          throw new AppError(400, 'Step delay must be between 50 and 5000 milliseconds.');
        }
      }
      if (key === 'build_timeout_sec') {
        const sec = Number(val);
        if (!Number.isFinite(sec) || sec < 10 || sec > 3600) {
          throw new AppError(400, 'Build timeout must be between 10 and 3600 seconds.');
        }
      }
      if (key === 'heartbeat_interval_sec') {
        const sec = Number(val);
        if (!Number.isFinite(sec) || sec < 5 || sec > 600) {
          throw new AppError(400, 'Heartbeat interval must be between 5 and 600 seconds.');
        }
      }
      if (key === 'strict_command_validation' && val !== 'true' && val !== 'false') {
        throw new AppError(400, 'strict_command_validation must be "true" or "false".');
      }

      upsert.run(key, val, now);
    }
  });

  transaction();
  return getSettings();
}
