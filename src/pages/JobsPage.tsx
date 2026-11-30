import {
  AlertCircle,
  Edit2,
  Eye,
  Play,
  Plus,
  Search,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StatusBadge } from '../components/StatusBadge';
import { agentApi, buildApi, jobApi } from '../services/api';
import type { Agent, AppPage, Build, Job, JobPayload, JobStatus } from '../types';
import { formatTimestamp } from '../utils/formatters';

interface JobsPageProps {
  onNavigate: (page: AppPage, options?: { buildId?: number }) => void;
  triggerNewModal?: number;
}

const EMPTY_JOB: JobPayload = {
  name: '',
  description: '',
  command: 'echo "Checking environment"\nnpm test\nnpm run build',
  agent_label: 'linux',
  status: 'IDLE',
};

const JOB_TEMPLATES: Array<{ label: string; values: Partial<JobPayload> }> = [
  {
    label: 'Frontend CI',
    values: {
      name: 'frontend-ci-build',
      description: 'Install dependencies, run unit tests, and bundle assets.',
      command: 'echo "Starting frontend build"\nnpm ci\nnpm test\nnpm run build',
      agent_label: 'linux',
      status: 'IDLE',
    },
  },
  {
    label: 'Python Test Suite',
    values: {
      name: 'python-api-tests',
      description: 'Verify Python runtime and run pytest integration checks.',
      command: 'echo "Checking Python runtime"\npython --version\npytest tests/',
      agent_label: 'python',
      status: 'IDLE',
    },
  },
  {
    label: 'Docker Package',
    values: {
      name: 'docker-image-release',
      description: 'Build container image and verify git revision.',
      command: 'git rev-parse --short HEAD\ndocker build -t app:latest .\necho "Container packaged"',
      agent_label: 'docker',
      status: 'IDLE',
    },
  },
  {
    label: 'Failure Demo',
    values: {
      name: 'failure-check-demo',
      description: 'Demonstrates accurate FAILURE detection on non-zero exit.',
      command: 'echo "Running pre-flight check"\nexit 1',
      agent_label: 'any',
      status: 'IDLE',
    },
  },
];

export function JobsPage({ onNavigate, triggerNewModal }: JobsPageProps) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [triggeredBuild, setTriggeredBuild] = useState<Build | null>(null);

  const [search, setSearch] = useState('');
  const [labelFilter, setLabelFilter] = useState('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [formData, setFormData] = useState<JobPayload>(EMPTY_JOB);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [detailJob, setDetailJob] = useState<Job | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Job | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [runningJobId, setRunningJobId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jobList, agentList] = await Promise.all([jobApi.list(), agentApi.list()]);
      setJobs(jobList);
      setAgents(agentList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load jobs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (triggerNewModal && triggerNewModal > 0) {
      openCreateModal();
    }
  }, [triggerNewModal]);

  const availableLabels = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((j) => set.add(j.agent_label));
    return ['ALL', ...Array.from(set)];
  }, [jobs]);

  const labelQuickOptions = useMemo(() => {
    const tokens = Array.from(
      new Set(['any', ...agents.flatMap((a) => a.label.split(/[\s,]+/).filter(Boolean))])
    );
    return tokens.map((token) => {
      const matchingOnline =
        token === 'any'
          ? agents.filter((a) => a.status === 'ONLINE').length
          : agents.filter(
              (a) =>
                a.status === 'ONLINE' &&
                a.label
                  .toLowerCase()
                  .split(/[\s,]+/)
                  .includes(token.toLowerCase())
            ).length;
      return { token, matchingOnline };
    });
  }, [agents]);

  const openCreateModal = () => {
    setEditingJob(null);
    setFormData(EMPTY_JOB);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (job: Job) => {
    setEditingJob(job);
    setFormData({
      name: job.name,
      description: job.description,
      command: job.command,
      agent_label: job.agent_label,
      status: job.status,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (formData.name.trim().length < 2) {
      setFormError('Job name must be at least 2 characters.');
      return;
    }
    if (formData.command.trim().length < 1) {
      setFormError('Build script or command is required.');
      return;
    }
    if (formData.agent_label.trim().length < 1) {
      setFormError('Target agent label is required (e.g., "linux" or "any").');
      return;
    }

    setSaving(true);
    try {
      if (editingJob) {
        await jobApi.update(editingJob.id, formData);
      } else {
        await jobApi.create(formData);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save job.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunJob = async (job: Job) => {
    setRunningJobId(job.id);
    setError(null);
    setTriggeredBuild(null);
    try {
      const build = await buildApi.run(job.id);
      setTriggeredBuild(build);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger job build.');
    } finally {
      setRunningJobId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await jobApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete job.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (labelFilter !== 'ALL' && job.agent_label !== labelFilter) return false;
      if (!q) return true;
      return (
        job.name.toLowerCase().includes(q) ||
        job.description.toLowerCase().includes(q) ||
        job.agent_label.toLowerCase().includes(q) ||
        job.command.toLowerCase().includes(q)
      );
    });
  }, [jobs, search, labelFilter]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search job name, script, label..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <select
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            aria-label="Filter by agent label"
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          >
            {availableLabels.map((lbl) => (
              <option key={lbl} value={lbl}>
                {lbl === 'ALL' ? 'All Agent Labels' : `Label: ${lbl}`}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Create Job</span>
        </button>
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

      {triggeredBuild && (
        <div className="bg-blue-50 border border-blue-200 text-blue-950 rounded-xl px-4 py-3 text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            Build <span className="font-mono font-semibold">#{triggeredBuild.id}</span> for{' '}
            <span className="font-semibold">{triggeredBuild.job_name}</span> is{' '}
            <span className="font-semibold">{triggeredBuild.status}</span>
            {triggeredBuild.agent_name ? ` on agent "${triggeredBuild.agent_name}".` : '.'}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('logs', { buildId: triggeredBuild.id })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Inspect Build Logs</span>
          </button>
        </div>
      )}

      {/* Jobs Table */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">No jobs configured</h3>
          <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
            {jobs.length === 0
              ? 'Create your first build job with a command script and target agent label.'
              : 'No jobs match your current search or label filter.'}
          </p>
          {jobs.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Job</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Job Name</th>
                  <th className="py-3 px-4">Build Command Preview</th>
                  <th className="py-3 px-4">Agent Label</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-semibold text-slate-900">{job.name}</div>
                      <div className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                        {job.description || 'No description'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-sm">
                      <code className="block text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded px-2.5 py-1 truncate">
                        {job.command.split('\n')[0]}
                      </code>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {job.agent_label}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(job.created_at)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={runningJobId === job.id || job.status !== 'IDLE'}
                          onClick={() => void handleRunJob(job)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
                        >
                          <Play className="w-3 h-3" />
                          <span>{runningJobId === job.id ? 'Starting...' : 'Run Job'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailJob(job)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                          title="View Job Details"
                          aria-label={`View details for ${job.name}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(job)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                          title="Edit Job"
                          aria-label={`Edit ${job.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(job)}
                          className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md"
                          title="Delete Job"
                          aria-label={`Delete ${job.name}`}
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
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingJob ? `Edit Job: ${editingJob.name}` : 'Create Build Job'}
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
              {!editingJob && (
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-2">Start from a Template</div>
                  <div className="flex flex-wrap gap-2">
                    {JOB_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => setFormData({ ...EMPTY_JOB, ...tpl.values })}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        {tpl.label}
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
                <label className="block text-sm font-medium text-slate-700 mb-1">Job Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. billing-service-ci"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe what this job builds or validates"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Assign Agent Label
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.agent_label}
                    onChange={(e) => setFormData({ ...formData, agent_label: e.target.value })}
                    placeholder="e.g. linux, python, macos, or any"
                    list="agent-label-suggestions"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <datalist id="agent-label-suggestions">
                    {labelQuickOptions.map((item) => (
                      <option key={item.token} value={item.token} />
                    ))}
                  </datalist>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {labelQuickOptions.slice(0, 6).map((item) => (
                      <button
                        key={item.token}
                        type="button"
                        onClick={() => setFormData({ ...formData, agent_label: item.token })}
                        className={`px-2 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                          formData.agent_label.trim().toLowerCase() === item.token.toLowerCase()
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {item.token} ({item.matchingOnline} online)
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Job Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as JobStatus })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="IDLE">IDLE (Enabled)</option>
                    <option value="DISABLED">DISABLED</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-700">
                    Command / Build Script (Simulated Sandbox)
                  </label>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setFormData({
                          ...formData,
                          command: 'echo "Building artifacts"\nnpm ci\nnpm test\nnpm run build',
                        })
                      }
                      className="text-blue-700 hover:underline"
                    >
                      Load Passing Example
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData({
                          ...formData,
                          command: 'echo "Running check"\nexit 1',
                        })
                      }
                      className="text-red-700 hover:underline"
                    >
                      Load Failing Example
                    </button>
                  </div>
                </div>
                <textarea
                  required
                  rows={5}
                  value={formData.command}
                  onChange={(e) => setFormData({ ...formData, command: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Commands run in Safe Simulation Mode. Scripts with non-zero exits (e.g.{' '}
                  <code className="font-mono">exit 1</code>, <code className="font-mono">false</code>) or unknown
                  commands accurately mark the build as FAILURE.
                </p>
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
                  {saving ? 'Saving...' : editingJob ? 'Save Changes' : 'Create Job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-lg p-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{detailJob.name}</h2>
                <p className="mt-0.5 text-xs text-slate-500">Job ID #{detailJob.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailJob(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label="Close job details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div>
                <div className="text-xs font-medium text-slate-500">Description</div>
                <p className="mt-1 text-slate-800">{detailJob.description || 'No description provided.'}</p>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-2">
                <div>
                  <div className="text-xs font-medium text-slate-500">Agent Label</div>
                  <div className="mt-1 font-mono text-xs text-slate-900">{detailJob.agent_label}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Status</div>
                  <div className="mt-1">
                    <StatusBadge status={detailJob.status} />
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Created</div>
                  <div className="mt-1 text-xs text-slate-800 tabular-nums">
                    {formatTimestamp(detailJob.created_at)}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500 mb-1.5">Build Script</div>
                <pre className="p-3.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed">
                  {detailJob.command}
                </pre>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  const job = detailJob;
                  setDetailJob(null);
                  void handleRunJob(job);
                }}
                disabled={detailJob.status !== 'IDLE'}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run Job</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailJob(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Job"
        description={`Are you sure you want to delete job "${deleteTarget?.name ?? ''}"? All historical builds and logs for this job will also be removed.`}
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
