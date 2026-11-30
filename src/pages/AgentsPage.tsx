import {
  Activity,
  AlertCircle,
  Edit2,
  Eye,
  LayoutGrid,
  List,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StatusBadge } from '../components/StatusBadge';
import { agentApi } from '../services/api';
import type { Agent, AgentPayload, AgentStatus, ConnectionType } from '../types';
import { formatTimestamp } from '../utils/formatters';

interface AgentsPageProps {
  triggerNewModal?: number;
}

const EMPTY_FORM: AgentPayload = {
  name: '',
  operating_system: 'Ubuntu 22.04 LTS (x86_64)',
  label: 'linux',
  status: 'ONLINE',
  connection_type: 'JNLP',
};

const AGENT_PRESETS: Array<{ label: string; values: Partial<AgentPayload> }> = [
  {
    label: 'Ubuntu Docker Runner',
    values: {
      name: 'ubuntu-docker-01',
      operating_system: 'Ubuntu 22.04 LTS (x86_64)',
      label: 'linux docker node',
      connection_type: 'JNLP',
      status: 'ONLINE',
    },
  },
  {
    label: 'macOS ARM64 Builder',
    values: {
      name: 'macos-runner-01',
      operating_system: 'macOS 14 Sonoma (arm64)',
      label: 'macos swift',
      connection_type: 'WEBSOCKET',
      status: 'ONLINE',
    },
  },
  {
    label: 'Windows .NET Agent',
    values: {
      name: 'windows-dotnet-01',
      operating_system: 'Windows Server 2022',
      label: 'windows dotnet',
      connection_type: 'SSH',
      status: 'ONLINE',
    },
  },
];

export function AgentsPage({ triggerNewModal }: AgentsPageProps) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AgentStatus>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [formData, setFormData] = useState<AgentPayload>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [detailAgent, setDetailAgent] = useState<Agent | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Agent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pingingId, setPingingId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await agentApi.list();
      setAgents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load agents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  useEffect(() => {
    if (triggerNewModal && triggerNewModal > 0) {
      openCreateModal();
    }
  }, [triggerNewModal]);

  const openCreateModal = () => {
    setEditingAgent(null);
    setFormData(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (agent: Agent) => {
    setEditingAgent(agent);
    setFormData({
      name: agent.name,
      operating_system: agent.operating_system,
      label: agent.label,
      status: agent.status,
      connection_type: agent.connection_type,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (formData.name.trim().length < 2) {
      setFormError('Agent name must be at least 2 characters.');
      return;
    }
    if (formData.operating_system.trim().length < 2) {
      setFormError('Operating system is required.');
      return;
    }
    if (formData.label.trim().length < 1) {
      setFormError('At least one label is required.');
      return;
    }

    setSaving(true);
    try {
      if (editingAgent) {
        await agentApi.update(editingAgent.id, formData);
        setNotice(`Updated simulated agent "${formData.name.trim()}".`);
      } else {
        await agentApi.create(formData);
        setNotice(`Registered simulated agent "${formData.name.trim()}".`);
      }
      setFormOpen(false);
      await loadAgents();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save agent.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await agentApi.remove(deleteTarget.id);
      setNotice(`Removed agent "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadAgents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete agent.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handlePing = async (agent: Agent) => {
    setPingingId(agent.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await agentApi.ping(agent.id);
      setAgents((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setNotice(`Simulated ${updated.connection_type} heartbeat succeeded for "${updated.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Heartbeat failed.');
    } finally {
      setPingingId(null);
    }
  };

  const handleToggleOnline = async (agent: Agent) => {
    if (agent.status === 'BUSY') return;
    const nextStatus: AgentStatus = agent.status === 'ONLINE' ? 'OFFLINE' : 'ONLINE';
    setTogglingId(agent.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await agentApi.update(agent.id, { status: nextStatus });
      setAgents((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setNotice(`Agent "${updated.name}" is now ${updated.status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle agent status.');
    } finally {
      setTogglingId(null);
    }
  };

  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.operating_system.toLowerCase().includes(q) ||
        a.label.toLowerCase().includes(q) ||
        a.connection_type.toLowerCase().includes(q)
      );
    });
  }, [agents, search, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, OS, label, connection..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
            {(['ALL', 'ONLINE', 'BUSY', 'OFFLINE'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'ALL' ? 'All' : status}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Agent</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-xs font-medium underline shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-4">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-medium underline shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Simulation Note */}
      <p className="text-xs text-slate-500">
        Agents below run in Safe Simulation Mode (JNLP, SSH, and WebSocket channels are emulated by the Controller).
      </p>

      {/* Content */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filteredAgents.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">No matching agents found</h3>
          <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
            {agents.length === 0
              ? 'Register a simulated Jenkins agent node to accept and execute scheduled jobs.'
              : 'Try clearing your search query or switching the status filter.'}
          </p>
          {agents.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Agent</span>
            </button>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Agent Name</th>
                  <th className="py-3 px-4">Operating System</th>
                  <th className="py-3 px-4">Labels</th>
                  <th className="py-3 px-4">Connection</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Availability</th>
                  <th className="py-3 px-4">Last Seen</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredAgents.map((agent) => (
                  <tr key={agent.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">{agent.name}</td>
                    <td className="py-3 px-4 text-slate-600">{agent.operating_system}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">{agent.label}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {agent.connection_type} · Simulated
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={agent.status} />
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {agent.availability}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(agent.last_seen)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={togglingId === agent.id || agent.status === 'BUSY'}
                          onClick={() => void handleToggleOnline(agent)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors disabled:opacity-50 ${
                            agent.status === 'ONLINE'
                              ? 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
                              : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                          }`}
                          title={agent.status === 'ONLINE' ? 'Take Offline' : 'Bring Online'}
                        >
                          <Power className="w-3 h-3" />
                          <span>{agent.status === 'ONLINE' ? 'Go Offline' : 'Go Online'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailAgent(agent)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                          title="View Details"
                          aria-label={`View details for ${agent.name}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={pingingId === agent.id}
                          onClick={() => void handlePing(agent)}
                          className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md disabled:opacity-50"
                          title="Test Heartbeat"
                          aria-label={`Ping ${agent.name}`}
                        >
                          <Activity className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(agent)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                          title="Edit Agent"
                          aria-label={`Edit ${agent.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(agent)}
                          className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md"
                          title="Delete Agent"
                          aria-label={`Delete ${agent.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredAgents.map((agent) => (
            <div key={agent.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{agent.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{agent.operating_system}</p>
                  </div>
                  <StatusBadge status={agent.status} />
                </div>

                <dl className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Labels</dt>
                    <dd className="font-mono text-slate-800">{agent.label}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Connection Type</dt>
                    <dd className="text-slate-800">{agent.connection_type} (Simulated)</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Availability</dt>
                    <dd className="font-medium text-slate-800">{agent.availability}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Last Seen</dt>
                    <dd className="text-slate-700 tabular-nums">{formatTimestamp(agent.last_seen)}</dd>
                  </div>
                </dl>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={togglingId === agent.id || agent.status === 'BUSY'}
                  onClick={() => void handleToggleOnline(agent)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border disabled:opacity-50 whitespace-nowrap ${
                    agent.status === 'ONLINE'
                      ? 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
                      : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  <Power className="w-3 h-3" />
                  <span>{agent.status === 'ONLINE' ? 'Go Offline' : 'Go Online'}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailAgent(agent)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    Details
                  </button>
                  <button
                    type="button"
                    disabled={pingingId === agent.id}
                    onClick={() => void handlePing(agent)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                  >
                    Ping
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(agent)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(agent)}
                    className="px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 whitespace-nowrap"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingAgent ? `Edit Agent: ${editingAgent.name}` : 'Register Simulated Agent'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
              {!editingAgent && (
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-2">Quick Setup Presets</div>
                  <div className="flex flex-wrap gap-2">
                    {AGENT_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setFormData({ ...EMPTY_FORM, ...preset.values })}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-3.5 py-2.5 text-sm">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Agent Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. linux-runner-03"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Operating System</label>
                <input
                  type="text"
                  required
                  value={formData.operating_system}
                  onChange={(e) => setFormData({ ...formData, operating_system: e.target.value })}
                  placeholder="e.g. Ubuntu 22.04 LTS (x86_64)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Agent Labels (space-separated)
                </label>
                <input
                  type="text"
                  required
                  value={formData.label}
                  onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                  placeholder="e.g. linux docker node"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Connection Type</label>
                  <select
                    value={formData.connection_type}
                    onChange={(e) =>
                      setFormData({ ...formData, connection_type: e.target.value as ConnectionType })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="JNLP">JNLP (Simulated)</option>
                    <option value="SSH">SSH (Simulated)</option>
                    <option value="WEBSOCKET">WebSocket (Simulated)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as AgentStatus })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="ONLINE">ONLINE</option>
                    <option value="OFFLINE">OFFLINE</option>
                    <option value="BUSY">BUSY</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingAgent ? 'Save Changes' : 'Register Agent'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailAgent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg p-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{detailAgent.name}</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Agent ID #{detailAgent.id} · Simulated Remoting Node
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailAgent(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label="Close details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <dl className="mt-5 divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Status</dt>
                <dd>
                  <StatusBadge status={detailAgent.status} />
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Availability</dt>
                <dd className="font-medium text-slate-900">{detailAgent.availability}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Operating System</dt>
                <dd className="text-slate-900">{detailAgent.operating_system}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Labels</dt>
                <dd className="font-mono text-xs text-slate-900">{detailAgent.label}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Connection Protocol</dt>
                <dd className="text-slate-900">{detailAgent.connection_type} (Simulated Transport)</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Last Seen</dt>
                <dd className="text-slate-900 tabular-nums">{formatTimestamp(detailAgent.last_seen)}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">Registered At</dt>
                <dd className="text-slate-900 tabular-nums">{formatTimestamp(detailAgent.created_at)}</dd>
              </div>
            </dl>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  const target = detailAgent;
                  setDetailAgent(null);
                  openEditModal(target);
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Edit Agent
              </button>
              <button
                type="button"
                onClick={() => setDetailAgent(null)}
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Agent"
        description={`Are you sure you want to remove "${deleteTarget?.name ?? ''}"? Past builds assigned to this agent will retain their logs but show as unassigned.`}
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
