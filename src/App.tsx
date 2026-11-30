import { Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Layout } from './components/Layout';
import { AgentsPage } from './pages/AgentsPage';
import { BuildLogsPage } from './pages/BuildLogsPage';
import { BuildsPage } from './pages/BuildsPage';
import { DashboardPage } from './pages/DashboardPage';
import { JobsPage } from './pages/JobsPage';
import { SettingsPage } from './pages/SettingsPage';
import type { AppPage } from './types';

const PAGE_TITLES: Record<AppPage, string> = {
  dashboard: 'Dashboard',
  agents: 'Agents',
  jobs: 'Jobs',
  builds: 'Builds',
  logs: 'Build Logs',
  settings: 'Settings',
};

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [selectedBuildId, setSelectedBuildId] = useState<number | null>(null);
  const [agentNewTrigger, setAgentNewTrigger] = useState(0);
  const [jobNewTrigger, setJobNewTrigger] = useState(0);

  const handleNavigate = useCallback((page: AppPage, options?: { buildId?: number }) => {
    if (options?.buildId !== undefined) {
      setSelectedBuildId(options.buildId);
    }
    setActivePage(page);
  }, []);

  const primaryAction = (() => {
    if (activePage === 'dashboard') {
      return (
        <button
          type="button"
          onClick={() => handleNavigate('jobs')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <span>Run a Job</span>
        </button>
      );
    }
    if (activePage === 'agents') {
      return (
        <button
          type="button"
          onClick={() => setAgentNewTrigger((c) => c + 1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Agent</span>
        </button>
      );
    }
    if (activePage === 'jobs') {
      return (
        <button
          type="button"
          onClick={() => setJobNewTrigger((c) => c + 1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Job</span>
        </button>
      );
    }
    return undefined;
  })();

  return (
    <Layout
      activePage={activePage}
      onNavigate={(p) => handleNavigate(p)}
      pageTitle={PAGE_TITLES[activePage]}
      primaryAction={primaryAction}
    >
      {activePage === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
      {activePage === 'agents' && <AgentsPage triggerNewModal={agentNewTrigger} />}
      {activePage === 'jobs' && (
        <JobsPage onNavigate={handleNavigate} triggerNewModal={jobNewTrigger} />
      )}
      {activePage === 'builds' && <BuildsPage onNavigate={handleNavigate} />}
      {activePage === 'logs' && (
        <BuildLogsPage selectedBuildId={selectedBuildId} onSelectBuild={setSelectedBuildId} />
      )}
      {activePage === 'settings' && <SettingsPage />}
    </Layout>
  );
}
