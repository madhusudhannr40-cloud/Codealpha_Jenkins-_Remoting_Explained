import type { Agent, Job, LogLevel, LogSource, SystemSettings } from '../types/models.ts';
import { getAgentById } from './agentService.ts';

export interface RemotingLogCallback {
  (source: LogSource, level: LogLevel, message: string): void;
}

export interface RemotingExecutionResult {
  success: boolean;
  exitCode: number;
  summary: string;
}

/**
 * Abstraction for Jenkins Remoting transport.
 * Initial version implements SimulatedRemotingTransport (safe sandbox).
 * Future versions can implement RealJnlpRemotingTransport or SshRemotingTransport
 * without changing Controller scheduling or build persistence logic.
 */
export interface IRemotingTransport {
  readonly mode: 'SIMULATION' | 'REAL_REMOTE';
  executeJobOnAgent(
    buildId: number,
    job: Job,
    agent: Agent,
    settings: SystemSettings,
    onLog: RemotingLogCallback
  ): Promise<RemotingExecutionResult>;
}

const KNOWN_SIMULATED_BINARIES = new Set([
  'echo',
  'npm',
  'npx',
  'node',
  'yarn',
  'pnpm',
  'python',
  'python3',
  'pytest',
  'pip',
  'mvn',
  'gradle',
  'dotnet',
  'cargo',
  'go',
  'git',
  'docker',
  'kubectl',
  'uname',
  'pwd',
  'whoami',
  'ls',
  'cat',
  'mkdir',
  'cp',
  'mv',
  'date',
  'env',
  'curl',
  'sleep',
  'true',
  'touch',
]);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function simulateKnownCommandOutput(cmd: string, args: string[], agent: Agent, job: Job): string {
  const argLine = args.join(' ');
  switch (cmd) {
    case 'echo':
      return stripOuterQuotes(argLine);
    case 'pwd':
      return `/var/jenkins/workspace/${job.name}`;
    case 'whoami':
      return `jenkins-agent`;
    case 'uname':
      return agent.operating_system;
    case 'date':
      return new Date().toUTCString();
    case 'ls':
      return 'package.json  src/  tests/  README.md';
    case 'git':
      if (args[0] === 'status') return 'On branch main — working tree clean';
      if (args[0] === 'rev-parse') return 'a4f92c1';
      return `git ${argLine} completed`;
    case 'npm':
    case 'pnpm':
    case 'yarn':
      if (args[0] === 'ci' || args[0] === 'install') return 'added 248 packages in 0.4s';
      if (args[1] === 'lint' || args[0] === 'lint') return 'Type check passed with 0 errors';
      if (args[1] === 'test' || args[0] === 'test') return '18 test suites passed (42 assertions)';
      if (args[1] === 'build' || args[0] === 'build') return 'Production bundle written to dist/';
      return `${cmd} ${argLine} finished with exit code 0`;
    case 'python':
    case 'python3':
      if (args.includes('--version')) return 'Python 3.12.4';
      return `python executed ${argLine || 'script'} successfully`;
    case 'pytest':
      return '24 passed in 0.72s';
    case 'mvn':
      return 'BUILD SUCCESS — Total time: 1.120 s';
    case 'gradle':
      return 'BUILD SUCCESSFUL in 980ms';
    case 'dotnet':
      return 'Build succeeded. 0 Warning(s), 0 Error(s)';
    case 'docker':
      return `Docker step "${argLine}" completed in simulated engine`;
    case 'node':
      if (args.includes('-v') || args.includes('--version')) return process.version;
      return `node ${argLine} exited 0`;
    case 'true':
      return 'ok';
    default:
      return `${cmd} ${argLine}`.trim() + ' completed';
  }
}

export class SimulatedRemotingTransport implements IRemotingTransport {
  readonly mode = 'SIMULATION' as const;

  async executeJobOnAgent(
    buildId: number,
    job: Job,
    agent: Agent,
    settings: SystemSettings,
    onLog: RemotingLogCallback
  ): Promise<RemotingExecutionResult> {
    const stepDelay = Math.max(50, Math.min(2000, Number(settings.step_delay_ms) || 350));
    const strictValidation = settings.strict_command_validation !== 'false';

    onLog(
      'REMOTING',
      'INFO',
      `[SIMULATED CHANNEL] Establishing ${agent.connection_type} Remoting tunnel between "${settings.controller_name}" and agent "${agent.name}".`
    );
    await delay(stepDelay);

    // Re-verify agent status to catch simulated mid-flight disconnects
    const latestAgent = getAgentById(agent.id);
    if (latestAgent.status === 'OFFLINE') {
      onLog('ERROR', 'ERROR', `Remoting channel lost: agent "${agent.name}" went OFFLINE during handshake.`);
      return {
        success: false,
        exitCode: 125,
        summary: 'Agent disconnected during Remoting handshake.',
      };
    }

    onLog(
      'AGENT',
      'INFO',
      `[SIMULATED AGENT] "${agent.name}" (${agent.operating_system}) accepted Build #${buildId} on workspace /var/jenkins/workspace/${job.name}.`
    );
    await delay(stepDelay);

    const lines = job.command
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'));

    if (lines.length === 0) {
      onLog('ERROR', 'ERROR', 'Build script contains no executable commands.');
      return {
        success: false,
        exitCode: 2,
        summary: 'Empty build script.',
      };
    }

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];

      // Check agent health before each step
      const currentAgent = getAgentById(agent.id);
      if (currentAgent.status === 'OFFLINE') {
        onLog('ERROR', 'ERROR', `Remoting channel dropped mid-build: agent "${agent.name}" is now OFFLINE.`);
        return {
          success: false,
          exitCode: 137,
          summary: 'Remoting channel dropped mid-build.',
        };
      }

      // Split chained && segments safely
      const segments = rawLine
        .split('&&')
        .map((s) => s.trim())
        .filter(Boolean);

      for (const segment of segments) {
        const tokens = segment.split(/\s+/);
        const binary = tokens[0]?.toLowerCase() ?? '';
        const args = tokens.slice(1);

        if (binary === 'exit') {
          const code = args[0] !== undefined ? Number(args[0]) : 0;
          const exitCode = Number.isFinite(code) ? Math.trunc(code) : 1;
          if (exitCode !== 0) {
            onLog(
              'ERROR',
              'ERROR',
              `[SIMULATED] Command "${segment}" terminated with non-zero exit code ${exitCode}.`
            );
            return {
              success: false,
              exitCode,
              summary: `Build step exited with code ${exitCode}.`,
            };
          }
          onLog('EXECUTION', 'INFO', `[SIMULATED] $ ${segment} -> Exit code 0`);
          await delay(stepDelay);
          continue;
        }

        if (binary === 'false' || binary === 'fail') {
          onLog(
            'ERROR',
            'ERROR',
            `[SIMULATED] Command "${segment}" returned failure exit code 1.`
          );
          return {
            success: false,
            exitCode: 1,
            summary: `Command "${binary}" failed with exit code 1.`,
          };
        }

        if (binary === 'sleep') {
          const sec = Math.min(1.5, Math.max(0.1, Number(args[0]) || 0.3));
          onLog('EXECUTION', 'INFO', `[SIMULATED] $ ${segment} -> Sleeping ${sec}s (capped in simulation)`);
          await delay(Math.round(sec * 1000));
          continue;
        }

        if (!KNOWN_SIMULATED_BINARIES.has(binary)) {
          if (strictValidation) {
            onLog(
              'ERROR',
              'ERROR',
              `[SIMULATED] "${binary}": command not found on simulated agent "${agent.name}" (exit code 127).`
            );
            return {
              success: false,
              exitCode: 127,
              summary: `Unknown command "${binary}" (exit code 127).`,
            };
          }
          onLog('EXECUTION', 'WARN', `[SIMULATED] $ ${segment} -> Simulated generic pass (strict validation off)`);
          await delay(stepDelay);
          continue;
        }

        const output = simulateKnownCommandOutput(binary, args, agent, job);
        onLog('EXECUTION', 'INFO', `[SIMULATED] $ ${segment} -> ${output}`);
        await delay(stepDelay);
      }
    }

    onLog(
      'REMOTING',
      'INFO',
      `[SIMULATED CHANNEL] Streaming build artifacts & exit status (0) back to Controller "${settings.controller_name}".`
    );

    return {
      success: true,
      exitCode: 0,
      summary: 'All simulated build steps completed with exit code 0.',
    };
  }
}

export const remotingTransport: IRemotingTransport = new SimulatedRemotingTransport();
