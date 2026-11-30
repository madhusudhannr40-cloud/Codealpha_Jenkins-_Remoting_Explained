import { AlertCircle, Play, RefreshCw, Search, Terminal } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { buildApi, jobApi } from '../services/api';
import type { AppPage, Build, BuildStatus, Job } from '../types';
import { formatDuration, formatTimestamp } from '../utils/formatters';

interface BuildsPageProps {
  onNavigate: (page: AppPage, options?: { buildId?: number }) => void;
}

export function BuildsPage({ onNavigate }: BuildsPageProps) {
  const [builds, setBuilds] = useState<Build[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [triggering, setTriggering] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'ALL' | BuildStatus>('ALL');
  const [search, setSearch] = useState('');

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [buildList, jobList] = await Promise.all([buildApi.list(), jobApi.list()]);
      setBuilds(buildList);
      setJobs(jobList);
      setSelectedJobId((prev) => {
        if (prev && jobList.some((j) => String(j.id) === prev)) return prev;
        const firstIdle = jobList.find((j) => j.status === 'IDLE');
        return firstIdle ? String(firstIdle.id) : jobList[0] ? String(jobList[0].id) : '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load build history.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Poll while any build is QUEUED or RUNNING
  useEffect(() => {
    const hasActive = builds.some((b) => b.status === 'QUEUED' || b.status === 'RUNNING');
    if (!hasActive) return;

    const timer = window.setInterval(() => {
      void loadData(true);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [builds, loadData]);

  const handleTriggerBuild = async () => {
    if (!selectedJobId) return;
    setTriggering(true);
    setError(null);
    try {
      const build = await buildApi.run(Number(selectedJobId));
      await loadData(true);
      onNavigate('logs', { buildId: build.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger build.');
    } finally {
      setTriggering(false);
    }
  };

  const filteredBuilds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return builds.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(b.id).includes(q) ||
        (b.job_name ?? '').toLowerCase().includes(q) ||
        (b.agent_name ?? '').toLowerCase().includes(q) ||
        b.status.toLowerCase().includes(q)
      );
    });
  }, [builds, statusFilter, search]);

  return (
    <div className="space-y-6">
      {/* Trigger & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search build #, job, agent..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              {(['ALL', 'QUEUED', 'RUNNING', 'SUCCESS', 'FAILURE'] as const).map((status) => (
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

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              aria-label="Select job to run"
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 max-w-xs"
            >
              {jobs.length === 0 ? (
                <option value="">No jobs available</option>
              ) : (
                jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.name} ({job.agent_label})
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              disabled={!selectedJobId || triggering}
              onClick={() => void handleTriggerBuild()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{triggering ? 'Triggering...' : 'Trigger Build'}</span>
            </button>

            <button
              type="button"
              onClick={() => void loadData(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
              aria-label="Refresh builds"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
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

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filteredBuilds.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">No builds found</h3>
          <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
            {builds.length === 0
              ? 'Select a job above and click Trigger Build to start your first simulated execution.'
              : 'No builds match your active status filter or search query.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Build #</th>
                  <th className="py-3 px-4">Job</th>
                  <th className="py-3 px-4">Assigned Agent</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Execution Mode</th>
                  <th className="py-3 px-4">Started</th>
                  <th className="py-3 px-4">Completed</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4 text-right">Logs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredBuilds.map((build) => (
                  <tr key={build.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      #{build.id}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{build.job_name || `Job #${build.job_id}`}</div>
                      <div className="text-xs text-slate-500">Label: {build.agent_label || 'any'}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {build.agent_name || 'Unassigned'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={build.status} />
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {build.execution_mode === 'SIMULATION' ? 'Safe Simulation' : build.execution_mode}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(build.started_at || build.created_at)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(build.completed_at)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDuration(build.duration)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onNavigate('logs', { buildId: build.id })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Terminal className="w-3.5 h-3.5" />
                        <span>View Logs</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
