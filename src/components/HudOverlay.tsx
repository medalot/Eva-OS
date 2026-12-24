import { useEffect, useState } from 'react';
import { Activity, Cpu, Pickaxe, Sparkles, Wifi, WifiOff, Radio, X } from 'lucide-react';
import type { ConnectivityMode, HardwareProfile, OptimizationObjective } from '../types.ts';
import { computeProfileMetrics } from '../data/presets.ts';
import { formatHashrate } from '../data/miner.ts';

interface HudOverlayProps {
  open: boolean;
  profile: HardwareProfile;
  objective: OptimizationObjective;
  connectivity: ConnectivityMode;
  activeSlot: 'A' | 'B';
  minerActiveCount: number;
  minerHashrateHps: number;
  onExit: () => void;
  onOpenDeployHud: () => void;
}

export function HudOverlay({
  open,
  profile,
  objective,
  connectivity,
  activeSlot,
  minerActiveCount,
  minerHashrateHps,
  onExit,
  onOpenDeployHud,
}: HudOverlayProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNow(new Date()), 1000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onExit]);

  if (!open) return null;

  const metrics = computeProfileMetrics(profile, objective);
  const NetIcon = connectivity === 'online' ? Wifi : connectivity === 'metered' ? Radio : WifiOff;

  return (
    <div
      role="dialog"
      aria-label="Eva OS HUD Mode Preview"
      className="fixed inset-0 z-[980] bg-slate-950/92 backdrop-blur-md text-cyan-50 flex flex-col justify-between p-6 sm:p-8 select-none"
    >
      {/* Top minimal horizon telemetry bar */}
      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-cyan-300 text-xs font-mono tracking-widest uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            Eva HUD · {profile.name}
          </div>
          <div className="text-4xl sm:text-5xl font-light font-mono tabular-nums tracking-tight text-white">
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
          <div className="text-xs font-mono text-cyan-200/70">
            {now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · Slot {activeSlot} · {metrics.scaling.tierLabel.toUpperCase()}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-cyan-400/35 rounded text-[11px] font-mono text-cyan-200">
            <NetIcon className="w-3.5 h-3.5" />
            {connectivity.toUpperCase()}
          </span>
          <button
            type="button"
            onClick={onOpenDeployHud}
            className="px-3 py-1.5 rounded border border-cyan-400/40 hover:bg-cyan-400/15 text-xs font-mono text-cyan-100 transition-colors"
          >
            Export HUD .iso
          </button>
          <button
            type="button"
            onClick={onExit}
            aria-label="Exit HUD preview"
            className="p-1.5 rounded border border-white/20 hover:bg-white/10 text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center subtle horizon reticle */}
      <div className="relative flex flex-col items-center justify-center flex-1 pointer-events-none">
        <div className="w-56 h-56 sm:w-64 sm:h-64 rounded-full border border-cyan-400/20 flex items-center justify-center">
          <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-full border border-cyan-300/30 border-dashed flex flex-col items-center justify-center text-center px-4">
            <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-cyan-300/80">
              Glanceable Mode
            </div>
            <div className="text-2xl font-mono tabular-nums text-white mt-1">
              {metrics.footprintMB} MB
            </div>
            <div className="text-[11px] font-mono text-cyan-200/75 mt-0.5">
              {metrics.estimatedWatts} W · {metrics.idleRamMB} MB RAM
            </div>
          </div>
        </div>
        <div className="mt-5 text-xs font-mono text-cyan-200/70 tracking-wide">
          OLED-safe black · Voice-first Eva standby · Zero desktop chrome
        </div>
      </div>

      {/* Bottom minimal telemetry strip */}
      <footer className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-cyan-400/20 pt-4 font-mono text-xs">
        <div className="flex items-center gap-2.5 text-cyan-100">
          <Cpu className="w-4 h-4 text-cyan-300 shrink-0" />
          <div>
            <div className="text-[10px] text-cyan-300/70 uppercase">Compute</div>
            <div className="tabular-nums">
              {profile.cpuCores}C · {profile.ramGB} GB · {metrics.scaling.compute.aiThreads} AI thr
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-cyan-100">
          <Activity className="w-4 h-4 text-cyan-300 shrink-0" />
          <div>
            <div className="text-[10px] text-cyan-300/70 uppercase">Objective</div>
            <div>{objective.replace('_', ' ').toUpperCase()} · {metrics.specializationRatio}% native</div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-cyan-100">
          <Pickaxe className="w-4 h-4 text-cyan-300 shrink-0" />
          <div>
            <div className="text-[10px] text-cyan-300/70 uppercase">Eva Miner</div>
            <div className="tabular-nums">
              {minerActiveCount > 0 ? `${formatHashrate(minerHashrateHps)} (${minerActiveCount} active)` : 'Idle / standby'}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
