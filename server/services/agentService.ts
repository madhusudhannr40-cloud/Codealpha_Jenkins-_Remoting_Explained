import { getDb } from '../db/database.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { Agent, AgentAvailability, AgentStatus, ConnectionType } from '../types/models.ts';

const VALID_STATUSES: AgentStatus[] = ['ONLINE', 'OFFLINE', 'BUSY'];
const VALID_CONNECTIONS: ConnectionType[] = ['JNLP', 'SSH', 'WEBSOCKET'];

function deriveAvailability(status: AgentStatus): AgentAvailability {
  if (status === 'ONLINE') return 'AVAILABLE';
  if (status === 'BUSY') return 'BUSY';
  return 'UNAVAILABLE';
}

export interface AgentInput {
  name?: string;
  operating_system?: string;
  label?: string;
  status?: AgentStatus;
  connection_type?: ConnectionType;
}

export function listAgents(): Agent[] {
  const db = getDb();
  return db.prepare('SELECT * FROM agents ORDER BY id DESC').all() as Agent[];
}

export function getAgentById(id: number): Agent {
  const db = getDb();
  const agent = db.prepare('SELECT * FROM agents WHERE id = ?').get(id) as Agent | undefined;
  if (!agent) {
    throw new AppError(404, `Agent with ID ${id} not found.`);
  }
  return agent;
}

export function createAgent(input: AgentInput): Agent {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const operatingSystem = typeof input.operating_system === 'string' ? input.operating_system.trim() : '';
  const label = typeof input.label === 'string' ? input.label.trim() : '';
  const status: AgentStatus = input.status ?? 'ONLINE';
  const connectionType: ConnectionType = input.connection_type ?? 'JNLP';

  if (!name || name.length < 2 || name.length > 80) {
    throw new AppError(400, 'Agent name must be between 2 and 80 characters.');
  }
  if (!operatingSystem || operatingSystem.length < 2 || operatingSystem.length > 100) {
    throw new AppError(400, 'Operating system is required (2–100 characters).');
  }
  if (!label || label.length < 1 || label.length > 120) {
    throw new AppError(400, 'At least one agent label is required.');
  }
  if (!VALID_STATUSES.includes(status)) {
    throw new AppError(400, `Invalid agent status. Allowed: ${VALID_STATUSES.join(', ')}.`);
  }
  if (!VALID_CONNECTIONS.includes(connectionType)) {
    throw new AppError(400, `Invalid connection type. Allowed: ${VALID_CONNECTIONS.join(', ')}.`);
  }

  const now = new Date().toISOString();
  const availability = deriveAvailability(status);
  const db = getDb();

  const result = db.prepare(`
    INSERT INTO agents (name, operating_system, label, status, connection_type, availability, last_seen, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, operatingSystem, label, status, connectionType, availability, now, now);

  return getAgentById(result.lastInsertRowid as number);
}

export function updateAgent(id: number, input: AgentInput): Agent {
  const existing = getAgentById(id);

  const name = input.name !== undefined ? String(input.name).trim() : existing.name;
  const operatingSystem =
    input.operating_system !== undefined ? String(input.operating_system).trim() : existing.operating_system;
  const label = input.label !== undefined ? String(input.label).trim() : existing.label;
  const status: AgentStatus = input.status !== undefined ? input.status : existing.status;
  const connectionType: ConnectionType =
    input.connection_type !== undefined ? input.connection_type : existing.connection_type;

  if (!name || name.length < 2 || name.length > 80) {
    throw new AppError(400, 'Agent name must be between 2 and 80 characters.');
  }
  if (!operatingSystem || operatingSystem.length < 2 || operatingSystem.length > 100) {
    throw new AppError(400, 'Operating system is required (2–100 characters).');
  }
  if (!label || label.length < 1 || label.length > 120) {
    throw new AppError(400, 'At least one agent label is required.');
  }
  if (!VALID_STATUSES.includes(status)) {
    throw new AppError(400, `Invalid agent status. Allowed: ${VALID_STATUSES.join(', ')}.`);
  }
  if (!VALID_CONNECTIONS.includes(connectionType)) {
    throw new AppError(400, `Invalid connection type. Allowed: ${VALID_CONNECTIONS.join(', ')}.`);
  }

  const availability = deriveAvailability(status);
  const lastSeen = status !== 'OFFLINE' ? new Date().toISOString() : existing.last_seen;

  const db = getDb();
  db.prepare(`
    UPDATE agents
    SET name = ?, operating_system = ?, label = ?, status = ?, connection_type = ?, availability = ?, last_seen = ?
    WHERE id = ?
  `).run(name, operatingSystem, label, status, connectionType, availability, lastSeen, id);

  return getAgentById(id);
}

export function deleteAgent(id: number): { deleted: boolean; id: number } {
  const existing = getAgentById(id);
  if (existing.status === 'BUSY') {
    throw new AppError(409, `Cannot delete agent "${existing.name}" while it is executing a build.`);
  }
  const db = getDb();
  db.prepare('DELETE FROM agents WHERE id = ?').run(id);
  return { deleted: true, id };
}

export function pingAgent(id: number): Agent {
  const existing = getAgentById(id);
  if (existing.status === 'OFFLINE') {
    throw new AppError(409, `Agent "${existing.name}" is OFFLINE and cannot respond to a Remoting heartbeat.`);
  }
  const now = new Date().toISOString();
  const db = getDb();
  db.prepare('UPDATE agents SET last_seen = ? WHERE id = ?').run(now, id);
  return getAgentById(id);
}

export function findAvailableAgentForLabel(requiredLabel: string): Agent | null {
  const db = getDb();
  const candidates = db
    .prepare("SELECT * FROM agents WHERE status = 'ONLINE' AND availability = 'AVAILABLE' ORDER BY id ASC")
    .all() as Agent[];

  const normalizedReq = requiredLabel.trim().toLowerCase();
  if (!normalizedReq || normalizedReq === 'any' || normalizedReq === '*') {
    return candidates[0] ?? null;
  }

  const requiredTokens = normalizedReq.split(/[\s,]+/).filter(Boolean);
  for (const agent of candidates) {
    const agentLabels = agent.label
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean);
    const matchesAll = requiredTokens.every((token) => agentLabels.includes(token));
    if (matchesAll) {
      return agent;
    }
  }

  return null;
}

export function setAgentExecutionState(id: number, status: AgentStatus): void {
  const db = getDb();
  const availability = deriveAvailability(status);
  const now = new Date().toISOString();
  db.prepare('UPDATE agents SET status = ?, availability = ?, last_seen = ? WHERE id = ?').run(
    status,
    availability,
    now,
    id
  );
}
