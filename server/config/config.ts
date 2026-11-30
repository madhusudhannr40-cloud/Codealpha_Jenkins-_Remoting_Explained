import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

export const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  dbPath: process.env.SQLITE_DB_PATH
    ? path.resolve(PROJECT_ROOT, process.env.SQLITE_DB_PATH)
    : path.join(PROJECT_ROOT, 'data', 'jenkins_remoting.db'),
  projectRoot: PROJECT_ROOT,
  defaultSettings: {
    controller_name: 'jenkins-controller-primary',
    controller_url: 'http://localhost:3000',
    execution_mode: 'SIMULATION',
    step_delay_ms: '350',
    build_timeout_sec: '120',
    heartbeat_interval_sec: '30',
    strict_command_validation: 'true',
  },
};
