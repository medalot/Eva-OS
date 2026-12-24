import { useEffect, useState } from 'react';
import { Check, Cpu, MemoryStick, RotateCcw } from 'lucide-react';
import type { HardwareProfile, OptimizationObjective } from '../types.ts';
import { computeScalingPlan, SCALING_TIERS } from '../data/presets.ts';

interface GrowthScalingPanelProps {
  profile: HardwareProfile;
  objective: OptimizationObjective;
  onApplyScaling: (cores: number, ramGB: number) => void;
}

const CORE_STEPS = [1, 2, 4, 6, 8, 10, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256];
const RAM_STEPS = [0.5, 1, 2, 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384, 512, 1024, 2048, 4096];

const QUICK_SCALES = [
  { label: 'IoT 2 GB', cores: 2, ramGB: 2 },
  { label: 'Pi 8 GB', cores: 4, ramGB: 8 },
  { label: 'Laptop 16 GB', cores: 8, ramGB: 16 },
  { label: 'Desktop 32 GB', cores: 12, ramGB: 32 },
  { label: 'Workstation 128 GB', cores: 32, ramGB: 128 },
  { label: 'Server 512 GB', cores: 64, ramGB: 512 },
  { label: 'Cluster 2 TB', cores: 256, ramGB: 2048 },
];

function nearestIndex(steps: number[], value: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < steps.length; i++) {
    const d = Math.abs(Math.log(Math.max(0.1, steps[i])) - Math.log(Math.max(0.1, value)));
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function formatRam(gb: number): string {
  if (gb >= 1024) return `${(gb / 1024).toFixed(gb % 1024 === 0 ? 0 : 1)} TB`;
  if (gb < 1) return `${Math.round(gb * 1024)} MB`;
  return `${gb} GB`;
}

export function GrowthScalingPanel({
  profile,
  objective,
  onApplyScaling,
}: GrowthScalingPanelProps) {
  const [simCores, setSimCores] = useState(profile.cpuCores);
  const [simRamGB, setSimRamGB] = useState(profile.ramGB);
  const [applied, setApplied] = useState(false);

  // Sync simulator sliders when user switches hardware profiles
  useEffect(() => {
    setSimCores(profile.cpuCores);
    setSimRamGB(profile.ramGB);
    setApplied(false);
  }, [profile.id, profile.cpuCores, profile.ramGB]);

  const plan = computeScalingPlan(simCores, simRamGB, objective);
  const isModified = simCores !== profile.cpuCores || simRamGB !== profile.ramGB;

  const coreIdx = nearestIndex(CORE_STEPS, simCores);
  const ramIdx = nearestIndex(RAM_STEPS, simRamGB);

  const osGB = Math.min(simRamGB * 0.35, plan.memory.osCoreMB / 1024);
  const totalBar = Math.max(0.5, simRamGB);
  const osPct = Math.max(2, (osGB / totalBar) * 100);
  const aiPct = Math.max(4, (plan.memory.aiHeadroomGB / totalBar) * 100);
  const winPct = Math.max(4, (plan.memory.winCompatBudgetGB / totalBar) * 100);
  const cachePct = Math.max(4, 100 - osPct - aiPct - winPct);

  const activeTierIdx = SCALING_TIERS.findIndex((t) => t.id === plan.tierId);

  const handleApply = () => {
    onApplyScaling(simCores, simRamGB);
    setApplied(true);
    window.setTimeout(() => setApplied(false), 2200);
  };

  return (
    <section className="p-5 sm:p-6 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-[#0067C0] dark:text-[#60A5FA]">
              {plan.tierLabel} tier
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {simCores} cores · {formatRam(simRamGB)} RAM
            </span>
            {isModified && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-400">Previewing upgrade</span>
              </>
            )}
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Scale for growth (RAM & CPU cores)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {plan.summary} Adjust memory and core count below to preview how Eva OS automatically expands budgets, hugepages, queues, and local AI headroom.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isModified && (
            <button
              type="button"
              onClick={() => {
                setSimCores(profile.cpuCores);
                setSimRamGB(profile.ramGB);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={handleApply}
            disabled={!isModified && !applied}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {applied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Applied to {profile.name}
              </>
            ) : (
              `Apply to ${profile.name}`
            )}
          </button>
        </div>
      </div>

      {/* Quick jump steps */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_SCALES.map((preset) => {
          const active = simCores === preset.cores && simRamGB === preset.ramGB;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setSimCores(preset.cores);
                setSimRamGB(preset.ramGB);
                setApplied(false);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0067C0] dark:bg-[#2563EB] border-[#0067C0] dark:border-[#2563EB] text-white'
                  : 'bg-white/70 dark:bg-slate-900/50 border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Core & RAM Sliders */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="eva-scale-cores"
              className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200"
            >
              <Cpu className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA]" />
              CPU Cores
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {simCores} {simCores === 1 ? 'core' : 'cores'}
            </span>
          </div>
          <input
            id="eva-scale-cores"
            type="range"
            min={0}
            max={CORE_STEPS.length - 1}
            step={1}
            value={coreIdx}
            onChange={(e) => {
              setSimCores(CORE_STEPS[Number(e.target.value)]);
              setApplied(false);
            }}
            className="w-full accent-[#0067C0] dark:accent-[#3B82F6] cursor-pointer"
          />
          <div className="flex justify-between font-mono text-[10px] text-slate-400 dark:text-slate-500">
            <span>1C</span>
            <span>8C</span>
            <span>32C</span>
            <span>128C</span>
            <span>256C</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="eva-scale-ram"
              className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200"
            >
              <MemoryStick className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA]" />
              System Memory (RAM)
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {formatRam(simRamGB)}
            </span>
          </div>
          <input
            id="eva-scale-ram"
            type="range"
            min={0}
            max={RAM_STEPS.length - 1}
            step={1}
            value={ramIdx}
            onChange={(e) => {
              setSimRamGB(RAM_STEPS[Number(e.target.value)]);
              setApplied(false);
            }}
            className="w-full accent-[#0067C0] dark:accent-[#3B82F6] cursor-pointer"
          />
          <div className="flex justify-between font-mono text-[10px] text-slate-400 dark:text-slate-500">
            <span>512 MB</span>
            <span>8 GB</span>
            <span>32 GB</span>
            <span>256 GB</span>
            <span>4 TB</span>
          </div>
        </div>
      </div>

      {/* Stacked Memory Allocation Bar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-800 dark:text-slate-200">
            Dynamic memory budget ({formatRam(simRamGB)})
          </span>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            zswap pool {plan.memory.zswapPct}% ({formatRam(plan.memory.zswapPoolGB)}) · {plan.memory.hugepagesLabel}
          </span>
        </div>

        <div className="h-3 w-full rounded-[4px] bg-slate-200 dark:bg-slate-900 overflow-hidden flex">
          <div
            className="h-full bg-slate-500 dark:bg-slate-400 transition-all duration-200"
            style={{ width: `${osPct}%` }}
            title={`Eva OS core: ${plan.memory.osCoreMB} MB`}
          />
          <div
            className="h-full bg-[#0067C0] dark:bg-[#3B82F6] transition-all duration-200"
            style={{ width: `${aiPct}%` }}
            title={`Local AI headroom: ${formatRam(plan.memory.aiHeadroomGB)}`}
          />
          <div
            className="h-full bg-sky-500 dark:bg-sky-400 transition-all duration-200"
            style={{ width: `${winPct}%` }}
            title={`Windows / Proton budget: ${formatRam(plan.memory.winCompatBudgetGB)}`}
          />
          <div
            className="h-full bg-emerald-500/85 dark:bg-emerald-400/80 transition-all duration-200"
            style={{ width: `${cachePct}%` }}
            title={`Page cache & apps: ${formatRam(plan.memory.pageCacheGB)}`}
          />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-0.5">
          <div className="flex items-start gap-2">
            <span className="w-2.5 h-2.5 mt-0.5 rounded-[2px] bg-slate-500 dark:bg-slate-400 shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">OS core reserved</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {plan.memory.osCoreMB} MB
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span className="w-2.5 h-2.5 mt-0.5 rounded-[2px] bg-[#0067C0] dark:bg-[#3B82F6] shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Eva AI headroom</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {formatRam(plan.memory.aiHeadroomGB)}
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span className="w-2.5 h-2.5 mt-0.5 rounded-[2px] bg-sky-500 dark:bg-sky-400 shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Windows / Proton</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {formatRam(plan.memory.winCompatBudgetGB)}
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span className="w-2.5 h-2.5 mt-0.5 rounded-[2px] bg-emerald-500/85 dark:bg-emerald-400/80 shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Page cache & apps</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {formatRam(plan.memory.pageCacheGB)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Auto-scaled Kernel & Runtime Readout */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-200/80 dark:border-slate-700/70">
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Local AI model ceiling</div>
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {plan.memory.maxModelClass}
          </div>
          <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {plan.compute.aiThreads} inference threads
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Core partitioning</div>
          <div className="text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {plan.compute.systemCores} sys · {plan.compute.appCores} apps
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {plan.compute.numaAware ? 'NUMA pinned' : plan.compute.irqBalance ? 'IRQ balanced' : 'Flat SMP'}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">I/O & network queues</div>
          <div className="text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {plan.compute.ioQueues} NVMe queues
          </div>
          <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            rmem {plan.compute.netRmemMaxLabel} · swap {plan.memory.vmSwappiness}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Windows / Proton concurrency</div>
          <div className="text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            Up to {plan.compute.maxConcurrentWinApps} active
          </div>
          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            gov: {plan.compute.governor}
          </div>
        </div>
      </div>

      {/* Tier Ladder */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5 pt-1">
        {SCALING_TIERS.map((tier, idx) => {
          const isCurrent = idx === activeTierIdx;
          const isPassed = idx < activeTierIdx;
          return (
            <div
              key={tier.id}
              className={`px-2.5 py-2 rounded-lg border transition-colors ${
                isCurrent
                  ? 'bg-[#0067C0]/10 dark:bg-[#3B82F6]/15 border-[#0067C0] dark:border-[#60A5FA]'
                  : isPassed
                    ? 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-700/60'
                    : 'border-slate-200/60 dark:border-slate-800/80 opacity-70'
              }`}
            >
              <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                {tier.label}
              </div>
              <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {tier.range}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
