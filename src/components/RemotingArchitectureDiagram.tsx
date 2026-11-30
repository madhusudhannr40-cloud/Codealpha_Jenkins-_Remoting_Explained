import { ArrowRight, Cpu, FileCheck2, Network, PlaySquare, Server, User } from 'lucide-react';
import { useState } from 'react';
import type { Build, SystemSettings } from '../types';

interface RemotingArchitectureDiagramProps {
  settings: SystemSettings;
  latestBuild?: Build;
  onlineCount: number;
  totalCount: number;
}

interface StageSpec {
  id: string;
  step: string;
  title: string;
  shortDesc: string;
  detailTitle: string;
  detailBody: string;
  icon: typeof User;
}

const STAGES: StageSpec[] = [
  {
    id: 'developer',
    step: '01',
    title: 'Developer',
    shortDesc: 'Triggers build or commits job config',
    detailTitle: 'Developer Trigger & Job Definition',
    detailBody:
      'A developer creates or triggers a job via the UI or REST API (POST /api/builds/run/:jobId). Each job specifies a build script and an agent label constraint.',
    icon: User,
  },
  {
    id: 'controller',
    step: '02',
    title: 'Jenkins Controller',
    shortDesc: 'Queues build & matches agent labels',
    detailTitle: 'Controller Scheduling & Queue Management',
    detailBody:
      'The Controller records a QUEUED build in SQLite, validates the job is enabled, and queries available ONLINE agents matching the job label before dispatching.',
    icon: Server,
  },
  {
    id: 'remoting',
    step: '03',
    title: 'Remoting Channel',
    shortDesc: 'JNLP / SSH / WebSocket transport',
    detailTitle: 'Simulated Remoting Communication Layer',
    detailBody:
      'In this release, SimulatedRemotingTransport implements IRemotingTransport to emulate JNLP, SSH, and WebSocket handshakes and log streaming safely. Real JNLP/SSH drivers can plug into this same interface.',
    icon: Network,
  },
  {
    id: 'agent',
    step: '04',
    title: 'Simulated Agent',
    shortDesc: 'Accepts workspace & executor lock',
    detailTitle: 'Agent Registration & Executor Lifecycle',
    detailBody:
      'When matched, the Agent transitions from ONLINE/AVAILABLE to BUSY, verifies heartbeat health before each step, and releases back to ONLINE when execution completes.',
    icon: Cpu,
  },
  {
    id: 'execution',
    step: '05',
    title: 'Build Execution',
    shortDesc: 'Runs commands & checks exit codes',
    detailTitle: 'Sandboxed Command Interpreter',
    detailBody:
      'Commands are parsed line-by-line in a safe simulation sandbox (no raw shell execution). Non-zero exit codes (e.g., exit 1, false) or unknown commands under strict mode accurately fail the build.',
    icon: PlaySquare,
  },
  {
    id: 'results',
    step: '06',
    title: 'Results & Logs',
    shortDesc: 'Streams output back to Controller',
    detailTitle: 'Result Collection & Audit Persistence',
    detailBody:
      'Every [CONTROLLER], [REMOTING], [AGENT], [EXECUTION], and [ERROR] log entry plus final duration and status (SUCCESS or FAILURE) is persisted to SQLite.',
    icon: FileCheck2,
  },
];

export function RemotingArchitectureDiagram({
  settings,
  latestBuild,
  onlineCount,
  totalCount,
}: RemotingArchitectureDiagramProps) {
  const [selectedStageId, setSelectedStageId] = useState<string>('controller');
  const activeStage = STAGES.find((s) => s.id === selectedStageId) ?? STAGES[1];

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Jenkins Remoting Communication Architecture
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Interactive end-to-end execution pipeline from trigger to Controller result collection.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
          <span className="font-medium text-slate-800">{settings.controller_name}</span>
          <span aria-hidden="true">·</span>
          <span>Mode: Safe Simulation</span>
          <span aria-hidden="true">·</span>
          <span>
            {onlineCount}/{totalCount} agents online
          </span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-3">
        {STAGES.map((stage, index) => {
          const Icon = stage.icon;
          const isSelected = stage.id === selectedStageId;
          return (
            <div key={stage.id} className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={() => setSelectedStageId(stage.id)}
                className={`flex-1 text-left p-3.5 rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isSelected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {stage.step}
                  </span>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isSelected ? 'text-blue-300' : 'text-slate-600'}`}
                  />
                </div>
                <div className="mt-2 text-sm font-semibold leading-snug">{stage.title}</div>
                <div
                  className={`mt-1 text-xs leading-relaxed ${
                    isSelected ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {stage.shortDesc}
                </div>
              </button>
              {index < STAGES.length - 1 && (
                <div className="hidden xl:flex items-center justify-center text-slate-400 shrink-0">
                  <ArrowRight className="w-4 h-4" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="max-w-3xl">
          <div className="text-sm font-semibold text-slate-900">{activeStage.detailTitle}</div>
          <p className="mt-1 text-sm text-slate-600 leading-relaxed">{activeStage.detailBody}</p>
        </div>

        <div className="text-xs text-slate-600 shrink-0 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 tabular-nums">
          {latestBuild ? (
            <div className="space-y-0.5">
              <div className="font-medium text-slate-800">
                Latest Trace: Build #{latestBuild.id} ({latestBuild.job_name})
              </div>
              <div>
                Result: {latestBuild.status}
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                Agent: {latestBuild.agent_name || 'Unassigned'}
              </div>
            </div>
          ) : (
            <div>No builds executed yet. Trigger a job to observe live Remoting traces.</div>
          )}
        </div>
      </div>
    </section>
  );
}
