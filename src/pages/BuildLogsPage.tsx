import { AlertCircle, CheckCircle2, Download, Info, Play, RefreshCw, XCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { buildApi } from '../services/api';
import type { Build, BuildLogEntry, LogSource } from '../types';
import { formatDuration, formatTimeOnly, formatTimestamp } from '../utils/formatters';

interface BuildLogsPageProps {
  selectedBuildId: number | null;
  onSelectBuild: (buildId: number) => void;
}

const SOURCE_FILTERS: Array<'ALL' | LogSource> = [
  'ALL',
  'CONTROLLER',
  'REMOTING',
  'AGENT',
  'EXECUTION',
  'ERROR',
];

function getSourceStyle(source: LogSource): string {
  switch (source) {
    case 'CONTROLLER':
      return 'text-sky-300';
    case 'REMOTING':
      return 'text-violet-300';
    case 'AGENT':
      return 'text-emerald-300';
    case 'EXECUTION':
      return 'text-slate-200';
    case 'ERROR':
      return 'text-red-400';
    default:
      return 'text-slate-300';
  }
}

export function BuildLogsPage({ selectedBuildId, onSelectBuild }: BuildLogsPageProps) {
  const [builds, setBuilds] = useState<Build[]>([]);
  const [activeBuild, setActiveBuild] = useState<Build | null>(null);
  const [logs, setLogs] = useState<BuildLogEntry[]>([]);
  const [sourceFilter, setSourceFilter] = useState<'ALL' | LogSource>('ALL');
  const [viewStyle, setViewStyle] = useState<'console' | 'simple'>('console');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [rerunning, setRerunning] = useState(false);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBuildList = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await buildApi.list();
      setBuilds(list);
      if (!selectedBuildId && list.length > 0) {
        onSelectBuild(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load builds.');
    } finally {
      setLoadingList(false);
    }
  }, [selectedBuildId, onSelectBuild]);

  const loadLogs = useCallback(
    async (buildId: number, silent = false) => {
      if (!silent) setLoadingLogs(true);
      setError(null);
      try {
        const res = await buildApi.getLogs(buildId);
        setActiveBuild(res.build);
        setLogs(res.logs);
        setBuilds((prev) => prev.map((b) => (b.id === res.build.id ? res.build : b)));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load build logs.');
      } finally {
        if (!silent) setLoadingLogs(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadBuildList();
  }, [loadBuildList]);

  useEffect(() => {
    if (selectedBuildId) {
      void loadLogs(selectedBuildId, false);
    }
  }, [selectedBuildId, loadLogs]);

  // Auto-poll while selected build is QUEUED or RUNNING
  useEffect(() => {
    if (!autoRefresh || !activeBuild) return;
    if (activeBuild.status !== 'QUEUED' && activeBuild.status !== 'RUNNING') return;

    const timer = window.setInterval(() => {
      void loadLogs(activeBuild.id, true);
    }, 800);
    return () => window.clearInterval(timer);
  }, [autoRefresh, activeBuild, loadLogs]);

  const filteredLogs = useMemo(() => {
    if (sourceFilter === 'ALL') return logs;
    return logs.filter((entry) => entry.source === sourceFilter);
  }, [logs, sourceFilter]);

  const handleDownloadLogs = () => {
    if (!activeBuild) return;
    const text =
      logs.length > 0
        ? logs.map((l) => `[${l.timestamp}] [${l.source}] [${l.level}] ${l.message}`).join('\n')
        : activeBuild.console_output;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `build-${activeBuild.id}-${activeBuild.job_name || 'log'}.log`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRerun = async () => {
    if (!activeBuild) return;
    setRerunning(true);
    setError(null);
    try {
      const nextBuild = await buildApi.run(activeBuild.job_id);
      await loadBuildList();
      onSelectBuild(nextBuild.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to re-run build.');
    } finally {
      setRerunning(false);
    }
  };

  const friendlyHint = useMemo(() => {
    if (!activeBuild) return null;
    if (activeBuild.status === 'SUCCESS') {
      return {
        tone: 'success' as const,
        title: 'Build completed cleanly',
        detail: `All steps ran on "${activeBuild.agent_name || 'assigned agent'}" and returned exit code 0.`,
      };
    }
    if (activeBuild.status === 'FAILURE') {
      const errorEntry = logs.find((l) => l.level === 'ERROR' || l.source === 'ERROR');
      const msg = errorEntry?.message ?? '';
      let suggestion = 'Review the highlighted error line below or update the job build script.';
      if (msg.includes('no ONLINE and AVAILABLE agent')) {
        suggestion =
          'No online agent matched this job label. Open the Agents page and click "Go Online" on a matching agent, then click Re-run.';
      } else if (msg.includes('went OFFLINE') || msg.includes('dropped mid-build')) {
        suggestion =
          'The agent went offline during execution. Bring the agent back online on the Agents page and re-run.';
      } else if (msg.includes('command not found')) {
        suggestion =
          'An unrecognized command failed strict validation. Update the script in Jobs or adjust Strict Command Validation in Settings.';
      }
      return {
        tone: 'error' as const,
        title: msg || 'Build failed with a non-zero exit code',
        detail: suggestion,
      };
    }
    return {
      tone: 'info' as const,
      title: 'Build is currently in progress',
      detail: 'Logs update automatically as the Controller and simulated Agent stream step results.',
    };
  }, [activeBuild, logs]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Build Selector */}
      <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Build Executions</h2>
          <button
            type="button"
            onClick={() => void loadBuildList()}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            title="Refresh build list"
            aria-label="Refresh build list"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {loadingList ? (
          <div className="p-4 space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : builds.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">No builds available yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
            {builds.map((build) => {
              const selected = build.id === selectedBuildId;
              return (
                <button
                  key={build.id}
                  type="button"
                  onClick={() => onSelectBuild(build.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    selected ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums">#{build.id}</span>
                    <span
                      className={`text-xs font-medium ${
                        selected
                          ? 'text-slate-200'
                          : build.status === 'SUCCESS'
                            ? 'text-emerald-700'
                            : build.status === 'FAILURE'
                              ? 'text-red-700'
                              : build.status === 'RUNNING'
                                ? 'text-blue-700'
                                : 'text-amber-700'
                      }`}
                    >
                      {build.status}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-medium truncate">
                    {build.job_name || `Job #${build.job_id}`}
                  </div>
                  <div
                    className={`mt-0.5 text-xs truncate tabular-nums ${
                      selected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {build.agent_name || 'Unassigned'} · {formatDuration(build.duration)}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Right: Log Viewer */}
      <section className="lg:col-span-8 xl:col-span-9 space-y-4">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!activeBuild ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <h3 className="text-base font-semibold text-slate-900">Select a build to inspect logs</h3>
            <p className="mt-1 text-sm text-slate-600">
              Choose any build on the left to view Controller, Remoting, Agent, and Execution logs.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Build Metadata Header */}
            <div className="p-5 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-lg font-semibold text-slate-900 font-mono tabular-nums">
                    Build #{activeBuild.id}
                  </h2>
                  <StatusBadge status={activeBuild.status} />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                  <span className="font-medium text-slate-900">
                    {activeBuild.job_name || `Job #${activeBuild.job_id}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Agent: {activeBuild.agent_name || 'Unassigned'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Mode: {activeBuild.execution_mode === 'SIMULATION' ? 'Safe Simulation' : activeBuild.execution_mode}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Started: {formatTimestamp(activeBuild.started_at || activeBuild.created_at)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Duration: {formatDuration(activeBuild.duration)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={(e) => setAutoRefresh(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Auto-refresh</span>
                </label>

                <button
                  type="button"
                  disabled={loadingLogs}
                  onClick={() => void loadLogs(activeBuild.id, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                  <span>Refresh Logs</span>
                </button>

                <button
                  type="button"
                  disabled={rerunning || activeBuild.status === 'RUNNING' || activeBuild.status === 'QUEUED'}
                  onClick={() => void handleRerun()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{rerunning ? 'Starting...' : 'Re-run'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            {/* Plain-Language Build Outcome & Hint */}
            {friendlyHint && (
              <div
                className={`px-5 py-3.5 border-b text-sm flex items-start gap-3 ${
                  friendlyHint.tone === 'success'
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    : friendlyHint.tone === 'error'
                      ? 'bg-red-50/80 border-red-200 text-red-950'
                      : 'bg-blue-50/80 border-blue-200 text-blue-950'
                }`}
              >
                {friendlyHint.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : friendlyHint.tone === 'error' ? (
                  <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-medium">{friendlyHint.title}</div>
                  <div className="text-xs opacity-90 mt-0.5">{friendlyHint.detail}</div>
                </div>
              </div>
            )}

            {/* Source Filters & View Style Switcher */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {SOURCE_FILTERS.map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(src)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      sourceFilter === src
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {src}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setViewStyle('console')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewStyle === 'console' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Console View
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewStyle('simple')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewStyle === 'simple' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Simple View
                  </button>
                </div>
                <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                  {filteredLogs.length} {filteredLogs.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>
            </div>

            {viewStyle === 'console' ? (
              /* Terminal Log Console */
              <div className="bg-[#0B1120] text-slate-100 p-4 sm:p-5 font-mono text-xs leading-relaxed min-h-[380px] max-h-[560px] overflow-y-auto">
                {loadingLogs && logs.length === 0 ? (
                  <div className="text-slate-400">Loading build logs...</div>
                ) : filteredLogs.length === 0 ? (
                  <div className="text-slate-400">
                    {logs.length === 0
                      ? activeBuild.console_output || 'No log lines recorded for this build yet.'
                      : `No log entries match source filter "${sourceFilter}".`}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filteredLogs.map((entry, idx) => (
                      <div key={entry.id} className="flex items-start gap-3 hover:bg-slate-800/40 px-1.5 py-0.5 rounded">
                        <span className="text-slate-500 select-none w-7 text-right tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-slate-400 tabular-nums shrink-0">
                          {formatTimeOnly(entry.timestamp)}
                        </span>
                        <span className={`font-semibold w-24 shrink-0 ${getSourceStyle(entry.source)}`}>
                          [{entry.source}]
                        </span>
                        <span
                          className={`break-words whitespace-pre-wrap ${
                            entry.level === 'ERROR'
                              ? 'text-red-300'
                              : entry.level === 'WARN'
                                ? 'text-amber-300'
                                : 'text-slate-100'
                          }`}
                        >
                          {entry.message}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* User-Friendly Simple Timeline View */
              <div className="p-5 bg-white min-h-[380px] max-h-[560px] overflow-y-auto divide-y divide-slate-100">
                {loadingLogs && logs.length === 0 ? (
                  <div className="text-sm text-slate-500">Loading build steps...</div>
                ) : filteredLogs.length === 0 ? (
                  <div className="text-sm text-slate-500">No entries match the current filter.</div>
                ) : (
                  filteredLogs.map((entry, idx) => (
                    <div key={entry.id} className="py-3 flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 text-xs font-mono font-semibold flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-500">
                            {entry.source} · {entry.level}
                          </div>
                          <p
                            className={`mt-0.5 text-sm break-words ${
                              entry.level === 'ERROR' ? 'text-red-700 font-medium' : 'text-slate-800'
                            }`}
                          >
                            {entry.message}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                        {formatTimeOnly(entry.timestamp)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
