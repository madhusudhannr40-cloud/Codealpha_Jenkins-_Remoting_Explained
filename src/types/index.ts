export type AgentStatus = 'ONLINE' | 'OFFLINE' | 'BUSY';
export type ConnectionType = 'JNLP' | 'SSH' | 'WEBSOCKET';
export type AgentAvailability = 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE';
export type JobStatus = 'IDLE' | 'RUNNING' | 'DISABLED';
export type BuildStatus = 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'FAILURE';
export type LogSource = 'CONTROLLER' | 'REMOTING' | 'AGENT' | 'EXECUTION' | 'ERROR';
export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

export interface Agent {
  id: number;
  name: string;
  operating_system: string;
  label: string;
  status: AgentStatus;
  connection_type: ConnectionType;
  availability: AgentAvailability;
  last_seen: string;
  created_at: string;
}

export interface AgentPayload {
  name: string;
  operating_system: string;
  label: string;
  status: AgentStatus;
  connection_type: ConnectionType;
}

export interface Job {
  id: number;
  name: string;
  description: string;
  command: string;
  agent_label: string;
  status: JobStatus;
  created_at: string;
}

export interface JobPayload {
  name: string;
  description: string;
  command: string;
  agent_label: string;
  status: JobStatus;
}

export interface Build {
  id: number;
  job_id: number;
  agent_id: number | null;
  status: BuildStatus;
  execution_mode: string;
  console_output: string;
  started_at: string | null;
  completed_at: string | null;
  duration: number | null;
  created_at: string;
  job_name?: string;
  agent_name?: string | null;
  agent_label?: string;
}

export interface BuildLogEntry {
  id: number;
  build_id: number;
  source: LogSource;
  level: LogLevel;
  message: string;
  timestamp: string;
}

export interface SystemSettings {
  controller_name: string;
  controller_url: string;
  execution_mode: string;
  step_delay_ms: string;
  build_timeout_sec: string;
  heartbeat_interval_sec: string;
  strict_command_validation: string;
}

export interface DashboardSummary {
  metrics: {
    totalAgents: number;
    onlineAgents: number;
    offlineAgents: number;
    busyAgents: number;
    totalJobs: number;
    totalBuilds: number;
    successfulBuilds: number;
    failedBuilds: number;
    runningBuilds: number;
    queuedBuilds: number;
    successRate: number;
  };
  agents: Agent[];
  recentBuilds: Build[];
  settings: SystemSettings;
}

export type AppPage = 'dashboard' | 'agents' | 'jobs' | 'builds' | 'logs' | 'settings';
