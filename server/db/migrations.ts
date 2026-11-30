import { config } from '../config/config.ts';
import { getDb } from './database.ts';

export function runMigrations(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      operating_system TEXT NOT NULL,
      label TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ONLINE' CHECK (status IN ('ONLINE', 'OFFLINE', 'BUSY')),
      connection_type TEXT NOT NULL DEFAULT 'JNLP' CHECK (connection_type IN ('JNLP', 'SSH', 'WEBSOCKET')),
      availability TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (availability IN ('AVAILABLE', 'BUSY', 'UNAVAILABLE')),
      last_seen TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      command TEXT NOT NULL,
      agent_label TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'IDLE' CHECK (status IN ('IDLE', 'RUNNING', 'DISABLED')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS builds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER NOT NULL,
      agent_id INTEGER,
      status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'RUNNING', 'SUCCESS', 'FAILURE')),
      execution_mode TEXT NOT NULL DEFAULT 'SIMULATION',
      console_output TEXT NOT NULL DEFAULT '',
      started_at TEXT,
      completed_at TEXT,
      duration INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
      FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS build_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      build_id INTEGER NOT NULL,
      source TEXT NOT NULL CHECK (source IN ('CONTROLLER', 'REMOTING', 'AGENT', 'EXECUTION', 'ERROR')),
      level TEXT NOT NULL CHECK (level IN ('INFO', 'WARN', 'ERROR', 'DEBUG')),
      message TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      FOREIGN KEY (build_id) REFERENCES builds(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_builds_job_id ON builds(job_id);
    CREATE INDEX IF NOT EXISTS idx_builds_agent_id ON builds(agent_id);
    CREATE INDEX IF NOT EXISTS idx_builds_status ON builds(status);
    CREATE INDEX IF NOT EXISTS idx_build_logs_build_id ON build_logs(build_id);
  `);

  const now = new Date().toISOString();

  // Ensure default settings exist
  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)
  `);
  for (const [key, value] of Object.entries(config.defaultSettings)) {
    insertSetting.run(key, value, now);
  }

  // Recover any stale RUNNING/QUEUED builds from an unexpected server restart
  db.prepare(`
    UPDATE builds
    SET status = 'FAILURE',
        completed_at = COALESCE(completed_at, ?),
        console_output = console_output || '\n[ERROR] Build interrupted due to Controller restart.'
    WHERE status IN ('QUEUED', 'RUNNING')
  `).run(now);
  db.prepare(`UPDATE jobs SET status = 'IDLE' WHERE status = 'RUNNING'`).run();
  db.prepare(`UPDATE agents SET status = 'ONLINE', availability = 'AVAILABLE' WHERE status = 'BUSY'`).run();

  // Seed initial sample records only when database is fresh
  const agentCount = (db.prepare('SELECT COUNT(*) as count FROM agents').get() as { count: number }).count;
  const jobCount = (db.prepare('SELECT COUNT(*) as count FROM jobs').get() as { count: number }).count;

  if (agentCount === 0 && jobCount === 0) {
    seedInitialData(now);
  }
}

function seedInitialData(now: string): void {
  const db = getDb();

  const insertAgent = db.prepare(`
    INSERT INTO agents (name, operating_system, label, status, connection_type, availability, last_seen, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertJob = db.prepare(`
    INSERT INTO jobs (name, description, command, agent_label, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertBuild = db.prepare(`
    INSERT INTO builds (job_id, agent_id, status, execution_mode, console_output, started_at, completed_at, duration, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLog = db.prepare(`
    INSERT INTO build_logs (build_id, source, level, message, timestamp)
    VALUES (?, ?, ?, ?, ?)
  `);

  const tMinus15m = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const tMinus10m = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const tMinus5m = new Date(Date.now() - 5 * 60 * 1000).toISOString();

  const transaction = db.transaction(() => {
    const a1 = insertAgent.run(
      'linux-builder-01',
      'Ubuntu 22.04 LTS (x86_64)',
      'linux docker node',
      'ONLINE',
      'JNLP',
      'AVAILABLE',
      now,
      tMinus15m
    ).lastInsertRowid as number;

    const a2 = insertAgent.run(
      'linux-builder-02',
      'Debian 12 Bookworm (x86_64)',
      'linux python',
      'ONLINE',
      'SSH',
      'AVAILABLE',
      now,
      tMinus15m
    ).lastInsertRowid as number;

    insertAgent.run(
      'macos-arm64-01',
      'macOS 14 Sonoma (arm64)',
      'macos swift',
      'ONLINE',
      'WEBSOCKET',
      'AVAILABLE',
      now,
      tMinus15m
    );

    insertAgent.run(
      'windows-ci-01',
      'Windows Server 2022',
      'windows dotnet',
      'OFFLINE',
      'JNLP',
      'UNAVAILABLE',
      tMinus15m,
      tMinus15m
    );

    const j1 = insertJob.run(
      'web-frontend-ci',
      'Install dependencies, lint TypeScript, and build production bundle.',
      'echo "Starting frontend pipeline"\nnpm ci\nnpm run lint\nnpm run build',
      'linux',
      'IDLE',
      tMinus15m
    ).lastInsertRowid as number;

    const j2 = insertJob.run(
      'api-integration-tests',
      'Run Python backend integration test suite against simulated fixtures.',
      'echo "Preparing test workspace"\npython --version\npytest tests/integration',
      'python',
      'IDLE',
      tMinus15m
    ).lastInsertRowid as number;

    insertJob.run(
      'macos-artifact-sign',
      'Verify Swift toolchain and package signed macOS archive.',
      'echo "Verifying signing identity"\nuname -m\necho "Archive signed successfully"',
      'macos',
      'IDLE',
      tMinus15m
    );

    const j4 = insertJob.run(
      'smoke-failure-check',
      'Demonstrates real failure handling when a build step exits with non-zero code.',
      'echo "Running pre-deploy smoke check"\necho "Simulating failed assertion"\nexit 1',
      'linux',
      'IDLE',
      tMinus15m
    ).lastInsertRowid as number;

    // Seed Build #1 (SUCCESS)
    const b1Logs: Array<{ source: string; level: string; message: string; ts: string }> = [
      { source: 'CONTROLLER', level: 'INFO', message: 'Build #1 queued for job "web-frontend-ci" (label: linux).', ts: tMinus15m },
      { source: 'REMOTING', level: 'INFO', message: 'Opening simulated JNLP Remoting channel to agent "linux-builder-01".', ts: tMinus15m },
      { source: 'AGENT', level: 'INFO', message: 'Agent "linux-builder-01" accepted workspace allocation (/var/jenkins/workspace/web-frontend-ci).', ts: tMinus15m },
      { source: 'EXECUTION', level: 'INFO', message: '[SIMULATED] $ echo "Starting frontend pipeline" -> Starting frontend pipeline', ts: tMinus15m },
      { source: 'EXECUTION', level: 'INFO', message: '[SIMULATED] $ npm ci -> added 312 packages in 0.4s', ts: tMinus15m },
      { source: 'EXECUTION', level: 'INFO', message: '[SIMULATED] $ npm run lint -> tsc --noEmit passed with 0 errors', ts: tMinus15m },
      { source: 'EXECUTION', level: 'INFO', message: '[SIMULATED] $ npm run build -> dist/ bundle generated (418 kB)', ts: tMinus15m },
      { source: 'CONTROLLER', level: 'INFO', message: 'Build #1 completed with result SUCCESS in 1420 ms.', ts: tMinus15m },
    ];
    const b1Console = b1Logs.map((l) => `[${l.ts}] [${l.source}] ${l.message}`).join('\n');
    const b1Id = insertBuild.run(j1, a1, 'SUCCESS', 'SIMULATION', b1Console, tMinus15m, tMinus15m, 1420, tMinus15m).lastInsertRowid as number;
    for (const l of b1Logs) {
      insertLog.run(b1Id, l.source, l.level, l.message, l.ts);
    }

    // Seed Build #2 (SUCCESS)
    const b2Logs: Array<{ source: string; level: string; message: string; ts: string }> = [
      { source: 'CONTROLLER', level: 'INFO', message: 'Build #2 queued for job "api-integration-tests" (label: python).', ts: tMinus10m },
      { source: 'REMOTING', level: 'INFO', message: 'Opening simulated SSH Remoting channel to agent "linux-builder-02".', ts: tMinus10m },
      { source: 'AGENT', level: 'INFO', message: 'Agent "linux-builder-02" ready on Debian 12 Bookworm (x86_64).', ts: tMinus10m },
      { source: 'EXECUTION', level: 'INFO', message: '[SIMULATED] $ echo "Preparing test workspace" -> Preparing test workspace', ts: tMinus10m },
      { source: 'EXECUTION', level: 'INFO', message: '[SIMULATED] $ python --version -> Python 3.12.4', ts: tMinus10m },
      { source: 'EXECUTION', level: 'INFO', message: '[SIMULATED] $ pytest tests/integration -> 24 passed in 0.89s', ts: tMinus10m },
      { source: 'CONTROLLER', level: 'INFO', message: 'Build #2 completed with result SUCCESS in 1180 ms.', ts: tMinus10m },
    ];
    const b2Console = b2Logs.map((l) => `[${l.ts}] [${l.source}] ${l.message}`).join('\n');
    const b2Id = insertBuild.run(j2, a2, 'SUCCESS', 'SIMULATION', b2Console, tMinus10m, tMinus10m, 1180, tMinus10m).lastInsertRowid as number;
    for (const l of b2Logs) {
      insertLog.run(b2Id, l.source, l.level, l.message, l.ts);
    }

    // Seed Build #3 (FAILURE)
    const b3Logs: Array<{ source: string; level: string; message: string; ts: string }> = [
      { source: 'CONTROLLER', level: 'INFO', message: 'Build #3 queued for job "smoke-failure-check" (label: linux).', ts: tMinus5m },
      { source: 'REMOTING', level: 'INFO', message: 'Opening simulated JNLP Remoting channel to agent "linux-builder-01".', ts: tMinus5m },
      { source: 'AGENT', level: 'INFO', message: 'Agent "linux-builder-01" accepted execution request.', ts: tMinus5m },
      { source: 'EXECUTION', level: 'INFO', message: '[SIMULATED] $ echo "Running pre-deploy smoke check" -> Running pre-deploy smoke check', ts: tMinus5m },
      { source: 'EXECUTION', level: 'INFO', message: '[SIMULATED] $ echo "Simulating failed assertion" -> Simulating failed assertion', ts: tMinus5m },
      { source: 'ERROR', level: 'ERROR', message: '[SIMULATED] Command "exit 1" terminated with non-zero exit code 1.', ts: tMinus5m },
      { source: 'CONTROLLER', level: 'ERROR', message: 'Build #3 completed with result FAILURE in 890 ms.', ts: tMinus5m },
    ];
    const b3Console = b3Logs.map((l) => `[${l.ts}] [${l.source}] ${l.message}`).join('\n');
    const b3Id = insertBuild.run(j4, a1, 'FAILURE', 'SIMULATION', b3Console, tMinus5m, tMinus5m, 890, tMinus5m).lastInsertRowid as number;
    for (const l of b3Logs) {
      insertLog.run(b3Id, l.source, l.level, l.message, l.ts);
    }
  });

  transaction();
}
