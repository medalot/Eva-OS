import { useEffect, useState } from 'react';
import {
  ArrowRight,
  RefreshCw,
  Wifi,
  WifiOff,
  Radio,
  Download,
  Maximize2,
  X,
  ChevronLeft,
  ChevronRight,
  Rocket,
  TrendingUp,
  ShieldCheck,
  Compass,
} from 'lucide-react';
import type {
  ConnectivityMode,
  DeploymentMode,
  HardwareProfile,
  NavSection,
  OptimizationObjective,
  QueuedSyncItem,
} from '../types.ts';
import { computeProfileMetrics, OBJECTIVE_META } from '../data/presets.ts';
import { ALL_IN_ONE_STAGES, DEPLOYMENT_MODES } from '../data/deployments.ts';
import { HardwareImage } from '../components/HardwareImage.tsx';
import { FootprintScalingChart } from '../components/Charts.tsx';
import { GrowthScalingPanel } from '../components/GrowthScalingPanel.tsx';
import { useI18n } from '../i18n/index.tsx';

interface OverviewViewProps {
  profiles: HardwareProfile[];
  activeProfile: HardwareProfile;
  objective: OptimizationObjective;
  connectivity: ConnectivityMode;
  syncQueue: QueuedSyncItem[];
  activeSlot: 'A' | 'B';
  autoExpand: boolean;
  autoUpdate: boolean;
  autoDeviceUpdates: boolean;
  pendingDeviceUpdatesCount: number;
  onSelectProfile: (id: string) => void;
  onNavigate: (id: NavSection) => void;
  onOpenExport: (mode?: DeploymentMode) => void;
  onPreviewHud: () => void;
  onSetConnectivity: (mode: ConnectivityMode) => void;
  onFlushQueue: () => void;
  onQuickEvolve: () => void;
  onApplyScaling: (cores: number, ramGB: number) => void;
  onToggleAutoExpand: () => void;
  onToggleAutoUpdate: () => void;
  onInstallAllDeviceUpdates: () => void;
  onOpenTour?: () => void;
  isSyncing: boolean;
}

const STAGES = [
  {
    index: '01',
    title: 'Minimal seed boot',
    detail: '18 MB All-in-One seed (or 42 MB Standard) with EFI, USB, VirtIO, and generic Wi-Fi, Bluetooth, and data drivers.',
  },
  {
    index: '02',
    title: 'Hardware probe',
    detail: 'Detects CPU ISA, SIMD width, GPU/NPU silicon, storage queues, RAM, and thermal envelope.',
  },
  {
    index: '03',
    title: 'Online expansion',
    detail: 'With internet or data access, pulls only native drivers and runtimes matching this device.',
  },
  {
    index: '04',
    title: 'Self-optimization',
    detail: 'Tunes governor, zswap, hugepages, and I/O schedulers for maximum performance per watt.',
  },
  {
    index: '05',
    title: 'Atomic A/B update',
    detail: 'Writes signed deltas to the inactive slot with instant rollback on failed health checks.',
  },
];

const DESKTOP_GALLERY = [
  {
    id: 'desktop-light',
    title: 'Desktop (Light Mode)',
    subtitle: 'x86_64 PC · Mica bloom UI & Terminal',
    src: '/src/assets/images/eva_desktop_light_1797830075489.webp',
    aspect: 'aspect-[16/9]',
  },
  {
    id: 'desktop-dark',
    title: 'Desktop (Dark Mode + Proton)',
    subtitle: 'Workstation · Proton launcher & monitor',
    src: '/src/assets/images/eva_desktop_dark_1797830075655.webp',
    aspect: 'aspect-[16/9]',
  },
  {
    id: 'sbc-desktop',
    title: 'Raspberry Pi / SBC Mode',
    subtitle: 'ARM64 · Lightweight core & GPIO status',
    src: '/src/assets/images/eva_sbc_desktop_1797830078712.webp',
    aspect: 'aspect-[16/9]',
  },
  {
    id: 'tablet-mode',
    title: 'Tablet Split-Screen',
    subtitle: 'ARM64 Tablet · Touch dock & dual panes',
    src: '/src/assets/images/eva_tablet_mode_1797830076073.webp',
    aspect: 'aspect-[4/3]',
  },
  {
    id: 'phone-mode',
    title: 'Phone Mobile Shell',
    subtitle: 'ARM64 Phone · Eva card & floating dock',
    src: '/src/assets/images/eva_phone_mode_1797830077251.webp',
    aspect: 'aspect-[9/16]',
  },
  {
    id: 'switch-handheld-mode',
    title: 'Switch / Hybrid Handheld',
    subtitle: 'ARM64 OLED · Detachable controllers & TV dock',
    src: '/src/assets/images/hw_switch_handheld_1797917675644.webp',
    aspect: 'aspect-[16/9]',
  },
  {
    id: 'pc-handheld-mode',
    title: 'PC Gaming Handheld',
    subtitle: 'x86_64 APU · Proton, VRR & gamepad shell',
    src: '/src/assets/images/hw_pc_handheld_1797917675916.webp',
    aspect: 'aspect-[16/9]',
  },
  {
    id: 'tv-box-mode',
    title: 'Smart TV & TV Box (10-Foot UI)',
    subtitle: 'ARM64 4K · HDMI-CEC remote & Google TV apps',
    src: '/src/assets/images/hw_tv_box_1797917676993.webp',
    aspect: 'aspect-[16/9]',
  },
  {
    id: 'esp32-miner-mode',
    title: 'ESP32 Bitcoin Miner',
    subtitle: '520 KB SRAM · Stratum v1 solo miner & ASIC bridge',
    src: '/src/assets/images/hw_esp32_miner_1797918808050.webp',
    aspect: 'aspect-[16/9]',
  },
] as const;

export function OverviewView({
  profiles,
  activeProfile,
  objective,
  connectivity,
  syncQueue,
  activeSlot,
  autoExpand,
  autoUpdate,
  autoDeviceUpdates,
  pendingDeviceUpdatesCount,
  onSelectProfile,
  onNavigate,
  onOpenExport,
  onPreviewHud,
  onSetConnectivity,
  onFlushQueue,
  onQuickEvolve,
  onApplyScaling,
  onToggleAutoExpand,
  onToggleAutoUpdate,
  onInstallAllDeviceUpdates,
  onOpenTour,
  isSyncing,
}: OverviewViewProps) {
  const { t } = useI18n();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    if (selectedIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIdx(null);
      } else if (e.key === 'ArrowLeft') {
        setSelectedIdx((prev) =>
          prev === null ? null : (prev - 1 + DESKTOP_GALLERY.length) % DESKTOP_GALLERY.length
        );
      } else if (e.key === 'ArrowRight') {
        setSelectedIdx((prev) =>
          prev === null ? null : (prev + 1) % DESKTOP_GALLERY.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIdx]);
  const metrics = computeProfileMetrics(activeProfile, objective);

  const handleSimulateGrowth = () => {
    const nextCores = activeProfile.cpuCores >= 256 ? 256 : Math.min(256, Math.max(activeProfile.cpuCores + 2, Math.round(activeProfile.cpuCores * 1.5)));
    const nextRam = activeProfile.ramGB >= 4096 ? 4096 : Math.min(4096, Math.round(activeProfile.ramGB * 2));
    if (nextCores === activeProfile.cpuCores && nextRam === activeProfile.ramGB) {
      onNavigate('evolution');
      return;
    }
    onApplyScaling(nextCores, nextRam);
  };

  const stageProgress =
    connectivity === 'offline'
      ? 2
      : metrics.specializationRatio >= 75
        ? 5
        : metrics.specializationRatio >= 40
          ? 4
          : 3;

  const ConnIcon = connectivity === 'online' ? Wifi : connectivity === 'metered' ? Radio : WifiOff;

  return (
    <div className="p-5 sm:p-7 space-y-7 max-w-6xl mx-auto">
      {/* Hardware Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>{activeProfile.tierLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{activeProfile.arch}</span>
              <span aria-hidden="true">·</span>
              <span>{metrics.scaling.tierLabel} tier ({activeProfile.cpuCores}C / {activeProfile.ramGB} GB)</span>
              <span aria-hidden="true">·</span>
              <span>Slot {activeSlot} active</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
              {activeProfile.name} {t.overview.heroSubtitleSuffix}
            </h1>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {activeProfile.cpuModel} with {activeProfile.ramGB} GB memory and{' '}
              {activeProfile.accelerator.toLowerCase()}. When internet or data access is available,
              Eva OS fetches verified driver upgrades and self-optimizes automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onQuickEvolve}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t.overview.openEva}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('hardware')}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
            >
              {t.overview.manageDrivers}
            </button>
            <button
              type="button"
              onClick={() => onOpenExport('all-in-one')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              {t.overview.deployInstaller}
            </button>
            {onOpenTour && (
              <button
                type="button"
                onClick={onOpenTour}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium text-[#0067C0] dark:text-[#60A5FA] hover:bg-[#0067C0]/10 dark:hover:bg-[#3B82F6]/15 transition-colors whitespace-nowrap shrink-0"
              >
                <Compass className="w-4 h-4" />
                {t.overview.takeTour}
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col">
          <HardwareImage
            src={activeProfile.imageUrl}
            alt={`${activeProfile.name} hardware chassis`}
            label={activeProfile.name}
            aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full min-h-[190px]"
            className="rounded-xl border border-slate-300/70 dark:border-slate-700/70"
          />
        </div>
      </section>

      {/* Connectivity & Data Access Strip */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3.5 px-4 rounded-xl bg-white/65 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <ConnIcon className="w-4 h-4 mt-0.5 sm:mt-0 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {connectivity === 'online'
                ? t.overview.connOnline
                : connectivity === 'metered'
                  ? t.overview.connMetered
                  : t.overview.connOffline}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {syncQueue.length > 0
                ? `${syncQueue.length} expansion item${syncQueue.length === 1 ? '' : 's'} waiting to sync`
                : t.overview.manifestSynced}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-900/70">
            {(['online', 'metered', 'offline'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSetConnectivity(m)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 capitalize ${
                  connectivity === m
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {m === 'online' ? t.common.online : m === 'metered' ? t.common.metered : t.common.offline}
              </button>
            ))}
          </div>
          {syncQueue.length > 0 && connectivity !== 'offline' && (
            <button
              type="button"
              onClick={onFlushQueue}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] text-white disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? t.common.syncing : t.common.syncNow}
            </button>
          )}
        </div>
      </section>

      {/* 4-Column Metric Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-200/90 dark:border-slate-700/70 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/90 dark:divide-slate-700/70">
        <div className="py-4 pr-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Image footprint</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.footprintMB} <span className="text-sm font-normal text-slate-500">MB</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            From {activeProfile.seedSizeMB} MB seed
          </div>
        </div>

        <div className="py-4 px-0 sm:px-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Idle memory</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.idleRamMB} <span className="text-sm font-normal text-slate-500">MB</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {OBJECTIVE_META[objective].label} profile
          </div>
        </div>

        <div className="py-4 pr-4 lg:px-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Driver specialization</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.specializationRatio}%
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {metrics.specializedCount} native · {metrics.prunedCount} pruned
          </div>
        </div>

        <div className="py-4 pl-0 sm:pl-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Estimated boot</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {(metrics.bootMs / 1000).toFixed(2)} <span className="text-sm font-normal text-slate-500">s</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {metrics.efficiencyMultiplier.toFixed(2)}× throughput baseline
          </div>
        </div>
      </section>

      {/* Autonomous Lifecycle: Self-Deployed, Self-Updating, Self-Growing */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Autonomous lifecycle
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Eva OS deploys unattended, updates itself and device firmware atomically, and scales automatically as hardware grows.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Slot {activeSlot} · {autoExpand && autoUpdate && autoDeviceUpdates ? 'Full autopilot' : 'Custom policy'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Self-Deployed */}
          <div className="p-4 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Rocket className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA]" />
                  Self-deployed
                </span>
                <button
                  type="button"
                  onClick={onToggleAutoExpand}
                  className={`text-[11px] font-medium hover:underline ${
                    autoExpand
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {autoExpand ? 'Auto-on' : 'Manual'}
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Unattended 42 MB seed probes silicon, writes A/B slots, and deploys systemd update + growth watchdogs via <span className="font-mono">INSTALL.SH</span> / <span className="font-mono">USERDATA.YML</span>.
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Rufus · PXE · Cloud-init
              </span>
              <button
                type="button"
                onClick={() => onOpenExport('standard')}
                className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
              >
                Export ISO
              </button>
            </div>
          </div>

          {/* Self-Updating */}
          <div className="p-4 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA]" />
                  Self-updating
                </span>
                <button
                  type="button"
                  onClick={onToggleAutoUpdate}
                  className={`text-[11px] font-medium hover:underline ${
                    autoUpdate
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {autoUpdate ? 'Auto-on' : 'Paused'}
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Signed OS deltas plus CPU microcode, GPU, chipset, and UEFI/LVFS updates stage to the inactive slot with instant health-gated rollback.
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {pendingDeviceUpdatesCount} device update{pendingDeviceUpdatesCount === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={pendingDeviceUpdatesCount > 0 ? onInstallAllDeviceUpdates : () => onNavigate('optimizer')}
                className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
              >
                {pendingDeviceUpdatesCount > 0 ? (connectivity === 'offline' ? 'Queue all' : 'Apply all') : 'Open Update'}
              </button>
            </div>
          </div>

          {/* Self-Growing */}
          <div className="p-4 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <TrendingUp className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA]" />
                  Self-growing
                </span>
                <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {metrics.scaling.tierLabel}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <span className="font-mono">eva-growth-watch.sh</span> detects added RAM, cores, or GPUs and rescales zswap, hugepages, AI threads, and I/O queues automatically.
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {activeProfile.cpuCores}C · {activeProfile.ramGB} GB
              </span>
              <button
                type="button"
                onClick={handleSimulateGrowth}
                className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
              >
                {activeProfile.ramGB >= 4096 && activeProfile.cpuCores >= 256 ? 'Max tier' : 'Simulate upgrade'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Specialized Deployment Editions: All-in-One, On-the-Go, HUD, Seedling */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Deployment editions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Start with one tiny 18 MB All-in-One seed that expands after first boot and upgrades automatically—or pick a single-purpose image below.
          </p>
        </div>

        {/* Flagship All-in-One Card */}
        <div className="p-4 sm:p-5 rounded-xl bg-white/85 dark:bg-slate-800/55 border border-[#0067C0]/40 dark:border-[#60A5FA]/40 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  All-in-One small-seed deployment
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-[#0067C0] dark:text-[#60A5FA]">
                  18 MB → {metrics.footprintMB} MB
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 max-w-2xl">
                One image boots on any BIOS, UEFI, Pi, handheld, TV box, or Termux target. On first boot, <span className="font-mono">EVAGROW.SH</span> selects your role (<span className="font-mono">AIO.CFG</span>, <span className="font-mono">OTG.CFG</span>, <span className="font-mono">HUD.CFG</span>, <span className="font-mono">SEEDLING.CFG</span>), expands only what fits, and hands off to hourly atomic A/B upgrades.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenExport('all-in-one')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Deploy All-in-One
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
            {ALL_IN_ONE_STAGES.map((st) => (
              <div key={st.step} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[#0067C0] dark:text-[#60A5FA] font-semibold">
                    {st.step}. {st.title}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">{st.metric}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {st.detail}
                </p>
              </div>
            ))}
          </div>
          {(() => {
            const id = activeProfile.id;
            const role =
              id === 'esp32-btc-miner'
                ? { name: 'esp32-miner-host', cfg: 'AIO.CFG + eva-miner-bridge.service' }
                : id === 'switch-handheld-arm64'
                  ? { name: 'switch-hybrid-handheld', cfg: 'AIO.CFG (Switchroot/Hekate)' }
                  : id === 'pc-handheld-x64'
                    ? { name: 'x86-gaming-handheld', cfg: 'AIO.CFG (Handheld UEFI)' }
                    : id === 'smart-tv-box-arm64'
                      ? { name: 'smart-tv-box', cfg: 'AIO.CFG (10-foot HDMI-CEC)' }
                      : id === 'phone-arm64' || id === 'tablet-arm64'
                        ? { name: 'android-phone-tablet', cfg: 'AIO.CFG + MOBILE.SH (GAPPS/microG)' }
                        : activeProfile.ramGB <= 1.5
                          ? { name: 'seedling', cfg: 'SEEDLING.CFG' }
                          : { name: 'standard', cfg: 'AIO.CFG' };
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-700/60 text-[11px]">
                <span className="text-slate-600 dark:text-slate-400">
                  First-boot <span className="font-mono">EVAGROW.SH</span> match for <strong className="text-slate-800 dark:text-slate-200">{activeProfile.name}</strong>:
                </span>
                <span className="font-mono text-[#0067C0] dark:text-[#60A5FA]">
                  role={role.name} · {role.cfg}
                </span>
              </div>
            );
          })()}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DEPLOYMENT_MODES.filter((m) => m.id !== 'standard' && m.id !== 'all-in-one').map((mode) => (
            <div
              key={mode.id}
              className="rounded-xl overflow-hidden bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 flex flex-col"
            >
              {mode.imageUrl && (
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-200 dark:bg-slate-900">
                  <img
                    src={mode.imageUrl}
                    alt={mode.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {mode.shortLabel}
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {mode.seedMB} MB seed
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {mode.tagline}
                  </p>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
                    {mode.persistence}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    /{mode.configFile}
                  </span>
                  <div className="flex items-center gap-3">
                    {mode.id === 'hud' && (
                      <button
                        type="button"
                        onClick={onPreviewHud}
                        className="text-xs font-medium text-slate-700 dark:text-slate-200 hover:underline whitespace-nowrap"
                      >
                        Preview HUD
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenExport(mode.id)}
                      className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
                    >
                      Deploy {mode.shortLabel}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Self-Install Lifecycle + Footprint Scaling */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        <div className="lg:col-span-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Self-installing lifecycle
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Same core image installs on phones, tablets, SBCs, laptops, and bare-metal GPU servers.
            </p>
          </div>
          <ol className="space-y-3">
            {STAGES.map((stage, i) => {
              const reached = i < stageProgress;
              return (
                <li
                  key={stage.index}
                  className="flex gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800/80 last:border-b-0 last:pb-0"
                >
                  <span
                    className={`font-mono text-xs tabular-nums pt-0.5 shrink-0 ${
                      reached
                        ? 'text-[#0067C0] dark:text-[#60A5FA] font-semibold'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {stage.index}.
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                      <span>{stage.title}</span>
                      <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        {reached ? 'Active' : 'Waiting'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {stage.detail}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="lg:col-span-7">
          <FootprintScalingChart
            profiles={profiles}
            activeId={activeProfile.id}
            objective={objective}
            onSelect={onSelectProfile}
          />
        </div>
      </section>

      {/* Interactive RAM & CPU Core Growth Scaling */}
      <GrowthScalingPanel
        profile={activeProfile}
        objective={objective}
        onApplyScaling={onApplyScaling}
      />

      {/* Eva OS Desktop Gallery across devices */}
      <section className="pt-4 border-t border-slate-200/80 dark:border-slate-700/70 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Eva OS desktop gallery
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Adaptive frosted interface scaling across desktops, Raspberry Pi SBCs, handheld consoles, tablets, phones, 4K TV boxes, and ESP32 miners. Click any preview to inspect full size.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DESKTOP_GALLERY.slice(0, 3).map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className="group text-left rounded-xl overflow-hidden bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70 hover:border-[#0067C0] dark:hover:border-[#60A5FA] transition-colors"
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-200 dark:bg-slate-900">
                <img
                  src={item.src}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
                <span className="absolute right-2.5 bottom-2.5 p-1.5 rounded-md bg-slate-950/65 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="p-3">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{item.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.subtitle}</div>
              </div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
          <button
            type="button"
            onClick={() => setSelectedIdx(3)}
            className="sm:col-span-8 group text-left rounded-xl overflow-hidden bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70 hover:border-[#0067C0] dark:hover:border-[#60A5FA] transition-colors flex flex-col"
          >
            <div className="relative aspect-[4/3] w-full max-h-[340px] overflow-hidden bg-slate-200 dark:bg-slate-900 flex-1">
              <img
                src={DESKTOP_GALLERY[3].src}
                alt={DESKTOP_GALLERY[3].title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
              />
              <span className="absolute right-2.5 bottom-2.5 p-1.5 rounded-md bg-slate-950/65 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                <Maximize2 className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="p-3">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{DESKTOP_GALLERY[3].title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{DESKTOP_GALLERY[3].subtitle}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedIdx(4)}
            className="sm:col-span-4 group text-left rounded-xl overflow-hidden bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70 hover:border-[#0067C0] dark:hover:border-[#60A5FA] transition-colors flex flex-col"
          >
            <div className="relative aspect-[9/16] w-full max-h-[340px] overflow-hidden bg-slate-200 dark:bg-slate-900 flex-1 flex items-center justify-center">
              <img
                src={DESKTOP_GALLERY[4].src}
                alt={DESKTOP_GALLERY[4].title}
                referrerPolicy="no-referrer"
                className="h-full w-auto object-cover group-hover:scale-[1.02] transition-transform duration-200"
              />
              <span className="absolute right-2.5 bottom-2.5 p-1.5 rounded-md bg-slate-950/65 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                <Maximize2 className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="p-3">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{DESKTOP_GALLERY[4].title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{DESKTOP_GALLERY[4].subtitle}</div>
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {DESKTOP_GALLERY.slice(5, 9).map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedIdx(idx + 5)}
              className="group text-left rounded-xl overflow-hidden bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70 hover:border-[#0067C0] dark:hover:border-[#60A5FA] transition-colors"
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-200 dark:bg-slate-900">
                <img
                  src={item.src}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
                <span className="absolute right-2.5 bottom-2.5 p-1.5 rounded-md bg-slate-950/65 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="p-3">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{item.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.subtitle}</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {selectedIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={DESKTOP_GALLERY[selectedIdx].title}
          className="fixed inset-0 z-[980] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedIdx(null)}
        >
          <div
            className="relative max-w-5xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-slate-100">
              <div>
                <div className="text-sm font-semibold">{DESKTOP_GALLERY[selectedIdx].title}</div>
                <div className="text-xs text-slate-400">{DESKTOP_GALLERY[selectedIdx].subtitle}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIdx(null)}
                aria-label="Close preview"
                className="p-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative w-full flex items-center justify-center">
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => setSelectedIdx((selectedIdx - 1 + DESKTOP_GALLERY.length) % DESKTOP_GALLERY.length)}
                className="absolute left-2 z-10 p-2 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <img
                src={DESKTOP_GALLERY[selectedIdx].src}
                alt={DESKTOP_GALLERY[selectedIdx].title}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] max-w-full rounded-xl border border-slate-700/80 shadow-2xl object-contain"
              />

              <button
                type="button"
                aria-label="Next image"
                onClick={() => setSelectedIdx((selectedIdx + 1) % DESKTOP_GALLERY.length)}
                className="absolute right-2 z-10 p-2 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
