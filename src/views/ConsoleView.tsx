import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Check, Mic } from 'lucide-react';
import type {
  CompatRuntime,
  ConnectivityMode,
  ConsoleEntry,
  HardwareProfile,
  MinerBoardState,
  MinerConfig,
  OptimizationObjective,
  QueuedSyncItem,
  ShellAction,
} from '../types.ts';
import { computeProfileMetrics, OBJECTIVE_META } from '../data/presets.ts';
import { formatDifficulty, formatHashrate } from '../data/miner.ts';

interface ConsoleViewProps {
  profile: HardwareProfile;
  objective: OptimizationObjective;
  connectivity: ConnectivityMode;
  activeSlot: 'A' | 'B';
  syncQueue: QueuedSyncItem[];
  compatRuntimes: CompatRuntime[];
  minerBoards: MinerBoardState[];
  minerConfig: MinerConfig;
  entries: ConsoleEntry[];
  learnedContext?: string;
  onOpenVoice?: () => void;
  onAppendEntry: (entry: ConsoleEntry) => void;
  onClearEntries: () => void;
  onExecuteAction: (action: ShellAction, entryId: string) => void;
}

const QUICK_COMMANDS = [
  'eva probe',
  'eva miners',
  'eva mine start',
  'eva drivers',
  'eva compat',
  'optimize for battery and low RAM',
];

export function ConsoleView({
  profile,
  objective,
  connectivity,
  activeSlot,
  syncQueue,
  compatRuntimes,
  minerBoards,
  minerConfig,
  entries,
  learnedContext,
  onOpenVoice,
  onAppendEntry,
  onClearEntries,
  onExecuteAction,
}: ConsoleViewProps) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries, busy]);

  const runCommand = async (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    setInput('');

    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    onAppendEntry({
      id: `in-${Date.now()}`,
      kind: 'input',
      text: cmd,
      timestamp: ts,
    });

    const lower = cmd.toLowerCase();
    const metrics = computeProfileMetrics(profile, objective);

    if (lower === 'clear') {
      onClearEntries();
      return;
    }

    if (lower === 'help') {
      onAppendEntry({
        id: `out-${Date.now()}`,
        kind: 'output',
        timestamp: ts,
        text: [
          'Built-in Eva Shell commands:',
          '  eva probe     Inspect active silicon and bus capabilities',
          '  eva status    Show footprint, RAM, slot, and data access mode',
          '  eva drivers   List installed generic, native, and pruned modules',
          '  eva compat     List Windows compatibility layers (Proton, Wine, Box64)',
          '  eva miners     Show ESP32 & Bitaxe Bitcoin miner fleet status',
          '  eva mine start Start all configured Stratum v1 miners',
          '  eva mine stop  Pause all configured miners',
          '  clear          Clear console history',
          '',
          'Or enter natural language instructions when internet/data access is active.',
        ].join('\n'),
      });
      return;
    }

    if (lower === 'eva probe' || lower === 'strata probe') {
      onAppendEntry({
        id: `out-${Date.now()}`,
        kind: 'output',
        timestamp: ts,
        text: [
          `TARGET      ${profile.name} (${profile.tierLabel})`,
          `ARCH        ${profile.arch} · ${profile.cpuCores} cores`,
          `CPU         ${profile.cpuModel}`,
          `MEMORY      ${profile.ramGB} GB total`,
          `ACCELERATOR ${profile.accelerator}`,
          `STORAGE     ${profile.storage}`,
          `NETWORK     ${profile.network}`,
          `POWER CAP   ${profile.powerWatts} W`,
          `DATA LINK   ${connectivity.toUpperCase()} (${syncQueue.length} queued)`,
        ].join('\n'),
      });
      return;
    }

    if (lower === 'eva status' || lower === 'strata status') {
      onAppendEntry({
        id: `out-${Date.now()}`,
        kind: 'output',
        timestamp: ts,
        text: [
          `SLOT ACTIVE       ${activeSlot}`,
          `OBJECTIVE         ${OBJECTIVE_META[objective].label}`,
          `SEED FOOTPRINT    ${profile.seedSizeMB} MB`,
          `CURRENT FOOTPRINT ${metrics.footprintMB} MB`,
          `IDLE RAM          ${metrics.idleRamMB} MB`,
          `SPECIALIZATION    ${metrics.specializationRatio}% (${metrics.specializedCount} native / ${metrics.genericCount} generic / ${metrics.prunedCount} pruned)`,
          `ESTIMATED BOOT    ${metrics.bootMs} ms`,
          `DATA ACCESS       ${connectivity}`,
          `SYNC QUEUE        ${syncQueue.length} pending`,
        ].join('\n'),
      });
      return;
    }

    if (lower === 'eva drivers' || lower === 'strata drivers') {
      const lines = profile.drivers.map((d) => {
        const name = d.status === 'specialized' ? d.nativeDriver : d.status === 'pruned' ? '(pruned)' : d.genericDriver;
        return `${d.status.padEnd(11)} ${d.subsystem.padEnd(24)} ${name}`;
      });
      onAppendEntry({
        id: `out-${Date.now()}`,
        kind: 'output',
        timestamp: ts,
        text: lines.join('\n'),
      });
      return;
    }

    if (lower === 'eva compat' || lower === 'strata compat') {
      const lines = compatRuntimes.map((r) =>
        `${(r.installed ? 'installed' : 'available').padEnd(11)} ${r.name.padEnd(28)} ${r.version.padEnd(10)} ${r.sizeMB} MB`
      );
      onAppendEntry({
        id: `out-${Date.now()}`,
        kind: 'output',
        timestamp: ts,
        text: lines.join('\n'),
      });
      return;
    }

    if (lower === 'eva miners' || lower === 'eva btc') {
      const totalHps = minerBoards.filter((b) => b.status === 'mining').reduce((s, b) => s + b.hashrateHps, 0);
      const lines = [
        `POOL    ${minerConfig.poolHost}:${minerConfig.poolPort} (${minerConfig.mode})`,
        `TUNING  ${minerConfig.tuning.toUpperCase()} | CUTOFF ${minerConfig.thermalCutoffC}C`,
        `TOTAL   ${formatHashrate(totalHps)} across ${minerBoards.filter((b) => b.status === 'mining').length}/${minerBoards.length} active`,
        '',
        ...minerBoards.map(
          (b) =>
            `${b.status.padEnd(8)} ${b.name.padEnd(20)} ${formatHashrate(b.status === 'mining' ? b.hashrateHps : 0).padEnd(11)} ${b.powerWatts.toFixed(1)}W  ${b.tempC.toFixed(0)}C  best=${formatDifficulty(b.bestDifficulty)}`
        ),
      ];
      onAppendEntry({
        id: `out-${Date.now()}`,
        kind: 'output',
        timestamp: ts,
        text: lines.join('\n'),
      });
      return;
    }

    if (lower === 'eva mine start' || lower === 'eva mine stop') {
      const isStart = lower.endsWith('start');
      const id = `out-${Date.now()}`;
      onAppendEntry({
        id,
        kind: 'output',
        timestamp: ts,
        text: isStart
          ? `Prepared command to start Stratum v1 mining on ${minerBoards.length} ESP32/Bitaxe board(s) (${minerConfig.poolHost}:${minerConfig.poolPort}).`
          : `Prepared command to pause all ${minerBoards.length} mining board(s).`,
        actions: [
          {
            type: isStart ? 'start_mining' : 'stop_mining',
            label: isStart ? 'Start all miners' : 'Pause all miners',
          },
        ],
      });
      return;
    }

    if (connectivity === 'offline') {
      onAppendEntry({
        id: `err-${Date.now()}`,
        kind: 'error',
        timestamp: ts,
        text: 'Offline mode active: natural-language shell requests require internet or data access. Built-in commands (help, eva probe, eva status, eva drivers, clear) remain available locally.',
      });
      return;
    }

    setBusy(true);
    try {
      const resp = await fetch('/api/os/shell', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: cmd,
          learnedContext,
          context: {
            profile: profile.name,
            arch: profile.arch,
            ramGB: profile.ramGB,
            accelerator: profile.accelerator,
            powerWatts: profile.powerWatts,
            objective,
            connectivity,
            activeSlot,
            footprintMB: metrics.footprintMB,
            idleRamMB: metrics.idleRamMB,
            drivers: profile.drivers.map((d) => ({
              id: d.id,
              subsystem: d.subsystem,
              status: d.status,
              nativeDriver: d.nativeDriver,
            })),
            queuedItems: syncQueue.length,
            miners: {
              pool: `${minerConfig.poolHost}:${minerConfig.poolPort}`,
              mode: minerConfig.mode,
              tuning: minerConfig.tuning,
              activeCount: minerBoards.filter((b) => b.status === 'mining').length,
              totalCount: minerBoards.length,
              boards: minerBoards.map((b) => ({
                name: b.name,
                class: b.boardClass,
                status: b.status,
                hashrate: formatHashrate(b.hashrateHps),
                tempC: Math.round(b.tempC),
              })),
            },
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        onAppendEntry({
          id: `err-${Date.now()}`,
          kind: 'error',
          timestamp: ts,
          text: data?.error || 'Command failed.',
        });
        return;
      }

      onAppendEntry({
        id: `out-${Date.now()}`,
        kind: 'output',
        timestamp: ts,
        text: data.output || 'Done.',
        actions: Array.isArray(data.actions) ? data.actions : undefined,
      });
    } catch (err) {
      onAppendEntry({
        id: `err-${Date.now()}`,
        kind: 'error',
        timestamp: ts,
        text: err instanceof Error ? err.message : 'Unable to reach Eva OS shell backend.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#0C121C] text-slate-200 font-mono">
      {/* Quick Command Strip */}
      <div className="px-4 py-2.5 border-b border-slate-800/90 flex items-center gap-2 overflow-x-auto shrink-0">
        {QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => runCommand(cmd)}
            disabled={busy}
            className="px-2.5 py-1 rounded-md text-[11px] bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition-colors whitespace-nowrap shrink-0"
          >
            {cmd}
          </button>
        ))}
      </div>

      {/* Output History */}
      <div className="flex-1 overflow-auto p-4 space-y-3 text-xs leading-relaxed">
        {entries.map((entry) => (
          <div key={entry.id} className="space-y-1.5">
            {entry.kind === 'input' ? (
              <div className="flex items-start gap-2 text-sky-300">
                <span className="text-slate-500 select-none">eva@{profile.id}:~$</span>
                <span>{entry.text}</span>
              </div>
            ) : entry.kind === 'error' ? (
              <pre className="whitespace-pre-wrap break-words text-rose-400">{entry.text}</pre>
            ) : entry.kind === 'system' ? (
              <pre className="whitespace-pre-wrap break-words text-slate-400">{entry.text}</pre>
            ) : (
              <pre className="whitespace-pre-wrap break-words text-slate-200">{entry.text}</pre>
            )}

            {entry.actions && entry.actions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {entry.actions.map((act, idx) => (
                  <button
                    key={`${entry.id}-${idx}`}
                    type="button"
                    disabled={entry.applied}
                    onClick={() => onExecuteAction(act, entry.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-sans font-medium bg-[#0067C0] hover:bg-[#005BA1] disabled:bg-emerald-700/80 text-white transition-colors"
                  >
                    {entry.applied && <Check className="w-3 h-3" />}
                    {entry.applied ? `Applied: ${act.label}` : `Run: ${act.label}`}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="text-slate-400">Eva is processing...</div>}
        <div ref={bottomRef} />
      </div>

      {/* Prompt Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runCommand(input);
        }}
        className="px-4 py-3 border-t border-slate-800/90 flex items-center gap-2 shrink-0 bg-[#090E16]"
      >
        <span className="text-xs text-slate-500 whitespace-nowrap shrink-0 hidden sm:inline">
          eva@{profile.id}:~$
        </span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a command or ask Eva to optimize, expand, or update..."
          className="flex-1 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none min-w-0"
        />
        {onOpenVoice && (
          <button
            type="button"
            onClick={onOpenVoice}
            title="Voice command"
            aria-label="Open Eva voice commands"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-slate-800 hover:bg-slate-700 text-sky-400 transition-colors shrink-0"
          >
            <Mic className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="submit"
          disabled={busy || !input.trim()}
          aria-label="Run command"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-sans font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 transition-colors shrink-0"
        >
          <CornerDownLeft className="w-3.5 h-3.5" />
          Run
        </button>
      </form>
    </div>
  );
}
