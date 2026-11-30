import {
  AlertCircle,
  ArrowUpRight,
  Compass,
  Play,
  RefreshCw,
  Terminal,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { RemotingArchitectureDiagram } from '../components/RemotingArchitectureDiagram';
import { StatusBadge } from '../components/StatusBadge';
import { buildApi, jobApi, systemApi } from '../services/api';
import type { AppPage, DashboardSummary } from '../types';
import { formatDuration, formatTimestamp } from '../utils/formatters';

interface DashboardPageProps {
  onNavigate: (page: AppPage, options?: { buildId?: number }) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rerunningJobId, setRerunningJobId] = useState<number | null>(null);
  const [runningDemo, setRunningDemo] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [actionMessage, setActionMessage] = useState<{ text: string; buildId?: number } | null>(null);

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const summary = await systemApi.getDashboard();
      setData(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard summary.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  // Auto-refresh while builds are queued or running
  useEffect(() => {
    if (!data) return;
    const hasActive = data.metrics.runningBuilds > 0 || data.metrics.queuedBuilds > 0;
    if (!hasActive) return;

    const timer = window.setInterval(() => {
      void loadDashboard(true);
    }, 1200);
    return () => window.clearInterval(timer);
  }, [data, loadDashboard]);

  const handleRerunJob = async (jobId: number) => {
    setRerunningJobId(jobId);
    setActionMessage(null);
    try {
      const build = await buildApi.run(jobId);
      setActionMessage({ text: `Triggered Build #${build.id} (${build.status}).`, buildId: build.id });
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger build.');
    } finally {
      setRerunningJobId(null);
    }
  };

  const handleRunSampleBuild = async () => {
    setRunningDemo(true);
    setError(null);
    setActionMessage(null);
    try {
      const jobs = await jobApi.list();
      const idleJob = jobs.find((j) => j.status === 'IDLE');
      if (!idleJob) {
        onNavigate('jobs');
        return;
      }
      const build = await buildApi.run(idleJob.id);
      onNavigate('logs', { buildId: build.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start sample build.');
    } finally {
      setRunningDemo(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-4">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 h-24 animate-pulse" />
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl h-64 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl h-72 animate-pulse" />
          <div className="bg-white border border-slate-200 rounded-xl h-72 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Unable to load dashboard</h2>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard(false)}
          className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { metrics, agents, recentBuilds, settings } = data;
  const completedBuilds = metrics.successfulBuilds + metrics.failedBuilds;
  const successPct = completedBuilds > 0 ? Math.round((metrics.successfulBuilds / completedBuilds) * 100) : 0;
  const failurePct = completedBuilds > 0 ? 100 - successPct : 0;

  const kpiCards = [
    { label: 'Total Agents', value: metrics.totalAgents, sub: `${metrics.busyAgents} busy` },
    { label: 'Online Agents', value: metrics.onlineAgents, sub: 'Ready for jobs', tone: 'text-emerald-700' },
    { label: 'Offline Agents', value: metrics.offlineAgents, sub: 'Unavailable', tone: 'text-slate-600' },
    { label: 'Total Jobs', value: metrics.totalJobs, sub: 'Configured' },
    { label: 'Total Builds', value: metrics.totalBuilds, sub: `${metrics.runningBuilds + metrics.queuedBuilds} active` },
    { label: 'Successful Builds', value: metrics.successfulBuilds, sub: `${metrics.successRate}% pass rate`, tone: 'text-emerald-700' },
    { label: 'Failed Builds', value: metrics.failedBuilds, sub: 'Exit != 0 / error', tone: 'text-red-700' },
  ];

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-medium underline whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {actionMessage && (
        <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-4">
          <span>{actionMessage.text}</span>
          <button
            type="button"
            onClick={() => onNavigate('logs', { buildId: actionMessage.buildId ?? recentBuilds[0]?.id })}
            className="text-xs font-semibold text-blue-800 hover:underline whitespace-nowrap shrink-0"
          >
            Open Build Logs
          </button>
        </div>
      )}

      {/* User-Friendly Quick Start Guide */}
      {showGuide && (
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4 text-blue-700" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Quick Start Guide</h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  New here? Follow these three quick steps or launch a sample build right away.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              aria-label="Dismiss quick start guide"
              title="Dismiss guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="text-left p-3.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors"
            >
              <div className="text-xs font-semibold text-slate-900">1. Manage Agents</div>
              <p className="mt-1 text-xs text-slate-600">
                Toggle agents online/offline or register a new simulated runner.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="text-left p-3.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors"
            >
              <div className="text-xs font-semibold text-slate-900">2. Pick or Create a Job</div>
              <p className="mt-1 text-xs text-slate-600">
                Use a ready-made job template and match it to an online agent label.
              </p>
            </button>

            <button
              type="button"
              disabled={runningDemo}
              onClick={() => void handleRunSampleBuild()}
              className="text-left p-3.5 rounded-lg bg-slate-900 text-white border border-slate-900 hover:bg-slate-800 transition-colors disabled:opacity-60"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span>3. Run Sample Build</span>
                <Play className="w-3.5 h-3.5 text-blue-300 shrink-0" />
              </div>
              <p className="mt-1 text-xs text-slate-300">
                {runningDemo
                  ? 'Starting sample build...'
                  : 'Trigger a build now and watch live Remoting logs step by step.'}
              </p>
            </button>
          </div>
        </section>
      )}

      {/* KPI Summary Grid */}
      <section aria-label="Controller metrics">
        <div className="flex items-center justify-between gap-4 mb-3">
          <p className="text-sm text-slate-600">
            Simulated Jenkins Controller overview · Real SQLite persistence &amp; REST scheduling
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {!showGuide && (
              <button
                type="button"
                onClick={() => setShowGuide(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Quick Guide</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadDashboard(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3.5">
          {kpiCards.map((card) => (
            <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500 truncate">{card.label}</div>
              <div className={`mt-2 text-2xl font-display font-bold tabular-nums ${card.tone ?? 'text-slate-900'}`}>
                {card.value}
              </div>
              <div className="mt-1 text-xs text-slate-500 truncate tabular-nums">{card.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Jenkins Remoting Architecture */}
      <RemotingArchitectureDiagram
        settings={settings}
        latestBuild={recentBuilds[0]}
        onlineCount={metrics.onlineAgents + metrics.busyAgents}
        totalCount={metrics.totalAgents}
      />

      {/* Build Success Statistics & Agent Status Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Build Success Statistics */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">Build Success Statistics</h2>
              <button
                type="button"
                onClick={() => onNavigate('builds')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                <span>All Builds</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Completed build pass/fail distribution across all scheduled jobs.
            </p>

            <div className="mt-6 flex items-baseline gap-3">
              <span className="text-4xl font-display font-bold text-slate-900 tabular-nums">
                {metrics.successRate}%
              </span>
              <span className="text-sm text-slate-500 tabular-nums">
                success rate ({metrics.successfulBuilds} of {completedBuilds} completed)
              </span>
            </div>

            {/* Proportion Bar */}
            <div className="mt-5">
              <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex">
                {completedBuilds > 0 ? (
                  <>
                    <div
                      className="bg-emerald-600 h-full transition-all"
                      style={{ width: `${successPct}%` }}
                      title={`Success: ${metrics.successfulBuilds}`}
                    />
                    <div
                      className="bg-red-600 h-full transition-all"
                      style={{ width: `${failurePct}%` }}
                      title={`Failure: ${metrics.failedBuilds}`}
                    />
                  </>
                ) : (
                  <div className="bg-slate-200 h-full w-full" />
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
            <div>
              <div className="text-xs text-slate-500">Success</div>
              <div className="mt-1 text-lg font-semibold text-emerald-700">{metrics.successfulBuilds}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Failure</div>
              <div className="mt-1 text-lg font-semibold text-red-700">{metrics.failedBuilds}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Running</div>
              <div className="mt-1 text-lg font-semibold text-blue-700">{metrics.runningBuilds}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Queued</div>
              <div className="mt-1 text-lg font-semibold text-amber-700">{metrics.queuedBuilds}</div>
            </div>
          </div>
        </section>

        {/* Agent Status Overview */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Agent Status Overview</h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Simulated worker nodes registered with the Controller.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Manage Agents</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {agents.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-600">No agents registered yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="mt-3 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Add First Agent
              </button>
            </div>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Agent Name</th>
                    <th className="py-2.5 px-3">Labels</th>
                    <th className="py-2.5 px-3">Connection</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 text-right">Last Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {agents.slice(0, 6).map((agent) => (
                    <tr key={agent.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-slate-900">{agent.name}</div>
                        <div className="text-xs text-slate-500">{agent.operating_system}</div>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono text-slate-700">{agent.label}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {agent.connection_type} · Sim
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={agent.status} />
                      </td>
                      <td className="py-2.5 pl-3 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatTimestamp(agent.last_seen)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Recent Build History */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Build History</h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Latest executions dispatched through the Jenkins Remoting Controller.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('builds')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
          >
            <span>View All Builds</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentBuilds.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-slate-600">No builds have been executed yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="mt-3 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Go to Jobs
            </button>
          </div>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-3">Build</th>
                  <th className="py-2.5 px-3">Job</th>
                  <th className="py-2.5 px-3">Assigned Agent</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Started</th>
                  <th className="py-2.5 px-3 text-right">Duration</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentBuilds.map((build) => (
                  <tr key={build.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3 font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      #{build.id}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900">{build.job_name || `Job #${build.job_id}`}</div>
                      <div className="text-xs text-slate-500">
                        Label: {build.agent_label || 'any'} · {build.execution_mode === 'SIMULATION' ? 'Simulated' : build.execution_mode}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {build.agent_name || 'Unassigned'}
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={build.status} />
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(build.started_at || build.created_at)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDuration(build.duration)}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate('logs', { buildId: build.id })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                        >
                          <Terminal className="w-3.5 h-3.5" />
                          <span>Logs</span>
                        </button>
                        <button
                          type="button"
                          disabled={rerunningJobId === build.job_id || build.status === 'RUNNING' || build.status === 'QUEUED'}
                          onClick={() => void handleRerunJob(build.job_id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
                        >
                          <Play className="w-3 h-3" />
                          <span>Re-run</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
