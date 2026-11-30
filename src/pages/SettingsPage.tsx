import { AlertCircle, CheckCircle2, Save } from 'lucide-react';
import type { FormEvent } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { systemApi } from '../services/api';
import type { SystemSettings } from '../types';

export function SettingsPage() {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await systemApi.getSettings();
      setSettings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);

    try {
      const updated = await systemApi.updateSettings(settings);
      setSettings(updated);
      setSavedNotice('Controller and Remoting settings saved to SQLite.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="bg-white border border-slate-200 rounded-xl h-80 animate-pulse" />
        <div className="bg-white border border-slate-200 rounded-xl h-64 animate-pulse" />
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 text-sm text-red-700">
        {error || 'Unable to load settings.'}
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Controller & Remoting Settings Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Controller &amp; Remoting Simulation Configuration
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Adjust Controller identification, simulated step latency, and command validation policy.
          </p>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Controller Name</label>
              <input
                type="text"
                required
                value={settings.controller_name}
                onChange={(e) => setSettings({ ...settings, controller_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Execution Mode</label>
              <select
                value={settings.execution_mode}
                onChange={(e) => setSettings({ ...settings, execution_mode: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-slate-50"
              >
                <option value="SIMULATION">Safe Simulation Mode (Active)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Simulated Step Delay (ms)
              </label>
              <input
                type="number"
                min={50}
                max={5000}
                required
                value={settings.step_delay_ms}
                onChange={(e) => setSettings({ ...settings, step_delay_ms: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Build Timeout (sec)
              </label>
              <input
                type="number"
                min={10}
                max={3600}
                required
                value={settings.build_timeout_sec}
                onChange={(e) => setSettings({ ...settings, build_timeout_sec: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Heartbeat Interval (sec)
              </label>
              <input
                type="number"
                min={5}
                max={600}
                required
                value={settings.heartbeat_interval_sec}
                onChange={(e) => setSettings({ ...settings, heartbeat_interval_sec: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="pt-2">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.strict_command_validation === 'true'}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    strict_command_validation: e.target.checked ? 'true' : 'false',
                  })
                }
                className="mt-1 rounded border-slate-300"
              />
              <div>
                <div className="text-sm font-medium text-slate-900">
                  Strict Command Validation (Fail on unknown command or non-zero exit)
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  When enabled, unknown binaries (exit 127) and explicit non-zero exit codes immediately
                  terminate the simulated build with status FAILURE.
                </p>
              </div>
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Transparency: Real vs. Simulated Functions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Real vs. Simulated System Capabilities
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Clear breakdown of persistent Controller subsystems and simulated Remoting components.
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 pr-4">Subsystem</th>
                <th className="py-2.5 px-4">Implementation</th>
                <th className="py-2.5 pl-4">Behavior &amp; Extension Path</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3 pr-4 font-medium text-slate-900">Database &amp; REST API</td>
                <td className="py-3 px-4 font-medium text-emerald-700 whitespace-nowrap">Real</td>
                <td className="py-3 pl-4 text-slate-600">
                  SQLite persistence with foreign keys, parameterized queries, and Express REST validation.
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-slate-900">Job Scheduling &amp; Label Matching</td>
                <td className="py-3 px-4 font-medium text-emerald-700 whitespace-nowrap">Real</td>
                <td className="py-3 pl-4 text-slate-600">
                  Controller matches job agent labels against ONLINE and AVAILABLE agents, locks BUSY state, and tracks queue failures.
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-slate-900">Build State Machine &amp; Logs</td>
                <td className="py-3 px-4 font-medium text-emerald-700 whitespace-nowrap">Real</td>
                <td className="py-3 pl-4 text-slate-600">
                  Tracks QUEUED, RUNNING, SUCCESS, and FAILURE transitions with real timestamps, duration, and structured log rows.
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-slate-900">Agent Nodes &amp; JNLP/SSH Channel</td>
                <td className="py-3 px-4 font-medium text-amber-700 whitespace-nowrap">Simulated</td>
                <td className="py-3 pl-4 text-slate-600">
                  SimulatedRemotingTransport implements IRemotingTransport. Replace with real JNLP/SSH drivers in{' '}
                  <code className="font-mono text-xs">server/services/remotingService.ts</code> for live remote agents.
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-slate-900">Command Execution</td>
                <td className="py-3 px-4 font-medium text-amber-700 whitespace-nowrap">Simulated</td>
                <td className="py-3 pl-4 text-slate-600">
                  Safe line-by-line sandbox interpreter (no OS shell execution). Accurately fails on non-zero exits or unknown binaries.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
