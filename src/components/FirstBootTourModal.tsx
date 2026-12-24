import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Cpu,
  Download,
  Eye,
  Globe,
  Layers,
  Moon,
  Pickaxe,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ConnectivityMode,
  DeploymentMode,
  HardwareProfile,
  NavSection,
} from '../types.ts';
import { DEPLOYMENT_MODES } from '../data/deployments.ts';
import { GENERIC_CONNECTIVITY_DRIVERS } from '../data/presets.ts';
import { LanguageSelector, useI18n } from '../i18n/index.tsx';

interface FirstBootTourModalProps {
  open: boolean;
  minimized: boolean;
  profiles: HardwareProfile[];
  activeProfileId: string;
  connectivity: ConnectivityMode;
  darkMode: boolean;
  onSelectProfile: (id: string) => void;
  onOpenWindow: (id: NavSection) => void;
  onOpenExport: (mode: DeploymentMode) => void;
  onPreviewHud: () => void;
  onSetConnectivity: (mode: ConnectivityMode) => void;
  onToggleDark: () => void;
  onMinimize: () => void;
  onResume: () => void;
  onClose: () => void;
}

type TourStage = 'devices' | 'options' | 'deploy';

function getDeviceHighlight(profile: HardwareProfile): {
  role: string;
  bootNote: string;
  highlight: string;
} {
  switch (profile.id) {
    case 'rpi-zero-2w':
      return {
        role: 'seedling (512 MB micro SBC)',
        bootNote: 'Boots via RPi CONFIG.TXT (arm_64bit=1 for Zero 2 W; arm_64bit=0 armhf for original ARMv6 Pi Zero/W).',
        highlight: '12 MB seedling profile with zram, USB OTG gadget SSH, Wi-Fi powersave, and cloud-offloaded Eva voice/AI.',
      };
    case 'rpi-5-8gb':
      return {
        role: 'standard (ARM64 SBC)',
        bootNote: 'Boots via RPi CONFIG.TXT + CMDLINE.TXT or U-Boot.',
        highlight: 'GPIO/I2C/SPI tuned kernel with low idle RAM and Wayland desktop.',
      };
    case 'mobile-phone-arm64':
      return {
        role: 'android-phone-tablet',
        bootNote: 'Uses MOBILE.SH (Termux / Winlator / Waydroid) on locked phones.',
        highlight: 'Touch UI plus Google apps via Waydroid GAPPS, microG, or Eva PWAs.',
      };
    case 'tablet-arm64':
      return {
        role: 'android-phone-tablet',
        bootNote: 'Uses MOBILE.SH or ARM64 UEFI on unlocked tablets.',
        highlight: 'Dockable split-screen desktop, stylus support, and Google mobile apps.',
      };
    case 'switch-handheld-arm64':
      return {
        role: 'switch-hybrid-handheld',
        bootNote: 'Boots via Switchroot / Hekate microSD on unlocked consoles.',
        highlight: 'Joy-Con, docked HDMI scaling, NVDEC video, and low-watt handheld profile.',
      };
    case 'pc-handheld-x64':
      return {
        role: 'x86-gaming-handheld',
        bootNote: 'Boots directly via x86_64 UEFI on Steam Deck, ROG Ally, or Legion Go.',
        highlight: 'Controller UI, TDP tuning, Proton/DXVK gaming, and NVMe streaming.',
      };
    case 'smart-tv-box-arm64':
      return {
        role: 'smart-tv-box',
        bootNote: 'Boots via U-Boot (Amlogic/Rockchip/Shield) or Android TV APK.',
        highlight: '10-foot HDMI-CEC living-room interface with 4K hardware decoding.',
      };
    case 'esp32-btc-miner':
      return {
        role: 'esp32-miner-host',
        bootNote: '520 KB SRAM cannot boot Linux ISO — flashes ~1.2 MB companion firmware via esptool.',
        highlight: 'Managed from Eva Miner over Wi-Fi/USB-serial (NerdMiner / CYD / Bitaxe-class).',
      };
    case 'edge-workstation':
      return {
        role: 'standard (Edge Mini PC)',
        bootNote: 'Boots via x86_64 UEFI or Legacy BIOS USB (Rufus ISO/DD mode).',
        highlight: 'Fanless 45W TDP balance with Radeon/NPU acceleration and dual 2.5GbE.',
      };
    case 'desktop-tower-x64':
      return {
        role: 'standard (Desktop PC)',
        bootNote: 'Boots directly from USB via x86_64 UEFI / BIOS.',
        highlight: 'Multi-monitor discrete GPU desktop, PipeWire audio, local AI & Windows apps.',
      };
    case 'workstation-tower-x64':
      return {
        role: 'standard (Workstation)',
        bootNote: 'Boots via x86_64 UEFI with ECC & NUMA memory alignment.',
        highlight: '32-core build/render performance, 10GbE, and KVM/VFIO Windows passthrough.',
      };
    case 'gpu-rack-server':
      return {
        role: 'standard (AI Server)',
        bootNote: 'Supports PXE/cloud-init unattended install (USERDATA.YML + AUTOINST.CFG).',
        highlight: 'Dual-EPYC, HBM3 GPU compute fabric, 100GbE RDMA & 1G pinned hugepages.',
      };
    default:
      return {
        role: profile.ramGB <= 1.5 ? 'seedling' : 'standard',
        bootNote: 'Auto-detected by EVAGROW.SH and INSTALL.SH on first boot.',
        highlight: 'Scales CPU threads, zswap, hugepages, and I/O queues dynamically from silicon.',
      };
  }
}

const APP_TOUR_ITEMS: Array<{
  id: NavSection;
  label: string;
  tagline: string;
  detail: string;
  icon: typeof Cpu;
}> = [
  {
    id: 'overview',
    label: 'System',
    tagline: 'Seed status, autonomous lifecycle & editions',
    detail: 'Monitor active A/B boot slot, connectivity, self-deploy/update/grow status, and simulate RAM/CPU upgrades.',
    icon: SlidersHorizontal,
  },
  {
    id: 'hardware',
    label: 'Device Manager',
    tagline: 'Generic seed drivers & native silicon upgrades',
    detail: 'View always-included Ethernet/Wi-Fi/BT/Data drivers, swap generic modules for native drivers, prune unused code, or add custom hardware.',
    icon: Cpu,
  },
  {
    id: 'evolution',
    label: 'Eva',
    tagline: 'Built-in AI optimizer & kernel planner',
    detail: 'Choose Balanced, Max Performance, Min Footprint, or Power Saver and let Eva propose drivers, flags, and tuning.',
    icon: Sparkles,
  },
  {
    id: 'browser',
    label: 'Eva Secure Browser',
    tagline: 'HTTPS-only sandboxed web & header inspector',
    detail: 'Inspect remote sites safely with referrer shielding, isolated frames, and live security header analysis.',
    icon: Globe,
  },
  {
    id: 'compat',
    label: 'App Support',
    tagline: 'Linux, Windows, Android, Google apps, Web & Containers',
    detail: 'Manage Flatpak/AppImage/deb/rpm, Proton/Wine/DXVK/Box64/Winlator, Waydroid GAPPS/microG Google apps, PWAs, OCI, and experimental macOS.',
    icon: Layers,
  },
  {
    id: 'optimizer',
    label: 'Eva Update',
    tagline: 'Atomic A/B OS & device firmware updates',
    detail: 'Apply signed OS deltas, CPU microcode, GPU, chipset, NVMe, and UEFI/LVFS firmware updates with safe rollback.',
    icon: RefreshCw,
  },
  {
    id: 'miner',
    label: 'Eva Miner',
    tagline: 'ESP32 & Bitaxe Bitcoin mining fleet',
    detail: 'Configure Stratum v1 pools, payout address, Eco/Balanced/Max tuning, thermal auto-pause, Web Serial detection & exportable bridge bundle.',
    icon: Pickaxe,
  },
  {
    id: 'console',
    label: 'Terminal',
    tagline: 'Interactive Eva OS shell',
    detail: 'Run commands like "help", "eva probe", "eva miners", "eva mine start", or type natural-language requests for Eva.',
    icon: Terminal,
  },
];

export function FirstBootTourModal({
  open,
  minimized,
  profiles,
  activeProfileId,
  connectivity,
  darkMode,
  onSelectProfile,
  onOpenWindow,
  onOpenExport,
  onPreviewHud,
  onSetConnectivity,
  onToggleDark,
  onMinimize,
  onResume,
  onClose,
}: FirstBootTourModalProps) {
  const { t } = useI18n();
  const [stage, setStage] = useState<TourStage>('devices');
  const [deviceIdx, setDeviceIdx] = useState(0);

  useEffect(() => {
    if (open && !minimized) {
      const idx = profiles.findIndex((p) => p.id === activeProfileId);
      if (idx >= 0) setDeviceIdx(idx);
    }
  }, [open, minimized, activeProfileId, profiles]);

  useEffect(() => {
    if (!open || minimized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, minimized, onClose]);

  if (!open) return null;

  const safeIdx = Math.min(Math.max(deviceIdx, 0), Math.max(profiles.length - 1, 0));
  const currentDevice = profiles[safeIdx] ?? profiles[0];
  const deviceMeta = currentDevice ? getDeviceHighlight(currentDevice) : null;

  // Compact docked resume bar while exploring a live app window
  if (minimized) {
    return (
      <div className="fixed left-3 bottom-[60px] z-[955] mica-window rounded-lg border border-slate-300/80 dark:border-slate-700/80 shadow-xl px-3.5 py-2.5 flex items-center gap-3 max-w-[min(360px,calc(100vw-24px))]">
        <Compass className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {t.tour.pausedTitle}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {stage === 'devices'
              ? `${safeIdx + 1}/${profiles.length}: ${currentDevice?.name ?? ''}`
              : stage === 'options'
                ? t.tour.tabOptions
                : t.tour.tabDeploy}
          </div>
        </div>
        <button
          type="button"
          onClick={onResume}
          className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] text-white whitespace-nowrap shrink-0"
        >
          {t.common.resume}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const stages: Array<{ id: TourStage; label: string }> = [
    { id: 'devices', label: `${t.tour.tabDevices} (${profiles.length})` },
    { id: 'options', label: `${t.tour.tabOptions} (8)` },
    { id: 'deploy', label: t.tour.tabDeploy },
  ];

  const handleStageNext = () => {
    if (stage === 'devices') setStage('options');
    else if (stage === 'options') setStage('deploy');
    else onClose();
  };

  const handleStageBack = () => {
    if (stage === 'deploy') setStage('options');
    else if (stage === 'options') setStage('devices');
  };

  return (
    <div
      className="fixed inset-0 z-[960] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eva-tour-title"
    >
      <div className="w-full max-w-4xl rounded-xl bg-white dark:bg-[#121923] border border-slate-300/80 dark:border-slate-700/80 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header + Stage Switcher */}
        <div className="px-5 sm:px-6 pt-4 pb-3 border-b border-slate-200/80 dark:border-slate-800 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0067C0] dark:text-[#60A5FA]">
                <Compass className="w-3.5 h-3.5" />
                <span>{t.tour.badge}</span>
              </div>
              <h2
                id="eva-tour-title"
                className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-0.5"
              >
                {stage === 'devices'
                  ? t.tour.titleDevices
                  : stage === 'options'
                    ? t.tour.titleOptions
                    : t.tour.titleDeploy}
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <LanguageSelector compact />
              <button
                type="button"
                onClick={onClose}
                aria-label={t.tour.skipTour}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {stages.map((st) => {
              const active = stage === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStage(st.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0067C0] dark:bg-[#2563EB] text-white'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {stage === 'devices' && currentDevice && deviceMeta && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                <div className="md:col-span-5 flex flex-col">
                  <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80">
                    {currentDevice.imageUrl ? (
                      <img
                        src={currentDevice.imageUrl}
                        alt={`${currentDevice.name} preview`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                        <Cpu className="w-8 h-8" />
                        <span className="text-xs font-mono">{currentDevice.arch}</span>
                      </div>
                    )}
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => setDeviceIdx((i) => (i - 1 + profiles.length) % profiles.length)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      {t.tour.prevDevice}
                    </button>
                    <span className="font-mono tabular-nums">
                      {safeIdx + 1} / {profiles.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeviceIdx((i) => (i + 1) % profiles.length)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      {t.tour.nextDevice}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="md:col-span-7 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{currentDevice.tierLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{currentDevice.arch}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{deviceMeta.role}</span>
                    </div>

                    <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                      {currentDevice.name}
                    </h3>

                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {deviceMeta.highlight}
                    </p>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">CPU &amp; Memory</div>
                        <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                          {currentDevice.cpuCores} cores · {currentDevice.ramGB} GB
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Accelerator</div>
                        <div className="text-slate-900 dark:text-slate-100 mt-0.5 truncate" title={currentDevice.accelerator}>
                          {currentDevice.accelerator}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 col-span-2">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Boot path</div>
                        <div className="text-slate-800 dark:text-slate-200 mt-0.5">{deviceMeta.bootNote}</div>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Seed connectivity ready: {GENERIC_CONNECTIVITY_DRIVERS.map((d) => d.label).join(' · ')}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {currentDevice.id === activeProfileId ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                        <Check className="w-3.5 h-3.5" />
                        {t.tour.activeOnSystem}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectProfile(currentDevice.id)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white transition-colors"
                      >
                        {t.tour.switchToDevice}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProfile(currentDevice.id);
                        onOpenWindow('hardware');
                        onMinimize();
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      {t.tour.inspectDrivers}
                    </button>
                  </div>
                </div>
              </div>

              {/* All Devices Selector Grid */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t.tour.jumpToDevice}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                  {profiles.map((p, idx) => {
                    const selected = idx === safeIdx;
                    const isActive = p.id === activeProfileId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setDeviceIdx(idx)}
                        className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                          selected
                            ? 'bg-[#0067C0]/10 dark:bg-[#3B82F6]/20 border-[#0067C0]/50 dark:border-[#60A5FA]/50 text-slate-900 dark:text-slate-100'
                            : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-xs font-medium truncate">
                          <span className="truncate">{p.name}</span>
                          {isActive && <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {p.arch} · {p.ramGB} GB
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {stage === 'options' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {APP_TOUR_ITEMS.map((item) => {
                const Icon = item.icon;
                const appLabelMap: Record<NavSection, string> = {
                  overview: t.apps.overview,
                  hardware: t.apps.hardware,
                  evolution: t.apps.evolution,
                  browser: t.apps.browserFull,
                  compat: t.apps.compatFull,
                  optimizer: t.apps.optimizer,
                  miner: t.apps.miner,
                  console: t.apps.console,
                };
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/80 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {appLabelMap[item.id] ?? item.label}
                        </h3>
                      </div>
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {item.tagline}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenWindow(item.id);
                          onMinimize();
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline"
                      >
                        {t.tour.openLiveApp}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {stage === 'deploy' && (
            <div className="space-y-5">
              {/* Deployment modes */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {t.tour.deployHeading}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {DEPLOYMENT_MODES.map((m) => (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/80 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {m.shortLabel}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-[#0067C0] dark:text-[#60A5FA]">
                            {m.seedMB} MB
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                          {m.tagline}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onOpenExport(m.id);
                            onMinimize();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {t.apps.deploy}
                        </button>
                        {m.id === 'hud' && (
                          <button
                            type="button"
                            onClick={() => {
                              onMinimize();
                              onPreviewHud();
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:underline"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            HUD
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live system quick controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/80 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {t.tour.connectivityHeading}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'online', label: t.common.online, icon: Wifi },
                        { id: 'metered', label: t.common.metered, icon: Radio },
                        { id: 'offline', label: t.common.offline, icon: WifiOff },
                      ] as const
                    ).map((c) => {
                      const Icon = c.icon;
                      const active = connectivity === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onSetConnectivity(c.id)}
                          className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border text-xs font-medium capitalize transition-colors ${
                            active
                              ? 'bg-[#0067C0] dark:bg-[#2563EB] text-white border-[#0067C0] dark:border-[#2563EB]'
                              : 'bg-white dark:bg-slate-900/60 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/80 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {t.tour.appearanceHeading}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {darkMode ? t.common.darkMode : t.common.lightMode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleDark}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                    {darkMode ? t.common.light : t.common.dark}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-50/90 dark:bg-[#0D131C]/80 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            >
              {t.tour.skipTour}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {stage !== 'devices' && (
              <button
                type="button"
                onClick={handleStageBack}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t.common.back}
              </button>
            )}
            <button
              type="button"
              onClick={handleStageNext}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white"
            >
              {stage === 'deploy' ? t.tour.finishTour : t.common.next}
              {stage === 'deploy' ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
