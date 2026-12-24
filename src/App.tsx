import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  Download,
  Globe,
  Layers,
  Pickaxe,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  CheckCircle2,
  AlertTriangle,
  Info,
  Image as ImageIcon,
  Keyboard,
  Mic,
  Sun,
  Moon,
  Search,
  Columns2,
  Minimize2,
  Wrench,
} from 'lucide-react';
import {
  SHELL_STYLE_OPTIONS,
  SHELL_STYLE_STORAGE_KEY,
  type BootSlotState,
  type CompatRuntime,
  type ConnectivityMode,
  type ConsoleEntry,
  type DeploymentMode,
  type DeviceFirmwarePackage,
  type DriverStatus,
  type EvolutionPlan,
  type HardwareProfile,
  type HostInspection,
  type InputMode,
  type MinerBoardClass,
  type MinerBoardState,
  type MinerConfig,
  type MinerTuningPreset,
  type NavSection,
  type OptimizationObjective,
  type QueuedSyncItem,
  type ShellAction,
  type ShellStyle,
  type ToastMessage,
  type TuningPatch,
  type UpdateHistoryEntry,
  type WindowInstance,
} from './types.ts';
import {
  buildLiveHostProfile,
  computeProfileMetrics,
  computeScalingPlan,
  PRESET_PROFILES,
  scalingPlanToTuning,
} from './data/presets.ts';
import {
  INITIAL_COMPAT_RUNTIMES,
  isRuntimeRecommended,
} from './data/compat.ts';
import { buildDeviceUpdatesForProfile } from './data/deviceUpdates.ts';
import {
  createBoardFromTemplate,
  INITIAL_MINER_BOARDS,
  INITIAL_MINER_CONFIG,
  MINER_BOARD_TEMPLATES,
  TUNING_MULTIPLIERS,
} from './data/miner.ts';
import { WindowFrame } from './components/WindowFrame.tsx';
import { TaskbarAndOverlays } from './components/TaskbarAndMenu.tsx';
import { MacMenuBar } from './components/MacMenuBar.tsx';
import { GamingLauncher } from './components/GamingLauncher.tsx';
import { HudOverlay } from './components/HudOverlay.tsx';
import { FirstBootModal } from './components/FirstBootModal.tsx';
import { FirstBootTourModal } from './components/FirstBootTourModal.tsx';
import { VoiceCommandBar } from './components/VoiceCommandBar.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { VirtualKeypad, type KeypadMode } from './components/VirtualKeypad.tsx';
import {
  BUILTIN_WALLPAPERS,
  loadWallpaperConfig,
  saveWallpaperConfig,
  type WallpaperConfig,
} from './data/wallpapers.ts';
import { formatLearnedContext, useEvaLearning } from './hooks/useEvaLearning.ts';
import {
  DEFAULT_ACTIVE_VOICE_PACK,
  DEFAULT_INSTALLED_VOICE_PACKS,
  FREE_FEMALE_VOICE_PACKS,
  VOICE_PACK_STORAGE_KEY,
  getVoicePackById,
} from './data/voicePacks.ts';
import { useI18n } from './i18n/index.tsx';
import { OverviewView } from './views/OverviewView.tsx';

const ExportModal = lazy(() => import('./components/ExportModal.tsx').then((m) => ({ default: m.ExportModal })));
const WallpaperPickerModal = lazy(() =>
  import('./components/WallpaperPickerModal.tsx').then((m) => ({ default: m.WallpaperPickerModal }))
);
const HardwareView = lazy(() => import('./views/HardwareView.tsx').then((m) => ({ default: m.HardwareView })));
const EvolutionView = lazy(() => import('./views/EvolutionView.tsx').then((m) => ({ default: m.EvolutionView })));
const CompatView = lazy(() => import('./views/CompatView.tsx').then((m) => ({ default: m.CompatView })));
const BrowserView = lazy(() => import('./views/BrowserView.tsx').then((m) => ({ default: m.BrowserView })));
const OptimizerView = lazy(() => import('./views/OptimizerView.tsx').then((m) => ({ default: m.OptimizerView })));
const MinerView = lazy(() => import('./views/MinerView.tsx').then((m) => ({ default: m.MinerView })));
const ConsoleView = lazy(() => import('./views/ConsoleView.tsx').then((m) => ({ default: m.ConsoleView })));

const STORAGE_KEY = 'strata-os-desktop-v1';
const MINER_STORAGE_KEY = 'eva-miner-v1';
const FIRSTBOOT_STORAGE_KEY = 'eva-firstboot-done-v1';
const TOUR_STORAGE_KEY = 'eva-tour-done-v1';

const WINDOW_DEFAULTS: Record<
  NavSection,
  { title: string; subtitle: string; pos: { x: number; y: number }; size: { width: number; height: number } }
> = {
  overview: {
    title: 'System',
    subtitle: 'Eva OS',
    pos: { x: 112, y: 24 },
    size: { width: 1080, height: 670 },
  },
  hardware: {
    title: 'Device Manager',
    subtitle: 'Silicon & Drivers',
    pos: { x: 148, y: 42 },
    size: { width: 1040, height: 650 },
  },
  evolution: {
    title: 'Eva',
    subtitle: 'Adaptive Evolution AI',
    pos: { x: 184, y: 54 },
    size: { width: 980, height: 640 },
  },
  compat: {
    title: 'App Support',
    subtitle: 'Linux, Windows, Android & Web',
    pos: { x: 132, y: 34 },
    size: { width: 1080, height: 670 },
  },
  browser: {
    title: 'Eva Secure Browser',
    subtitle: 'Sandboxed & HTTPS-Only',
    pos: { x: 120, y: 28 },
    size: { width: 1080, height: 670 },
  },
  optimizer: {
    title: 'Eva Update',
    subtitle: 'OS, GPU, CPU & Firmware',
    pos: { x: 162, y: 46 },
    size: { width: 1040, height: 660 },
  },
  miner: {
    title: 'Eva Miner',
    subtitle: 'ESP32 & Bitaxe Bitcoin Fleet',
    pos: { x: 140, y: 36 },
    size: { width: 1060, height: 670 },
  },
  console: {
    title: 'Terminal',
    subtitle: 'Eva Shell',
    pos: { x: 220, y: 84 },
    size: { width: 860, height: 520 },
  },
};

const INITIAL_WINDOWS: WindowInstance[] = [
  { id: 'overview', title: 'System', isOpen: true, isMinimized: false, isMaximized: false, zIndex: 20 },
  { id: 'hardware', title: 'Device Manager', isOpen: false, isMinimized: false, isMaximized: false, zIndex: 10 },
  { id: 'evolution', title: 'Eva', isOpen: false, isMinimized: false, isMaximized: false, zIndex: 10 },
  { id: 'browser', title: 'Eva Secure Browser', isOpen: false, isMinimized: false, isMaximized: false, zIndex: 10 },
  { id: 'compat', title: 'App Support', isOpen: false, isMinimized: false, isMaximized: false, zIndex: 10 },
  { id: 'optimizer', title: 'Eva Update', isOpen: false, isMinimized: false, isMaximized: false, zIndex: 10 },
  { id: 'miner', title: 'Eva Miner', isOpen: false, isMinimized: false, isMaximized: false, zIndex: 10 },
  { id: 'console', title: 'Terminal', isOpen: false, isMinimized: false, isMaximized: false, zIndex: 10 },
];

const INITIAL_HISTORY: UpdateHistoryEntry[] = [
  {
    id: 'hist-seed',
    timestamp: 'Initial boot',
    slot: 'A',
    action: 'Minimal seed installed',
    summary: 'Generic 42 MB base image booted with EFI, USB, VirtIO, and basic network drivers.',
    deltaMB: 42,
    reversible: false,
  },
];

function formatTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getWindowIcon(id: NavSection) {
  switch (id) {
    case 'overview':
      return <SlidersHorizontal className="w-4 h-4" />;
    case 'hardware':
      return <Cpu className="w-4 h-4" />;
    case 'evolution':
      return <Sparkles className="w-4 h-4" />;
    case 'compat':
      return <Layers className="w-4 h-4" />;
    case 'browser':
      return <Globe className="w-4 h-4" />;
    case 'optimizer':
      return <RefreshCw className="w-4 h-4" />;
    case 'miner':
      return <Pickaxe className="w-4 h-4" />;
    case 'console':
      return <Terminal className="w-4 h-4" />;
  }
}

export default function App() {
  const { t } = useI18n();
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return typeof saved.darkMode === 'boolean' ? saved.darkMode : false;
    } catch {
      return false;
    }
  });

  const [profiles, setProfiles] = useState<HardwareProfile[]>(PRESET_PROFILES);
  const [activeProfileId, setActiveProfileId] = useState<string>('rpi-5-8gb');
  const [objective, setObjective] = useState<OptimizationObjective>('balanced');
  const [connectivity, setConnectivity] = useState<ConnectivityMode>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online'
  );
  const [autoExpand, setAutoExpand] = useState(true);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [autoDeviceUpdates, setAutoDeviceUpdates] = useState(true);
  const [deviceUpdatesByProfile, setDeviceUpdatesByProfile] = useState<Record<string, DeviceFirmwarePackage[]>>({});
  const [isScanningDevices, setIsScanningDevices] = useState(false);
  const [hostLoading, setHostLoading] = useState(false);

  const [windows, setWindows] = useState<WindowInstance[]>(INITIAL_WINDOWS);
  const zCounter = useRef(25);
  const [startOpen, setStartOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMode, setExportMode] = useState<DeploymentMode>('all-in-one');
  const [exportTab, setExportTab] = useState<'iso' | 'recovery'>('iso');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [windowSnaps, setWindowSnaps] = useState<Partial<Record<NavSection, 'normal' | 'left' | 'right'>>>({});
  const [hudOpen, setHudOpen] = useState(false);
  const [firstBootOpen, setFirstBootOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(FIRSTBOOT_STORAGE_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [tourMinimized, setTourMinimized] = useState<boolean>(false);
  const [voiceOpen, setVoiceOpen] = useState<boolean>(false);
  const [keypadOpen, setKeypadOpen] = useState<boolean>(false);
  const [keypadMode, setKeypadMode] = useState<KeypadMode | undefined>(undefined);
  const [wallpaperOpen, setWallpaperOpen] = useState<boolean>(false);
  const [wallpaperConfig, setWallpaperConfig] = useState<WallpaperConfig>(() => loadWallpaperConfig());
  const [desktopMenu, setDesktopMenu] = useState<{ x: number; y: number } | null>(null);
  const [inputMode, setInputMode] = useState<InputMode>(() => {
    try {
      const saved = localStorage.getItem('eva-input-mode-v1');
      if (saved === 'auto' || saved === 'mouse' || saved === 'touch') return saved;
    } catch {
      // ignore storage errors
    }
    return 'auto';
  });
  const [shellStyle, setShellStyle] = useState<ShellStyle>(() => {
    try {
      const saved = localStorage.getItem(SHELL_STYLE_STORAGE_KEY);
      if (saved === 'win11' || saved === 'win10' || saved === 'macos' || saved === 'gaming') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'win11';
  });
  const [detectedTouch, setDetectedTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      (navigator.maxTouchPoints ?? 0) > 0
    );
  });
  const {
    entries: learningEntries,
    recordLearning,
    togglePin: togglePinLearning,
    removeEntry: removeLearning,
    clearUnpinned: clearUnpinnedLearning,
    exportJson: exportLearning,
  } = useEvaLearning();
  const [installedVoicePacks, setInstalledVoicePacks] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(VOICE_PACK_STORAGE_KEY) || '{}');
      if (Array.isArray(saved.installed) && saved.installed.length > 0) {
        return saved.installed;
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_INSTALLED_VOICE_PACKS;
  });
  const [activeVoicePackId, setActiveVoicePackId] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(VOICE_PACK_STORAGE_KEY) || '{}');
      if (typeof saved.activeId === 'string' && saved.activeId) {
        return saved.activeId;
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_ACTIVE_VOICE_PACK;
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        VOICE_PACK_STORAGE_KEY,
        JSON.stringify({ installed: installedVoicePacks, activeId: activeVoicePackId })
      );
    } catch {
      // Ignore storage errors
    }
  }, [installedVoicePacks, activeVoicePackId]);

  const [planByProfile, setPlanByProfile] = useState<Record<string, EvolutionPlan>>({});
  const [kernelFlags, setKernelFlags] = useState<string[]>(['quiet', 'zswap.enabled=1', 'mitigations=auto']);
  const [syncQueue, setSyncQueue] = useState<QueuedSyncItem[]>([]);
  const [compatRuntimes, setCompatRuntimes] = useState<CompatRuntime[]>(INITIAL_COMPAT_RUNTIMES);
  const [isSyncing, setIsSyncing] = useState(false);
  const [history, setHistory] = useState<UpdateHistoryEntry[]>(INITIAL_HISTORY);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [notifications, setNotifications] = useState<ToastMessage[]>([]);

  const [minerConfig, setMinerConfig] = useState<MinerConfig>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(MINER_STORAGE_KEY) || '{}');
      return raw?.config ? { ...INITIAL_MINER_CONFIG, ...raw.config } : INITIAL_MINER_CONFIG;
    } catch {
      return INITIAL_MINER_CONFIG;
    }
  });
  const [minerBoards, setMinerBoards] = useState<MinerBoardState[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(MINER_STORAGE_KEY) || '{}');
      return Array.isArray(raw?.boards) ? raw.boards : INITIAL_MINER_BOARDS;
    } catch {
      return INITIAL_MINER_BOARDS;
    }
  });

  const [slots, setSlots] = useState<BootSlotState[]>([
    {
      id: 'A',
      active: true,
      buildLabel: 'eva-core-seed',
      kernelLine: '6.12-eva-generic',
      footprintMB: 45,
      idleRamMB: 98,
      verifiedAt: 'Boot',
      health: 'verified',
    },
    {
      id: 'B',
      active: false,
      buildLabel: 'eva-core-standby',
      kernelLine: '6.12-eva-generic',
      footprintMB: 42,
      idleRamMB: 96,
      verifiedAt: 'Ready',
      health: 'standby',
    },
  ]);

  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([
    {
      id: 'boot-1',
      kind: 'system',
      timestamp: formatTime(),
      text: 'Eva OS seed booted with generic Wi-Fi (cfg80211/mac80211), Bluetooth (btusb/BlueZ), and data drivers (qmi_wwan/cdc_mbim/rndis_host).',
    },
    {
      id: 'boot-2',
      kind: 'system',
      timestamp: formatTime(),
      text: 'First-boot request: Please allow Wi-Fi or data access so the Eva seed can grow and fetch matched drivers.',
    },
    {
      id: 'boot-3',
      kind: 'system',
      timestamp: formatTime(),
      text: 'Eva OS Shell ready. Type "help", "eva probe", or ask Eva to evolve, optimize, or update.',
    },
  ]);

  const pushToast = useCallback((title: string, body: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const entry: ToastMessage = { id, title, body, tone };
    setToasts((prev) => [...prev.slice(-1), entry]);
    setNotifications((prev) => [entry, ...prev].slice(0, 20));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ darkMode }));
    } catch {
      // Ignore storage quota errors
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(MINER_STORAGE_KEY, JSON.stringify({ config: minerConfig, boards: minerBoards }));
    } catch {
      // Ignore storage quota errors
    }
  }, [minerConfig, minerBoards]);

  const minerBoardsRef = useRef<MinerBoardState[]>(minerBoards);
  minerBoardsRef.current = minerBoards;

  useEffect(() => {
    const timer = window.setInterval(() => {
      const trippedNames: string[] = [];
      const nextBoards = minerBoardsRef.current.map((board) => {
        if (board.status !== 'mining') {
          const coolTemp = Math.max(28, board.tempC - 0.6);
          return { ...board, hashrateHps: 0, powerWatts: 0.2, tempC: coolTemp };
        }
        const tpl = MINER_BOARD_TEMPLATES[board.boardClass];
        const tune = TUNING_MULTIPLIERS[minerConfig.tuning];
        const jitter = 0.94 + Math.random() * 0.12;
        const nextHash = Math.round(board.baseHashrateHps * tune.hashFactor * jitter);
        const nextPower = Math.max(0.5, Number((tpl.powerWatts * tune.powerFactor * (0.96 + Math.random() * 0.08)).toFixed(1)));
        const targetTemp = tpl.baseTempC + tune.tempOffset;
        const nextTemp = Math.max(30, board.tempC + (targetTemp - board.tempC) * 0.25 + (Math.random() - 0.5) * 0.8);
        if (nextTemp >= minerConfig.thermalCutoffC) {
          trippedNames.push(board.name);
          return {
            ...board,
            status: 'paused' as const,
            hashrateHps: 0,
            powerWatts: 0.2,
            tempC: nextTemp,
            uptimeSeconds: board.uptimeSeconds + 2,
          };
        }
        const shareChance = tpl.isAsicCompanion ? 0.32 : 0.08;
        const gotShare = Math.random() < shareChance;
        const diffRoll = gotShare
          ? tpl.isAsicCompanion
            ? Math.random() * 24000
            : Math.random() * 9.5
          : 0;
        return {
          ...board,
          hashrateHps: nextHash,
          powerWatts: nextPower,
          tempC: nextTemp,
          sharesAccepted: board.sharesAccepted + (gotShare ? 1 : 0),
          bestDifficulty: Math.max(board.bestDifficulty, diffRoll),
          uptimeSeconds: board.uptimeSeconds + 2,
        };
      });
      setMinerBoards(nextBoards);
      if (trippedNames.length > 0) {
        pushToast(
          'Thermal cutoff triggered',
          `Auto-paused ${trippedNames.join(', ')} at ${minerConfig.thermalCutoffC}°C limit.`,
          'warning'
        );
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [minerConfig.tuning, minerConfig.thermalCutoffC, pushToast]);

  // Listen to real browser online/offline changes
  useEffect(() => {
    const onOnline = () => {
      setConnectivity('online');
      pushToast('Internet restored', 'Data access is back. Pending expansions can now synchronize.', 'success');
    };
    const onOffline = () => {
      setConnectivity('offline');
      pushToast('Offline mode active', 'Running cached core modules until internet returns.', 'warning');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [pushToast]);

  useEffect(() => {
    try {
      localStorage.setItem('eva-input-mode-v1', inputMode);
    } catch {
      // ignore storage errors
    }
    const effective: 'mouse' | 'touch' =
      inputMode === 'auto' ? (detectedTouch ? 'touch' : 'mouse') : inputMode;
    document.documentElement.dataset.evaInput = effective;
  }, [inputMode, detectedTouch]);

  useEffect(() => {
    try {
      localStorage.setItem(SHELL_STYLE_STORAGE_KEY, shellStyle);
    } catch {
      // ignore storage errors
    }
    document.documentElement.dataset.evaShell = shellStyle;
  }, [shellStyle]);

  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    const update = () => {
      setDetectedTouch(Boolean(mq?.matches || (navigator.maxTouchPoints ?? 0) > 0));
    };
    const onFirstTouch = () => setDetectedTouch(true);
    mq?.addEventListener?.('change', update);
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    return () => {
      mq?.removeEventListener?.('change', update);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, []);

  // Real probe of host container runtime
  const probeHost = useCallback(async (announce = false) => {
    setHostLoading(true);
    try {
      const resp = await fetch('/api/host/inspect');
      if (!resp.ok) return;
      const host = (await resp.json()) as HostInspection;
      const liveProfile = buildLiveHostProfile(host);
      setProfiles((prev) => {
        const exists = prev.some((p) => p.id === 'live-host');
        if (exists) return prev.map((p) => (p.id === 'live-host' ? liveProfile : p));
        return [...prev, liveProfile];
      });
      if (announce) {
        pushToast('Host re-probed', `Detected ${host.cpuCores} cores (${host.arch}) and ${host.ramTotalGB} GB RAM.`, 'success');
      }
    } catch {
      if (announce) {
        pushToast('Host probe unavailable', 'Could not reach the local inspection endpoint.', 'warning');
      }
    } finally {
      setHostLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    probeHost(false);
  }, [probeHost]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? profiles[0],
    [profiles, activeProfileId]
  );

  const activeDeviceUpdates = useMemo(
    () => deviceUpdatesByProfile[activeProfile.id] ?? buildDeviceUpdatesForProfile(activeProfile),
    [deviceUpdatesByProfile, activeProfile]
  );

  const activeSlot = slots.find((s) => s.active)?.id ?? 'A';

  const learnedContext = useMemo(
    () => formatLearnedContext(learningEntries, activeProfile.id),
    [learningEntries, activeProfile.id]
  );

  const activeWindowId = useMemo(() => {
    const visible = windows.filter((w) => w.isOpen && !w.isMinimized);
    if (visible.length === 0) return null;
    return visible.reduce((a, b) => (a.zIndex > b.zIndex ? a : b)).id;
  }, [windows]);

  // Keep active slot metrics in sync with the active profile
  useEffect(() => {
    const m = computeProfileMetrics(activeProfile, objective);
    setSlots((prev) =>
      prev.map((s) =>
        s.active ? { ...s, footprintMB: m.footprintMB, idleRamMB: m.idleRamMB } : s
      )
    );
  }, [activeProfile, objective]);

  const addHistory = useCallback((action: string, summary: string, deltaMB: number, slot: 'A' | 'B' = activeSlot) => {
    setHistory((prev) => [
      {
        id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: formatTime(),
        slot,
        action,
        summary,
        deltaMB,
        reversible: true,
      },
      ...prev.slice(0, 24),
    ]);
  }, [activeSlot]);

  // Window management helpers
  const focusWindow = useCallback((id: NavSection) => {
    zCounter.current += 1;
    const z = zCounter.current;
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isOpen: true, isMinimized: false, zIndex: z } : w))
    );
  }, []);

  const handleTaskbarOpen = useCallback(
    (id: NavSection) => {
      setStartOpen(false);
      setQuickOpen(false);
      const target = windows.find((w) => w.id === id);
      if (!target) return;
      if (target.isOpen && !target.isMinimized && activeWindowId === id) {
        setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, isMinimized: true } : w)));
        return;
      }
      focusWindow(id);
    },
    [windows, activeWindowId, focusWindow]
  );

  const minimizeWindow = useCallback((id: NavSection) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, isMinimized: true } : w)));
  }, []);

  const toggleMaximizeWindow = useCallback((id: NavSection) => {
    zCounter.current += 1;
    const z = zCounter.current;
    setWindowSnaps((prev) => ({ ...prev, [id]: 'normal' }));
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isMaximized: !w.isMaximized, zIndex: z } : w))
    );
  }, []);

  const closeWindow = useCallback((id: NavSection) => {
    setWindowSnaps((prev) => ({ ...prev, [id]: 'normal' }));
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, isOpen: false, isMaximized: false } : w)));
  }, []);

  const handleShowDesktop = useCallback(() => {
    setWindows((prev) => {
      const anyVisible = prev.some((w) => w.isOpen && !w.isMinimized);
      return prev.map((w) => (w.isOpen ? { ...w, isMinimized: anyVisible } : w));
    });
  }, []);

  const handleTileWindows = useCallback(() => {
    setWindows((prev) => {
      const openVisible = prev
        .filter((w) => w.isOpen && !w.isMinimized)
        .sort((a, b) => b.zIndex - a.zIndex);
      if (openVisible.length < 2) {
        const second = prev.find((w) => w.id !== openVisible[0]?.id);
        const leftId = openVisible[0]?.id ?? 'overview';
        const rightId = second?.id ?? 'hardware';
        setWindowSnaps({ [leftId]: 'left', [rightId]: 'right' });
        zCounter.current += 2;
        const z = zCounter.current;
        return prev.map((w) =>
          w.id === leftId
            ? { ...w, isOpen: true, isMinimized: false, isMaximized: false, zIndex: z - 1 }
            : w.id === rightId
              ? { ...w, isOpen: true, isMinimized: false, isMaximized: false, zIndex: z }
              : w
        );
      }
      const leftId = openVisible[1].id;
      const rightId = openVisible[0].id;
      setWindowSnaps((s) => ({ ...s, [leftId]: 'left', [rightId]: 'right' }));
      return prev.map((w) =>
        w.id === leftId || w.id === rightId ? { ...w, isMaximized: false } : w
      );
    });
  }, []);

  const handleOpenDeploy = useCallback((tab: 'iso' | 'recovery' = 'iso', mode?: DeploymentMode) => {
    if (mode) setExportMode(mode);
    setExportTab(tab);
    setExportOpen(true);
  }, []);

  const handleSetShellStyle = useCallback(
    (next: ShellStyle) => {
      setShellStyle(next);
      setStartOpen(false);
      setQuickOpen(false);
      setDesktopMenu(null);
      if (next === 'gaming') {
        setWindows((prev) => prev.map((w) => (w.isOpen ? { ...w, isMinimized: true } : w)));
      }
      const meta = SHELL_STYLE_OPTIONS.find((o) => o.id === next);
      if (meta) {
        pushToast('UI style changed', `Switched to ${meta.label} — ${meta.description}.`, 'info');
      }
    },
    [pushToast]
  );

  // Global OS keyboard shortcuts (Ctrl/Cmd+K launcher, Alt+Shift window snap/minimize, Esc menu)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setStartOpen(false);
        setQuickOpen(false);
        setDesktopMenu(null);
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape' && desktopMenu) {
        setDesktopMenu(null);
        return;
      }
      if (e.altKey && e.shiftKey && activeWindowId) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setWindows((prev) => prev.map((w) => (w.id === activeWindowId ? { ...w, isMaximized: false } : w)));
          setWindowSnaps((prev) => ({ ...prev, [activeWindowId]: 'left' }));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setWindows((prev) => prev.map((w) => (w.id === activeWindowId ? { ...w, isMaximized: false } : w)));
          setWindowSnaps((prev) => ({ ...prev, [activeWindowId]: 'right' }));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          toggleMaximizeWindow(activeWindowId);
        } else if (e.key.toLowerCase() === 'm') {
          e.preventDefault();
          minimizeWindow(activeWindowId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeWindowId, desktopMenu, minimizeWindow, toggleMaximizeWindow]);

  // Driver mutations respecting connectivity & metered policy
  const applyDriverStatusImmediate = useCallback(
    (profileId: string, driverId: string, status: DriverStatus) => {
      setProfiles((prev) =>
        prev.map((p) => {
          if (p.id !== profileId) return p;
          return {
            ...p,
            drivers: p.drivers.map((d) => (d.id === driverId ? { ...d, status } : d)),
          };
        })
      );
    },
    []
  );

  const handleSetDriverStatus = useCallback(
    (driverId: string, status: DriverStatus) => {
      const drv = activeProfile.drivers.find((d) => d.id === driverId);
      if (!drv) return;

      if (status === 'specialized') {
        const size = Math.max(1, drv.footprintDeltaMB);
        if (connectivity === 'offline' || (connectivity === 'metered' && size > 50)) {
          setSyncQueue((prev) => {
            if (prev.some((i) => i.payload?.driverId === driverId)) return prev;
            return [
              ...prev,
              {
                id: `q-${Date.now()}-${driverId}`,
                title: `Upgrade ${drv.subsystem} (${drv.nativeDriver})`,
                category: 'driver',
                sizeMB: size,
                queuedAt: formatTime(),
                payload: { type: 'upgrade_driver', driverId },
              },
            ];
          });
          pushToast(
            connectivity === 'offline' ? 'Queued for internet' : 'Deferred on metered data',
            `${drv.nativeDriver} (${size} MB) added to sync queue.`,
            'warning'
          );
          return;
        }
        applyDriverStatusImmediate(activeProfile.id, driverId, status);
        addHistory(`Installed ${drv.nativeDriver}`, `Replaced generic ${drv.genericDriver} on ${activeProfile.name}.`, size);
        pushToast('Driver upgraded', `${drv.subsystem} switched to native module.`, 'success');
        return;
      }

      applyDriverStatusImmediate(activeProfile.id, driverId, status);
      const delta = status === 'pruned' ? Math.min(0, drv.footprintDeltaMB) : -Math.max(0, drv.footprintDeltaMB);
      addHistory(
        status === 'pruned' ? `Pruned ${drv.subsystem}` : `Reverted ${drv.subsystem}`,
        status === 'pruned' ? `Removed unused subsystem from ${activeProfile.name}.` : `Restored generic seed driver.`,
        delta
      );
    },
    [activeProfile, connectivity, applyDriverStatusImmediate, addHistory, pushToast]
  );

  const handleUpgradeAll = useCallback(() => {
    const pending = activeProfile.drivers.filter((d) => d.status === 'generic' && d.nativeDriver !== 'none');
    if (pending.length === 0) {
      pushToast('Drivers up to date', 'All active subsystems are already specialized.', 'info');
      return;
    }

    const totalSize = pending.reduce((sum, d) => sum + Math.max(1, d.footprintDeltaMB), 0);
    if (connectivity === 'offline') {
      setSyncQueue((prev) => [
        ...prev.filter((i) => i.payload?.type !== 'upgrade_all_drivers'),
        {
          id: `q-all-${Date.now()}`,
          title: `Expand ${pending.length} native drivers for ${activeProfile.name}`,
          category: 'driver',
          sizeMB: totalSize,
          queuedAt: formatTime(),
          payload: { type: 'upgrade_all_drivers' },
        },
      ]);
      pushToast('Expansion queued', `${pending.length} native drivers (${totalSize} MB) waiting for data access.`, 'warning');
      return;
    }

    setProfiles((prev) =>
      prev.map((p) => {
        if (p.id !== activeProfile.id) return p;
        return {
          ...p,
          drivers: p.drivers.map((d) =>
            d.status === 'generic' && d.nativeDriver !== 'none'
              ? { ...d, status: 'specialized' }
              : d
          ),
        };
      })
    );
    addHistory(`Expanded ${pending.length} drivers`, `Replaced generic stubs with native modules for ${activeProfile.name}.`, totalSize);
    pushToast('Hardware expanded', `Installed ${pending.length} native drivers (+${totalSize} MB).`, 'success');
  }, [activeProfile, connectivity, addHistory, pushToast]);

  const handleResetDrivers = useCallback(() => {
    const preset = PRESET_PROFILES.find((p) => p.id === activeProfile.id);
    if (preset) {
      setProfiles((prev) => prev.map((p) => (p.id === preset.id ? preset : p)));
    } else {
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === activeProfile.id
            ? { ...p, drivers: p.drivers.map((d) => ({ ...d, status: 'generic' })) }
            : p
        )
      );
    }
    addHistory('Reset to generic seed', `Restored minimal generic drivers on ${activeProfile.name}.`, 0);
    pushToast('Seed restored', 'Target reverted to minimal generic driver set.', 'info');
  }, [activeProfile, addHistory, pushToast]);

  const handleApplyEvolutionPlan = useCallback(
    (plan: EvolutionPlan) => {
      setProfiles((prev) =>
        prev.map((p) => {
          if (p.id !== activeProfile.id) return p;
          return {
            ...p,
            drivers: p.drivers.map((d) => {
              const act = plan.driverActions.find((a) => a.driverId === d.id);
              if (!act) return d;
              if (act.action === 'upgrade' && d.nativeDriver !== 'none') return { ...d, status: 'specialized' };
              if (act.action === 'prune' && !d.critical) return { ...d, status: 'pruned' };
              return { ...d, status: 'generic' };
            }),
          };
        })
      );
      if (plan.recommendedKernelFlags.length > 0) {
        setKernelFlags(plan.recommendedKernelFlags);
      }
      addHistory(plan.planTitle, `Applied AI evolution plan (+${plan.estimatedEfficiencyGainPct}% efficiency).`, 14);
      recordLearning({
        source: 'plan',
        category: 'hardware',
        rule: `Applied evolution "${plan.planTitle}" (${plan.projectedIdleRamMB} MB idle RAM, +${plan.estimatedEfficiencyGainPct}% eff.)`,
        confidence: 82,
        deviceId: activeProfile.id,
        deviceName: activeProfile.name,
      });
      pushToast('Evolution applied', `${plan.planTitle} is now active on Slot ${activeSlot}.`, 'success');
    },
    [activeProfile.id, activeProfile.name, activeSlot, addHistory, pushToast, recordLearning]
  );

  const handleApplyTuningPatch = useCallback(
    (patch: TuningPatch) => {
      setProfiles((prev) =>
        prev.map((p) => {
          if (p.id !== activeProfile.id) return p;
          return {
            ...p,
            defaultTuning: patch.parameters.map((param) => ({
              key: param.key,
              category: param.category,
              previousValue: param.previousValue,
              value: param.newValue,
              rationale: param.rationale,
            })),
          };
        })
      );
      addHistory(`Applied ${patch.profileName}`, `Updated ${patch.parameters.length} kernel tuning parameters.`, 0);
      recordLearning({
        source: 'tuning',
        category: 'power',
        rule: `Preferred tuning "${patch.profileName}" (${patch.parameters.map((p) => `${p.key}=${p.newValue}`).slice(0, 2).join(', ')})`,
        confidence: 78,
        deviceId: activeProfile.id,
        deviceName: activeProfile.name,
      });
      pushToast('Tuning applied', `${patch.profileName} active.`, 'success');
    },
    [activeProfile.id, activeProfile.name, addHistory, pushToast, recordLearning]
  );

  const handleApplyScaling = useCallback(
    (cores: number, ramGB: number) => {
      const plan = computeScalingPlan(cores, ramGB, objective);
      const ramLabel = ramGB >= 1024 ? `${(ramGB / 1024).toFixed(ramGB % 1024 === 0 ? 0 : 1)} TB` : `${ramGB} GB`;
      setProfiles((prev) =>
        prev.map((p) => {
          if (p.id !== activeProfile.id) return p;
          return {
            ...p,
            cpuCores: cores,
            ramGB,
            formFactor: `${p.arch} · ${cores}C · ${ramLabel}`,
            defaultTuning: scalingPlanToTuning(plan),
          };
        })
      );
      setKernelFlags(plan.kernelFlags);
      addHistory(
        `Scaled to ${plan.tierLabel} tier`,
        `Rebalanced ${activeProfile.name} for ${cores} cores and ${ramLabel} RAM (${plan.compute.aiThreads} AI threads, ${plan.memory.hugepagesLabel}).`,
        0
      );
      pushToast(
        `${plan.tierLabel} scaling applied`,
        `${activeProfile.name} tuned for ${cores} cores · ${ramLabel} RAM (${plan.memory.maxModelClass}).`,
        'success'
      );
    },
    [activeProfile.id, activeProfile.name, objective, addHistory, pushToast]
  );

  const handleSwitchSlot = useCallback(() => {
    setSlots((prev) =>
      prev.map((s) => ({
        ...s,
        active: !s.active,
        health: !s.active ? 'verified' : 'standby',
      }))
    );
    const nextSlot: 'A' | 'B' = activeSlot === 'A' ? 'B' : 'A';
    addHistory(`Switched boot slot`, `Atomically rolled active OS to Slot ${nextSlot}.`, 0, nextSlot);
    pushToast(`Booted Slot ${nextSlot}`, 'Atomic partition switch completed cleanly.', 'success');
  }, [activeSlot, addHistory, pushToast]);

  const handleCheckUpdate = useCallback(() => {
    if (connectivity === 'offline') {
      setSyncQueue((prev) => {
        if (prev.some((i) => i.payload?.type === 'apply_update')) return prev;
        return [
          ...prev,
          {
            id: `q-upd-${Date.now()}`,
            title: 'Eva OS Delta Update (security + scheduler)',
            category: 'update',
            sizeMB: 18,
            queuedAt: formatTime(),
            payload: { type: 'apply_update', buildLabel: `eva-delta-${new Date().toISOString().slice(5, 10)}` },
          },
        ];
      });
      pushToast('Update check queued', 'Will fetch signed delta update once internet returns.', 'warning');
      return;
    }

    setIsSyncing(true);
    window.setTimeout(() => {
      const inactiveId: 'A' | 'B' = activeSlot === 'A' ? 'B' : 'A';
      const label = `eva-delta-${new Date().toISOString().slice(5, 10)}`;
      const m = computeProfileMetrics(activeProfile, objective);
      setSlots((prev) =>
        prev.map((s) =>
          s.id === inactiveId
            ? {
                ...s,
                buildLabel: label,
                kernelLine: `6.12-eva-${activeProfile.arch}`,
                footprintMB: m.footprintMB,
                idleRamMB: Math.max(44, m.idleRamMB - 4),
                verifiedAt: formatTime(),
                health: 'staged',
              }
            : s
        )
      );
      addHistory('Staged delta update', `Verified 18 MB delta update staged into Slot ${inactiveId}.`, 18, inactiveId);
      setIsSyncing(false);
      pushToast('Update staged', `Signed delta ready on Slot ${inactiveId}. Switch slot to activate.`, 'success');
    }, 650);
  }, [connectivity, activeSlot, activeProfile, objective, addHistory, pushToast]);

  const handleFlushQueue = useCallback(() => {
    if (connectivity === 'offline' || syncQueue.length === 0) return;
    setIsSyncing(true);
    const items = [...syncQueue];

    window.setTimeout(() => {
      let remaining: QueuedSyncItem[] = [];
      let completedCount = 0;

      for (const item of items) {
        if (connectivity === 'metered' && item.sizeMB > 50 && item.category !== 'update') {
          remaining.push(item);
          continue;
        }
        completedCount += 1;
        if (item.payload?.type === 'upgrade_driver' && item.payload.driverId) {
          applyDriverStatusImmediate(activeProfile.id, item.payload.driverId, 'specialized');
          addHistory(`Synced ${item.title}`, 'Applied queued native driver after reconnect.', item.sizeMB);
        } else if (item.payload?.type === 'upgrade_all_drivers') {
          setProfiles((prev) =>
            prev.map((p) =>
              p.id !== activeProfile.id
                ? p
                : {
                    ...p,
                    drivers: p.drivers.map((d) =>
                      d.status === 'generic' && d.nativeDriver !== 'none' ? { ...d, status: 'specialized' } : d
                    ),
                  }
            )
          );
          addHistory('Synced native driver bundle', item.title, item.sizeMB);
        } else if (item.payload?.type === 'install_compat' && item.payload.compatId) {
          const cid = item.payload.compatId;
          setCompatRuntimes((prev) =>
            prev.map((r) => (r.id === cid ? { ...r, installed: true } : r))
          );
          addHistory(`Installed ${item.title}`, 'Synced Windows compatibility runtime after reconnect.', item.sizeMB);
        } else if (item.payload?.type === 'apply_device_update' && item.payload.deviceUpdateId) {
          const pkgId = item.payload.deviceUpdateId;
          setDeviceUpdatesByProfile((prev) => {
            const list = prev[activeProfile.id] ?? buildDeviceUpdatesForProfile(activeProfile);
            return {
              ...prev,
              [activeProfile.id]: list.map((u) =>
                u.id === pkgId ? { ...u, currentVersion: u.availableVersion, status: 'up_to_date', lastChecked: formatTime() } : u
              ),
            };
          });
          addHistory(`Updated ${item.title}`, 'Applied queued signed firmware/device update after reconnect.', item.sizeMB);
        } else if (item.payload?.type === 'apply_all_device_updates') {
          setDeviceUpdatesByProfile((prev) => {
            const list = prev[activeProfile.id] ?? buildDeviceUpdatesForProfile(activeProfile);
            return {
              ...prev,
              [activeProfile.id]: list.map((u) => ({
                ...u,
                currentVersion: u.availableVersion,
                status: 'up_to_date',
                lastChecked: formatTime(),
              })),
            };
          });
          addHistory('Synced device firmware bundle', item.title, item.sizeMB);
        } else if (item.payload?.type === 'apply_update') {
          const inactiveId: 'A' | 'B' = activeSlot === 'A' ? 'B' : 'A';
          setSlots((prev) =>
            prev.map((s) =>
              s.id === inactiveId
                ? { ...s, buildLabel: item.payload?.buildLabel || 'eva-delta', verifiedAt: formatTime(), health: 'staged' }
                : s
            )
          );
          addHistory('Synced delta update', `Staged ${item.sizeMB} MB update in Slot ${inactiveId}.`, item.sizeMB, inactiveId);
        }
      }

      setSyncQueue(remaining);
      setIsSyncing(false);
      if (completedCount > 0) {
        pushToast(
          'Sync complete',
          `Applied ${completedCount} queued item${completedCount === 1 ? '' : 's'}${remaining.length > 0 ? ` (${remaining.length} heavy item${remaining.length === 1 ? '' : 's'} held on metered data)` : ''}.`,
          'success'
        );
      } else if (remaining.length > 0) {
        pushToast('Paused on metered link', 'Switch to full internet to pull large driver runtimes.', 'warning');
      }
    }, 700);
  }, [connectivity, syncQueue, activeProfile, activeSlot, applyDriverStatusImmediate, addHistory, pushToast]);

  const handleScanDeviceUpdates = useCallback(() => {
    setIsScanningDevices(true);
    window.setTimeout(() => {
      const checkedAt = formatTime();
      setDeviceUpdatesByProfile((prev) => {
        const list = prev[activeProfile.id] ?? buildDeviceUpdatesForProfile(activeProfile);
        return {
          ...prev,
          [activeProfile.id]: list.map((u) => ({ ...u, lastChecked: checkedAt })),
        };
      });
      const pending = (deviceUpdatesByProfile[activeProfile.id] ?? buildDeviceUpdatesForProfile(activeProfile)).filter(
        (u) => u.status !== 'up_to_date'
      );
      setIsScanningDevices(false);
      pushToast(
        'Hardware scan complete',
        pending.length > 0
          ? `Found ${pending.length} signed CPU, GPU, chipset & firmware update${pending.length === 1 ? '' : 's'}.`
          : 'All device firmware and silicon drivers are current.',
        pending.length > 0 ? 'info' : 'success'
      );
    }, 550);
  }, [activeProfile, deviceUpdatesByProfile, pushToast]);

  const handleInstallDeviceUpdate = useCallback(
    (pkgId: string) => {
      const list = deviceUpdatesByProfile[activeProfile.id] ?? buildDeviceUpdatesForProfile(activeProfile);
      const pkg = list.find((u) => u.id === pkgId);
      if (!pkg || pkg.status === 'up_to_date') return;

      if (connectivity === 'offline' || (connectivity === 'metered' && pkg.sizeMB > 50)) {
        setDeviceUpdatesByProfile((prev) => ({
          ...prev,
          [activeProfile.id]: list.map((u) => (u.id === pkgId ? { ...u, status: 'queued' } : u)),
        }));
        setSyncQueue((prev) => {
          if (prev.some((i) => i.payload?.deviceUpdateId === pkgId)) return prev;
          return [
            ...prev,
            {
              id: `q-fw-${Date.now()}-${pkgId}`,
              title: `${pkg.component} (${pkg.availableVersion})`,
              category: 'firmware',
              sizeMB: pkg.sizeMB,
              queuedAt: formatTime(),
              payload: { type: 'apply_device_update', deviceUpdateId: pkgId },
            },
          ];
        });
        pushToast(
          connectivity === 'offline' ? 'Firmware update queued' : 'Paused on metered data',
          `${pkg.component} (${pkg.sizeMB} MB) queued for next full connection.`,
          'warning'
        );
        return;
      }

      setDeviceUpdatesByProfile((prev) => ({
        ...prev,
        [activeProfile.id]: list.map((u) =>
          u.id === pkgId ? { ...u, currentVersion: u.availableVersion, status: 'up_to_date', lastChecked: formatTime() } : u
        ),
      }));
      addHistory(
        `Updated ${pkg.component}`,
        `Installed verified ${pkg.vendor} package ${pkg.availableVersion} (${pkg.signatureId}).`,
        pkg.sizeMB
      );
      pushToast(
        'Device updated',
        `${pkg.component} updated to ${pkg.availableVersion}${pkg.rebootRequired ? ' (staged for next slot reboot)' : ''}.`,
        'success'
      );
    },
    [activeProfile, deviceUpdatesByProfile, connectivity, addHistory, pushToast]
  );

  const handleInstallAllDeviceUpdates = useCallback(() => {
    const list = deviceUpdatesByProfile[activeProfile.id] ?? buildDeviceUpdatesForProfile(activeProfile);
    const pending = list.filter((u) => u.status !== 'up_to_date');
    if (pending.length === 0) {
      pushToast('Devices up to date', 'CPU, GPU, chipset & firmware packages are current.', 'info');
      return;
    }

    const totalMB = pending.reduce((sum, u) => sum + u.sizeMB, 0);
    if (connectivity === 'offline') {
      setDeviceUpdatesByProfile((prev) => ({
        ...prev,
        [activeProfile.id]: list.map((u) => (u.status === 'up_to_date' ? u : { ...u, status: 'queued' })),
      }));
      setSyncQueue((prev) => [
        ...prev.filter((i) => i.payload?.type !== 'apply_all_device_updates'),
        {
          id: `q-fw-all-${Date.now()}`,
          title: `${pending.length} CPU/GPU/chipset updates for ${activeProfile.name}`,
          category: 'firmware',
          sizeMB: totalMB,
          queuedAt: formatTime(),
          payload: { type: 'apply_all_device_updates' },
        },
      ]);
      pushToast('Device updates queued', `${pending.length} signed updates (${totalMB} MB) waiting for internet.`, 'warning');
      return;
    }

    const skippedHeavy = connectivity === 'metered' ? pending.filter((u) => u.sizeMB > 50) : [];
    const applying = pending.filter((u) => !(connectivity === 'metered' && u.sizeMB > 50));

    const applyIds = new Set(applying.map((u) => u.id));
    const queueIds = new Set(skippedHeavy.map((u) => u.id));

    setDeviceUpdatesByProfile((prev) => ({
      ...prev,
      [activeProfile.id]: list.map((u) =>
        applyIds.has(u.id)
          ? { ...u, currentVersion: u.availableVersion, status: 'up_to_date', lastChecked: formatTime() }
          : queueIds.has(u.id)
            ? { ...u, status: 'queued' }
            : u
      ),
    }));

    if (skippedHeavy.length > 0) {
      setSyncQueue((prev) => {
        const existing = new Set(prev.map((i) => i.payload?.deviceUpdateId).filter(Boolean));
        const additions = skippedHeavy
          .filter((u) => !existing.has(u.id))
          .map((u) => ({
            id: `q-fw-${Date.now()}-${u.id}`,
            title: `${u.component} (${u.availableVersion})`,
            category: 'firmware' as const,
            sizeMB: u.sizeMB,
            queuedAt: formatTime(),
            payload: { type: 'apply_device_update' as const, deviceUpdateId: u.id },
          }));
        return [...prev, ...additions];
      });
    }

    const appliedMB = applying.reduce((sum, u) => sum + u.sizeMB, 0);
    if (applying.length > 0) {
      addHistory(
        `Updated ${applying.length} devices`,
        `Installed signed CPU, GPU, chipset & firmware updates on ${activeProfile.name}.`,
        appliedMB
      );
      pushToast(
        'Hardware updated',
        `Applied ${applying.length} update${applying.length === 1 ? '' : 's'}${skippedHeavy.length > 0 ? ` (${skippedHeavy.length} large update held on metered data)` : ''}.`,
        'success'
      );
    } else if (skippedHeavy.length > 0) {
      pushToast('Held on metered data', `${skippedHeavy.length} large GPU/firmware update(s) paused until Wi-Fi.`, 'warning');
    }
  }, [activeProfile, deviceUpdatesByProfile, connectivity, addHistory, pushToast]);

  // Auto-expand queued tasks when transitioning back to online
  const prevConn = useRef<ConnectivityMode>(connectivity);
  useEffect(() => {
    if (prevConn.current === 'offline' && connectivity === 'online' && autoExpand && syncQueue.length > 0) {
      handleFlushQueue();
    }
    prevConn.current = connectivity;
  }, [connectivity, autoExpand, syncQueue.length, handleFlushQueue]);

  const handleSetConnectivity = useCallback(
    (mode: ConnectivityMode) => {
      setConnectivity(mode);
      if (mode === 'online') {
        pushToast('Internet connected', 'Live delta updates and AI evolution enabled.', 'success');
      } else if (mode === 'metered') {
        pushToast('Metered data mode', 'Small critical updates sync; heavy runtimes pause.', 'info');
      } else {
        pushToast('Offline mode', 'Running cached core modules. Expansions will queue.', 'warning');
      }
    },
    [pushToast]
  );

  const handleExecuteShellAction = useCallback(
    (action: ShellAction, entryId: string) => {
      if (action.type === 'set_objective' && action.value) {
        const val = action.value as OptimizationObjective;
        if (['balanced', 'max_performance', 'min_footprint', 'power_saver'].includes(val)) {
          setObjective(val);
        }
      } else if (action.type === 'upgrade_driver' && action.target) {
        handleSetDriverStatus(action.target, 'specialized');
      } else if (action.type === 'prune_driver' && action.target) {
        handleSetDriverStatus(action.target, 'pruned');
      } else if (action.type === 'upgrade_all_drivers') {
        handleUpgradeAll();
      } else if (action.type === 'switch_slot') {
        handleSwitchSlot();
      } else if (action.type === 'stage_update') {
        handleCheckUpdate();
      } else if (action.type === 'start_mining') {
        setMinerBoards((prev) => prev.map((b) => ({ ...b, status: 'mining' })));
        pushToast('Mining started', `All configured ESP32/Bitaxe boards active on ${minerConfig.poolHost}:${minerConfig.poolPort}.`, 'success');
      } else if (action.type === 'stop_mining') {
        setMinerBoards((prev) => prev.map((b) => ({ ...b, status: 'paused', hashrateHps: 0, powerWatts: 0.2 })));
        pushToast('Mining paused', 'All mining boards paused cleanly.', 'info');
      } else if (action.type === 'set_miner_mode' && action.value) {
        if (action.value === 'solo_lottery' || action.value === 'pooled') {
          setMinerConfig((prev) => ({ ...prev, mode: action.value as MinerConfig['mode'] }));
          pushToast('Miner mode updated', `Switched Eva Miner to ${action.value === 'solo_lottery' ? 'Solo lottery' : 'Pooled'} mode.`, 'success');
        } else if (['eco', 'balanced', 'max'].includes(action.value)) {
          setMinerConfig((prev) => ({ ...prev, tuning: action.value as MinerTuningPreset }));
          pushToast('Miner tuning updated', `Applied ${action.value} clock/cooling envelope.`, 'success');
        }
      }

      setConsoleEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, applied: true } : e)));
    },
    [handleSetDriverStatus, handleUpgradeAll, handleSwitchSlot, handleCheckUpdate, minerConfig.poolHost, minerConfig.poolPort, pushToast]
  );

  const handleToggleCompatRuntime = useCallback(
    (compatId: string) => {
      const rt = compatRuntimes.find((r) => r.id === compatId);
      if (!rt) return;

      if (rt.installed) {
        setCompatRuntimes((prev) => prev.map((r) => (r.id === compatId ? { ...r, installed: false } : r)));
        addHistory(`Removed ${rt.name}`, 'Freed app runtime storage footprint.', -rt.sizeMB);
        pushToast('Runtime removed', `${rt.name} uninstalled.`, 'info');
        return;
      }

      if (connectivity === 'offline' || (connectivity === 'metered' && rt.sizeMB > 50)) {
        setSyncQueue((prev) => {
          if (prev.some((i) => i.payload?.compatId === compatId)) return prev;
          return [
            ...prev,
            {
              id: `q-compat-${Date.now()}-${compatId}`,
              title: rt.name,
              category: 'compat',
              sizeMB: rt.sizeMB,
              queuedAt: formatTime(),
              payload: { type: 'install_compat', compatId },
            },
          ];
        });
        pushToast(
          connectivity === 'offline' ? 'Queued for internet' : 'Paused on metered data',
          `${rt.name} (${rt.sizeMB} MB) added to sync queue.`,
          'warning'
        );
        return;
      }

      setCompatRuntimes((prev) => prev.map((r) => (r.id === compatId ? { ...r, installed: true } : r)));
      addHistory(`Installed ${rt.name}`, `Added app runtime layer (${rt.version}).`, rt.sizeMB);
      pushToast('Runtime installed', `${rt.name} is ready.`, 'success');
    },
    [compatRuntimes, connectivity, addHistory, pushToast]
  );

  const handleInstallRecommendedCompat = useCallback(() => {
    const targets = compatRuntimes.filter((r) => !r.installed && isRuntimeRecommended(r, activeProfile));
    if (targets.length === 0) {
      pushToast('App stack complete', `Recommended app runtimes for ${activeProfile.arch} are already installed.`, 'info');
      return;
    }

    if (connectivity === 'offline') {
      setSyncQueue((prev) => {
        const existing = new Set(prev.map((i) => i.payload?.compatId).filter(Boolean));
        const additions = targets
          .filter((r) => !existing.has(r.id))
          .map((r) => ({
            id: `q-compat-${Date.now()}-${r.id}`,
            title: r.name,
            category: 'compat' as const,
            sizeMB: r.sizeMB,
            queuedAt: formatTime(),
            payload: { type: 'install_compat' as const, compatId: r.id },
          }));
        return [...prev, ...additions];
      });
      pushToast('App stack queued', `${targets.length} app runtimes waiting for data access.`, 'warning');
      return;
    }

    const totalMB = targets.reduce((sum, r) => sum + r.sizeMB, 0);
    const ids = new Set(targets.map((r) => r.id));
    setCompatRuntimes((prev) => prev.map((r) => (ids.has(r.id) ? { ...r, installed: true } : r)));
    addHistory(
      'Installed recommended app stack',
      `Added ${targets.map((r) => r.name).join(', ')} for ${activeProfile.name}.`,
      totalMB
    );
    pushToast('App support ready', `Installed ${targets.length} runtimes (+${totalMB} MB).`, 'success');
  }, [compatRuntimes, activeProfile, connectivity, addHistory, pushToast]);

  const desktopIcons: Array<{ id: NavSection | 'deploy'; label: string; icon: typeof Cpu }> = [
    { id: 'deploy', label: t.apps.deploy, icon: Download },
  ];

  const activeWallpaperPreset =
    wallpaperConfig.id !== 'custom'
      ? BUILTIN_WALLPAPERS.find((w) => w.id === wallpaperConfig.id) ?? BUILTIN_WALLPAPERS[0]
      : null;

  const updateWallpaper = (next: WallpaperConfig): boolean => {
    const ok = saveWallpaperConfig(next);
    if (ok) {
      setWallpaperConfig(next);
    }
    return ok;
  };

  const wallpaperImageSrc =
    wallpaperConfig.id === 'custom'
      ? wallpaperConfig.customUrl
      : activeWallpaperPreset?.kind === 'image'
        ? activeWallpaperPreset.imageUrl
        : undefined;

  const wallpaperFitClass =
    wallpaperConfig.fit === 'contain'
      ? 'object-contain'
      : wallpaperConfig.fit === 'center'
        ? 'object-none object-center'
        : 'object-cover';

  return (
    <div
      className="win11-wallpaper relative w-screen h-screen overflow-hidden select-none text-slate-900 dark:text-slate-100"
      onClick={() => {
        if (desktopMenu) setDesktopMenu(null);
      }}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest('input, textarea, [role="dialog"], .mica-window, footer')) {
          return;
        }
        e.preventDefault();
        setStartOpen(false);
        setQuickOpen(false);
        setDesktopMenu({
          x: Math.min(e.clientX, window.innerWidth - 210),
          y: Math.min(e.clientY, window.innerHeight - 220),
        });
      }}
    >
      {/* Active Desktop Wallpaper Layer */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {wallpaperImageSrc ? (
          <img
            src={wallpaperImageSrc}
            alt=""
            referrerPolicy="no-referrer"
            className={`w-full h-full ${wallpaperFitClass}`}
            style={{
              filter: wallpaperConfig.blur > 0 ? `blur(${wallpaperConfig.blur}px)` : undefined,
              transform: wallpaperConfig.blur > 0 ? 'scale(1.04)' : undefined,
            }}
          />
        ) : activeWallpaperPreset?.kind === 'gradient' ? (
          <div
            className="w-full h-full"
            style={{
              backgroundImage: darkMode
                ? activeWallpaperPreset.gradientDark
                : activeWallpaperPreset.gradientLight,
              filter: wallpaperConfig.blur > 0 ? `blur(${wallpaperConfig.blur}px)` : undefined,
            }}
          />
        ) : (
          <>
            <div
              className="win11-bloom-petal w-[46vw] h-[46vw] max-w-[660px] max-h-[660px] left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 rotate-12 opacity-60 dark:opacity-35"
              style={{
                background:
                  'linear-gradient(135deg, rgba(255,255,255,0.52) 0%, rgba(56,149,246,0.42) 52%, rgba(29,78,216,0.22) 100%)',
                filter: wallpaperConfig.blur > 0 ? `blur(${wallpaperConfig.blur}px)` : undefined,
              }}
            />
            <div
              className="win11-bloom-petal w-[36vw] h-[36vw] max-w-[500px] max-h-[500px] left-[48%] top-[50%] -translate-x-1/2 -translate-y-1/2 -rotate-[22deg] opacity-55 dark:opacity-40"
              style={{
                background:
                  'linear-gradient(215deg, rgba(14,165,233,0.42) 0%, rgba(99,102,241,0.24) 60%, rgba(255,255,255,0.20) 100%)',
                filter: wallpaperConfig.blur > 0 ? `blur(${wallpaperConfig.blur}px)` : undefined,
              }}
            />
          </>
        )}
        {wallpaperConfig.dim > 0 && (
          <div
            className="absolute inset-0 bg-slate-950"
            style={{ opacity: wallpaperConfig.dim / 100 }}
          />
        )}
      </div>

      {/* Desktop Right-Click Context Menu */}
      {desktopMenu && (
        <div
          role="menu"
          className="mica-window fixed z-[940] w-52 rounded-xl border border-slate-300/85 dark:border-slate-700/85 shadow-xl py-1.5 text-xs"
          style={{ left: `${desktopMenu.x}px`, top: `${desktopMenu.y}px` }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDesktopMenu(null);
              setWallpaperOpen(true);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA]" />
            Change wallpaper
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDesktopMenu(null);
              setDarkMode((v) => !v);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {darkMode ? 'Switch to Light mode' : 'Switch to Dark mode'}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDesktopMenu(null);
              setVoiceOpen(false);
              setKeypadOpen(true);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            <Keyboard className="w-3.5 h-3.5" />
            Open Built-in Keypad
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDesktopMenu(null);
              setKeypadOpen(false);
              setVoiceOpen(true);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            <Mic className="w-3.5 h-3.5" />
            Voice Commands
          </button>
          <div className="my-1 border-t border-slate-200/80 dark:border-slate-700/70" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDesktopMenu(null);
              setPaletteOpen(true);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            <Search className="w-3.5 h-3.5" />
            Quick Launcher (Ctrl+K)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDesktopMenu(null);
              handleTileWindows();
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            <Columns2 className="w-3.5 h-3.5" />
            Tile Side-by-Side
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDesktopMenu(null);
              handleShowDesktop();
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Show Desktop
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDesktopMenu(null);
              handleOpenDeploy('recovery');
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            <Wrench className="w-3.5 h-3.5" />
            USB Repair &amp; Recovery
          </button>
          <div className="my-1 border-t border-slate-200/80 dark:border-slate-700/70" />
          <div className="px-3 pt-1 pb-1.5 space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              UI Style
            </div>
            <div className="grid grid-cols-2 gap-1">
              {SHELL_STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSetShellStyle(opt.id)}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-center transition-colors ${
                    shellStyle === opt.id
                      ? opt.id === 'gaming'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0067C0] text-white'
                      : 'bg-slate-200/60 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300/70 dark:hover:bg-slate-700'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          </div>
          <div className="my-1 border-t border-slate-200/80 dark:border-slate-700/70" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setDesktopMenu(null);
              setTourMinimized(false);
              setTourOpen(true);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Start Eva OS Tour
          </button>
        </div>
      )}

      {/* macOS-style Top Menu Bar */}
      {shellStyle === 'macos' && (
        <MacMenuBar
          activeAppLabel={
            activeWindowId ? (t.apps[activeWindowId] ?? WINDOW_DEFAULTS[activeWindowId].title) : 'Eva OS'
          }
          connectivity={connectivity}
          darkMode={darkMode}
          shellStyle={shellStyle}
          syncQueueCount={syncQueue.length}
          quickOpen={quickOpen}
          voiceOpen={voiceOpen}
          keypadOpen={keypadOpen}
          onToggleLauncher={() => {
            setQuickOpen(false);
            setStartOpen((v) => !v);
          }}
          onToggleQuick={() => {
            setStartOpen(false);
            setQuickOpen((v) => !v);
          }}
          onOpenPalette={() => {
            setQuickOpen(false);
            setStartOpen(false);
            setPaletteOpen(true);
          }}
          onToggleVoice={() => {
            setQuickOpen(false);
            setStartOpen(false);
            setKeypadOpen(false);
            setVoiceOpen((v) => !v);
          }}
          onToggleKeypad={() => {
            setQuickOpen(false);
            setStartOpen(false);
            setVoiceOpen(false);
            setKeypadOpen((v) => !v);
          }}
          onOpenDeploy={(tab) => handleOpenDeploy(tab ?? 'iso')}
          onTileWindows={handleTileWindows}
          onShowDesktop={handleShowDesktop}
          onOpenWallpaper={() => setWallpaperOpen(true)}
          onToggleDark={() => setDarkMode((v) => !v)}
          onSetShellStyle={handleSetShellStyle}
        />
      )}

      {/* Gaming Pass / Cloud Stream Full-Screen Library */}
      {shellStyle === 'gaming' ? (
        <GamingLauncher
          activeProfile={activeProfile}
          connectivity={connectivity}
          shellStyle={shellStyle}
          onOpenWindow={focusWindow}
          onOpenDeploy={(tab) => handleOpenDeploy(tab ?? 'iso')}
          onOpenHud={() => setHudOpen(true)}
          onOpenPalette={() => {
            setQuickOpen(false);
            setStartOpen(false);
            setPaletteOpen(true);
          }}
          onSetShellStyle={handleSetShellStyle}
        />
      ) : (
        /* Desktop Shortcuts Column */
        <aside
          aria-label="Desktop shortcuts"
          className={`relative z-[5] inline-flex flex-col gap-1 p-2.5 ${
            shellStyle === 'macos' ? 'pt-10' : 'pt-3'
          }`}
        >
          {desktopIcons.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => (item.id === 'deploy' ? setExportOpen(true) : focusWindow(item.id))}
                className="group w-[76px] py-1.5 px-1 rounded-lg flex flex-col items-center gap-1 text-center hover:bg-white/45 dark:hover:bg-slate-800/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0067C0]/60 transition-colors"
              >
                <span className="w-10 h-10 rounded-xl bg-white/80 dark:bg-slate-900/75 border border-white/70 dark:border-slate-700/80 shadow-xs flex items-center justify-center text-[#0067C0] dark:text-[#60A5FA] group-hover:scale-[1.03] transition-transform">
                  <Icon className="w-5 h-5" strokeWidth={1.75} />
                </span>
                <span className="text-[11px] font-medium leading-tight text-slate-900 dark:text-slate-100 drop-shadow-[0_1px_2px_rgba(255,255,255,0.75)] dark:drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </aside>
      )}

      {/* Floating Mica Application Windows */}
      {windows.map((win) => {
        if (!win.isOpen || win.isMinimized) return null;
        const meta = WINDOW_DEFAULTS[win.id];
        const localizedMeta: Record<NavSection, { title: string; subtitle: string }> = {
          overview: { title: t.apps.overview, subtitle: activeProfile.name },
          hardware: { title: t.apps.hardware, subtitle: t.apps.hardwareDesc },
          evolution: { title: t.apps.evolution, subtitle: t.apps.evolutionDesc },
          compat: { title: t.apps.compatFull, subtitle: t.apps.compatDesc },
          browser: { title: t.apps.browserFull, subtitle: t.apps.browserDesc },
          optimizer: { title: t.apps.optimizer, subtitle: t.apps.optimizerDesc },
          miner: { title: t.apps.miner, subtitle: t.apps.minerDesc },
          console: { title: t.apps.console, subtitle: t.apps.consoleDesc },
        };
        const winMeta = localizedMeta[win.id] ?? { title: meta.title, subtitle: meta.subtitle };
        return (
          <WindowFrame
            key={win.id}
            id={win.id}
            title={winMeta.title}
            subtitle={winMeta.subtitle}
            icon={getWindowIcon(win.id)}
            isActive={activeWindowId === win.id}
            isMaximized={win.isMaximized}
            snapMode={windowSnaps[win.id] ?? 'normal'}
            shellStyle={shellStyle}
            zIndex={win.zIndex}
            defaultPos={meta.pos}
            defaultSize={meta.size}
            onFocus={() => focusWindow(win.id)}
            onMinimize={() => minimizeWindow(win.id)}
            onToggleMaximize={() => toggleMaximizeWindow(win.id)}
            onClose={() => closeWindow(win.id)}
          >
            <Suspense
              fallback={
                <div className="h-full min-h-[160px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                  Loading...
                </div>
              }
            >
            {win.id === 'overview' && (
              <OverviewView
                profiles={profiles}
                activeProfile={activeProfile}
                objective={objective}
                connectivity={connectivity}
                syncQueue={syncQueue}
                activeSlot={activeSlot}
                autoExpand={autoExpand}
                autoUpdate={autoUpdate}
                autoDeviceUpdates={autoDeviceUpdates}
                pendingDeviceUpdatesCount={activeDeviceUpdates.filter((u) => u.status === 'update_available').length}
                onSelectProfile={setActiveProfileId}
                onNavigate={focusWindow}
                onOpenExport={(mode) => {
                  setExportMode(mode ?? 'all-in-one');
                  setExportOpen(true);
                }}
                onPreviewHud={() => setHudOpen(true)}
                onSetConnectivity={handleSetConnectivity}
                onFlushQueue={handleFlushQueue}
                onQuickEvolve={() => focusWindow('evolution')}
                onApplyScaling={handleApplyScaling}
                onToggleAutoExpand={() => setAutoExpand((v) => !v)}
                onToggleAutoUpdate={() => setAutoUpdate((v) => !v)}
                onInstallAllDeviceUpdates={handleInstallAllDeviceUpdates}
                onOpenTour={() => {
                  setTourMinimized(false);
                  setTourOpen(true);
                }}
                isSyncing={isSyncing}
              />
            )}

            {win.id === 'hardware' && (
              <HardwareView
                profiles={profiles}
                activeProfile={activeProfile}
                connectivity={connectivity}
                deviceUpdates={activeDeviceUpdates}
                autoDeviceUpdates={autoDeviceUpdates}
                onSelectProfile={setActiveProfileId}
                onSetDriverStatus={handleSetDriverStatus}
                onUpgradeAll={handleUpgradeAll}
                onResetDrivers={handleResetDrivers}
                onAddCustomProfile={(p) => {
                  setProfiles((prev) => [...prev, p]);
                  setActiveProfileId(p.id);
                  pushToast('Custom device added', `${p.name} ready for evolution.`, 'success');
                }}
                onRefreshHost={() => probeHost(true)}
                onOpenUpdates={() => focusWindow('optimizer')}
                onInstallAllDeviceUpdates={handleInstallAllDeviceUpdates}
                hostLoading={hostLoading}
              />
            )}

            {win.id === 'evolution' && (
              <EvolutionView
                profile={activeProfile}
                connectivity={connectivity}
                plan={planByProfile[activeProfile.id] ?? null}
                learningEntries={learningEntries}
                learnedContext={learnedContext}
                onPlanGenerated={(plan) => {
                  setPlanByProfile((prev) => ({ ...prev, [activeProfile.id]: plan }));
                }}
                onApplyPlan={handleApplyEvolutionPlan}
                onSetConnectivity={handleSetConnectivity}
                onRatePlan={(plan, rating) => {
                  recordLearning({
                    source: 'feedback',
                    category: 'preference',
                    rule:
                      rating === 'up'
                        ? `Liked plan style: "${plan.planTitle}" (~${plan.projectedIdleRamMB} MB idle RAM)`
                        : `Avoid plan style: "${plan.planTitle}" (~${plan.projectedIdleRamMB} MB idle RAM)`,
                    confidence: rating === 'up' ? 88 : 85,
                    deviceId: activeProfile.id,
                    deviceName: activeProfile.name,
                    rating,
                  });
                  pushToast(
                    rating === 'up' ? 'Feedback saved' : 'Preference updated',
                    rating === 'up'
                      ? 'Eva will favor similar plans on this device.'
                      : 'Eva will steer away from this style on future plans.',
                    'info'
                  );
                }}
                onAddLearning={(rule, category) => {
                  recordLearning({
                    source: 'manual',
                    category,
                    rule,
                    confidence: 95,
                    deviceId: activeProfile.id,
                    deviceName: activeProfile.name,
                    pinned: true,
                  });
                  pushToast('Rule taught', 'Saved to Eva self-learning memory.', 'success');
                }}
                onTogglePinLearning={togglePinLearning}
                onRemoveLearning={removeLearning}
                onClearUnpinnedLearning={clearUnpinnedLearning}
                onExportLearning={exportLearning}
                onOpenVoice={() => setVoiceOpen(true)}
              />
            )}

            {win.id === 'browser' && (
              <BrowserView
                connectivity={connectivity}
                onSetConnectivity={handleSetConnectivity}
              />
            )}

            {win.id === 'compat' && (
              <CompatView
                profile={activeProfile}
                connectivity={connectivity}
                runtimes={compatRuntimes}
                onToggleRuntime={handleToggleCompatRuntime}
                onInstallRecommended={handleInstallRecommendedCompat}
                onSetConnectivity={handleSetConnectivity}
              />
            )}

            {win.id === 'optimizer' && (
              <OptimizerView
                profile={activeProfile}
                objective={objective}
                connectivity={connectivity}
                autoUpdate={autoUpdate}
                autoExpand={autoExpand}
                autoDeviceUpdates={autoDeviceUpdates}
                deviceUpdates={activeDeviceUpdates}
                isScanningDevices={isScanningDevices}
                slots={slots}
                history={history}
                syncQueue={syncQueue}
                isSyncing={isSyncing}
                learnedContext={learnedContext}
                onSetObjective={setObjective}
                onSetConnectivity={handleSetConnectivity}
                onToggleAutoUpdate={() => setAutoUpdate((v) => !v)}
                onToggleAutoExpand={() => setAutoExpand((v) => !v)}
                onToggleAutoDeviceUpdates={() => setAutoDeviceUpdates((v) => !v)}
                onScanDeviceUpdates={handleScanDeviceUpdates}
                onInstallDeviceUpdate={handleInstallDeviceUpdate}
                onInstallAllDeviceUpdates={handleInstallAllDeviceUpdates}
                onApplyTuningPatch={handleApplyTuningPatch}
                onCheckUpdate={handleCheckUpdate}
                onSwitchSlot={handleSwitchSlot}
                onFlushQueue={handleFlushQueue}
                onClearQueueItem={(id) => setSyncQueue((prev) => prev.filter((i) => i.id !== id))}
                installedVoicePacks={installedVoicePacks}
                activeVoicePackId={activeVoicePackId}
                onToggleVoicePack={(packId) => {
                  const pack = getVoicePackById(packId);
                  if (pack.engine === 'system') return;
                  const exists = installedVoicePacks.includes(packId);
                  if (exists) {
                    setInstalledVoicePacks((prev) => prev.filter((id) => id !== packId));
                    if (activeVoicePackId === packId) {
                      setActiveVoicePackId('eva-browser-lite');
                    }
                    pushToast('Voice pack removed', `${pack.name} removed from upgrade bundle.`, 'info');
                  } else if (connectivity === 'offline') {
                    setSyncQueue((prev) => [
                      ...prev,
                      {
                        id: `voice-${packId}-${Date.now()}`,
                        title: `Voice pack: ${pack.name}`,
                        category: 'update',
                        sizeMB: pack.sizeMB,
                        queuedAt: formatTime(),
                      },
                    ]);
                    pushToast('Queued for upgrade', `${pack.name} (${pack.sizeMB} MB) will download when back online.`, 'warning');
                  } else {
                    setInstalledVoicePacks((prev) => (prev.includes(packId) ? prev : [...prev, packId]));
                    addHistory(`Added voice pack: ${pack.name}`, `${pack.modelId} (${pack.sizeMB} MB, ${pack.license}) staged for upgrade.`, pack.sizeMB);
                    recordLearning({
                      source: 'tuning',
                      category: 'preference',
                      rule: `Installed female voice pack "${pack.name}" (${pack.languageLabel})`,
                      confidence: 80,
                    });
                    pushToast('Voice pack added', `${pack.name} ready to preview and use.`, 'success');
                  }
                }}
                onSelectVoicePack={(packId) => {
                  const pack = FREE_FEMALE_VOICE_PACKS.find((p) => p.id === packId);
                  if (!pack) return;
                  setActiveVoicePackId(pack.id);
                  if (!installedVoicePacks.includes(pack.id)) {
                    setInstalledVoicePacks((prev) => [...prev, pack.id]);
                  }
                  recordLearning({
                    source: 'manual',
                    category: 'preference',
                    rule: `Preferred Eva voice: ${pack.name} (${pack.modelId})`,
                    confidence: 90,
                  });
                  pushToast('Eva voice updated', `Now speaking with ${pack.name}.`, 'success');
                }}
              />
            )}

            {win.id === 'miner' && (
              <MinerView
                boards={minerBoards}
                config={minerConfig}
                connectivity={connectivity}
                onUpdateConfig={setMinerConfig}
                onStartAll={() => {
                  setMinerBoards((prev) => prev.map((b) => ({ ...b, status: 'mining' })));
                  pushToast('Fleet started', `Mining on ${minerConfig.poolHost}:${minerConfig.poolPort}.`, 'success');
                }}
                onPauseAll={() => {
                  setMinerBoards((prev) => prev.map((b) => ({ ...b, status: 'paused', hashrateHps: 0, powerWatts: 0.2 })));
                  pushToast('Fleet paused', 'All ESP32 and Bitaxe miners are paused.', 'info');
                }}
                onToggleBoard={(id) =>
                  setMinerBoards((prev) =>
                    prev.map((b) =>
                      b.id === id
                        ? {
                            ...b,
                            status: b.status === 'mining' ? 'paused' : 'mining',
                            hashrateHps: b.status === 'mining' ? 0 : b.baseHashrateHps,
                          }
                        : b
                    )
                  )
                }
                onRebootBoard={(id) => {
                  const target = minerBoards.find((b) => b.id === id);
                  setMinerBoards((prev) =>
                    prev.map((b) => (b.id === id ? { ...b, uptimeSeconds: 0, tempC: 32 } : b))
                  );
                  pushToast('Board rebooted', `${target?.name || 'Miner'} restarted with active Stratum config.`, 'info');
                }}
                onRemoveBoard={(id) => {
                  setMinerBoards((prev) => prev.filter((b) => b.id !== id));
                  pushToast('Board removed', 'Removed miner from Eva fleet.', 'info');
                }}
                onAddBoard={(boardClass: MinerBoardClass, customName: string, connection, portOrHost) => {
                  const next = createBoardFromTemplate(
                    boardClass,
                    minerConfig.workerPrefix,
                    minerBoards.length + 1,
                    customName,
                    connection,
                    portOrHost
                  );
                  setMinerBoards((prev) => [...prev, next]);
                  pushToast('Board added', `${next.name} ready to configure and flash.`, 'success');
                }}
                onApplyToFleet={() => {
                  const tune = TUNING_MULTIPLIERS[minerConfig.tuning];
                  setMinerBoards((prev) =>
                    prev.map((b, idx) => ({
                      ...b,
                      workerName: `${minerConfig.workerPrefix || 'eva-node'}.${b.boardClass.split('-')[0]}${idx + 1}`,
                    }))
                  );
                  pushToast(
                    'Stratum config pushed',
                    `Applied ${minerConfig.poolHost}:${minerConfig.poolPort} (${tune.label}, cutoff ${minerConfig.thermalCutoffC}°C) to ${minerBoards.length} board(s).`,
                    'success'
                  );
                }}
                onNotify={pushToast}
                onOpenConsole={() => focusWindow('console')}
              />
            )}

            {win.id === 'console' && (
              <ConsoleView
                profile={activeProfile}
                objective={objective}
                connectivity={connectivity}
                activeSlot={activeSlot}
                syncQueue={syncQueue}
                compatRuntimes={compatRuntimes}
                minerBoards={minerBoards}
                minerConfig={minerConfig}
                entries={consoleEntries}
                learnedContext={learnedContext}
                onOpenVoice={() => setVoiceOpen(true)}
                onAppendEntry={(entry) => setConsoleEntries((prev) => [...prev, entry])}
                onClearEntries={() =>
                  setConsoleEntries([
                    {
                      id: `clr-${Date.now()}`,
                      kind: 'system',
                      timestamp: formatTime(),
                      text: 'Console cleared.',
                    },
                  ])
                }
                onExecuteAction={handleExecuteShellAction}
              />
            )}
            </Suspense>
          </WindowFrame>
        );
      })}

      {/* Windows 11-style Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed right-3 bottom-[60px] z-[930] flex flex-col gap-2 w-[min(320px,calc(100vw-24px))] pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="mica-window pointer-events-auto p-3.5 rounded-xl border border-slate-300/80 dark:border-slate-700/80 shadow-xl flex items-start gap-2.5"
            >
              {toast.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : toast.tone === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {toast.title}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                  {toast.body}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Centered Taskbar, Start Menu, and Quick Settings */}
      <TaskbarAndOverlays
        windows={windows}
        activeWindowId={activeWindowId}
        startOpen={startOpen}
        quickOpen={quickOpen}
        darkMode={darkMode}
        connectivity={connectivity}
        autoExpand={autoExpand}
        autoUpdate={autoUpdate}
        syncQueue={syncQueue}
        isSyncing={isSyncing}
        profiles={profiles}
        activeProfileId={activeProfileId}
        onToggleStart={() => {
          setQuickOpen(false);
          setStartOpen((v) => !v);
        }}
        onToggleQuick={() => {
          setStartOpen(false);
          setQuickOpen((v) => !v);
        }}
        onCloseOverlays={() => {
          setStartOpen(false);
          setQuickOpen(false);
        }}
        onOpenWindow={handleTaskbarOpen}
        onOpenExport={() => setExportOpen(true)}
        onToggleDark={() => setDarkMode((v) => !v)}
        onSetConnectivity={handleSetConnectivity}
        onToggleAutoExpand={() => setAutoExpand((v) => !v)}
        onToggleAutoUpdate={() => setAutoUpdate((v) => !v)}
        onFlushQueue={handleFlushQueue}
        onSelectProfile={setActiveProfileId}
        onOpenFirstBoot={() => {
          setQuickOpen(false);
          setStartOpen(false);
          setFirstBootOpen(true);
        }}
        onOpenTour={() => {
          setQuickOpen(false);
          setStartOpen(false);
          setTourMinimized(false);
          setTourOpen(true);
        }}
        voiceOpen={voiceOpen}
        onToggleVoice={() => {
          setQuickOpen(false);
          setStartOpen(false);
          setKeypadOpen(false);
          setVoiceOpen((v) => !v);
        }}
        keypadOpen={keypadOpen}
        onToggleKeypad={() => {
          setQuickOpen(false);
          setStartOpen(false);
          setVoiceOpen(false);
          setKeypadOpen((v) => !v);
        }}
        inputMode={inputMode}
        detectedTouch={detectedTouch}
        onSetInputMode={(m) => {
          setInputMode(m);
          pushToast(
            'Input mode updated',
            m === 'auto'
              ? `Auto-detected ${detectedTouch ? 'touchscreen' : 'mouse / pointer'} ergonomics.`
              : m === 'touch'
                ? 'Touch mode active — larger hit targets enabled.'
                : 'Mouse mode active — compact desktop precision enabled.',
            'info'
          );
        }}
        onOpenWallpaper={() => setWallpaperOpen(true)}
        onOpenPalette={() => {
          setQuickOpen(false);
          setStartOpen(false);
          setPaletteOpen(true);
        }}
        onShowDesktop={handleShowDesktop}
        notifications={notifications}
        onClearNotifications={() => setNotifications([])}
        shellStyle={shellStyle}
        onSetShellStyle={handleSetShellStyle}
      />

      {/* Wallpaper & Background Picker Modal */}
      {wallpaperOpen && (
        <Suspense fallback={null}>
          <WallpaperPickerModal
            open={wallpaperOpen}
            config={wallpaperConfig}
            darkMode={darkMode}
            onChange={updateWallpaper}
            onClose={() => setWallpaperOpen(false)}
          />
        </Suspense>
      )}

      {/* Built-in Touch Keypad (Numpad & QWERTY Keyboard) */}
      <VirtualKeypad
        open={keypadOpen}
        initialMode={keypadMode}
        onClose={() => setKeypadOpen(false)}
      />

      {/* Live Voice Commands Overlay (Web Speech API + SpeechSynthesis) */}
      <VoiceCommandBar
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        profiles={profiles}
        activeProfile={activeProfile}
        connectivity={connectivity}
        darkMode={darkMode}
        learnedContext={learnedContext}
        onOpenWindow={(id) => focusWindow(id)}
        onSelectProfile={(id) => setActiveProfileId(id)}
        onSetConnectivity={handleSetConnectivity}
        onToggleDark={() => setDarkMode((v) => !v)}
        onOpenExport={(mode) => {
          setExportMode(mode ?? 'all-in-one');
          setExportOpen(true);
        }}
        onOpenTour={() => {
          setTourMinimized(false);
          setTourOpen(true);
        }}
        onOpenKeypad={(mode) => {
          setKeypadMode(mode);
          setVoiceOpen(false);
          setKeypadOpen(true);
        }}
        onCloseKeypad={() => setKeypadOpen(false)}
        onSetInputMode={(m) => setInputMode(m)}
        onOpenWallpaper={() => {
          setVoiceOpen(false);
          setWallpaperOpen(true);
        }}
        onSelectWallpaper={(presetId) => {
          if (presetId === 'next') {
            const idx = BUILTIN_WALLPAPERS.findIndex((w) => w.id === wallpaperConfig.id);
            const nextPreset = BUILTIN_WALLPAPERS[(idx + 1) % BUILTIN_WALLPAPERS.length];
            updateWallpaper({ ...wallpaperConfig, id: nextPreset.id });
            pushToast('Wallpaper changed', `Set to ${nextPreset.name}.`, 'info');
          } else {
            const match = BUILTIN_WALLPAPERS.find((w) => w.id === presetId);
            if (match) {
              updateWallpaper({ ...wallpaperConfig, id: match.id });
              pushToast('Wallpaper changed', `Set to ${match.name}.`, 'info');
            }
          }
        }}
        onStartMining={() => {
          setMinerBoards((prev) => prev.map((b) => ({ ...b, status: 'mining' })));
          pushToast('Fleet started', `Mining on ${minerConfig.poolHost}:${minerConfig.poolPort}.`, 'success');
        }}
        onStopMining={() => {
          setMinerBoards((prev) => prev.map((b) => ({ ...b, status: 'paused', hashrateHps: 0, powerWatts: 0.2 })));
          pushToast('Fleet paused', 'All ESP32 and Bitaxe miners are paused.', 'info');
        }}
        onLearnRule={(rule) => {
          recordLearning({
            source: 'voice',
            category: 'preference',
            rule,
            confidence: 92,
            deviceId: activeProfile.id,
            deviceName: activeProfile.name,
            pinned: true,
          });
        }}
        onExecuteShellAction={(act) => handleExecuteShellAction(act, `voice-${Date.now()}`)}
        onNotify={pushToast}
        activeVoicePackId={activeVoicePackId}
        installedVoicePacks={installedVoicePacks}
        onSelectVoicePack={(packId) => setActiveVoicePackId(packId)}
      />

      {/* Ctrl+K Quick Command Palette */}
      <CommandPalette
        open={paletteOpen}
        darkMode={darkMode}
        shellStyle={shellStyle}
        profiles={profiles}
        activeProfileId={activeProfileId}
        onClose={() => setPaletteOpen(false)}
        onOpenWindow={(id) => focusWindow(id)}
        onSelectProfile={(id) => setActiveProfileId(id)}
        onOpenDeploy={(tab) => handleOpenDeploy(tab ?? 'iso')}
        onToggleDark={() => setDarkMode((v) => !v)}
        onOpenWallpaper={() => setWallpaperOpen(true)}
        onOpenHud={() => setHudOpen(true)}
        onShowDesktop={handleShowDesktop}
        onTileWindows={handleTileWindows}
        onReprobeHost={() => {
          void probeHost(true);
        }}
        onOpenTour={() => {
          setTourMinimized(false);
          setTourOpen(true);
        }}
        onSetShellStyle={handleSetShellStyle}
      />

      {/* Export Self-Installer Artifacts Modal */}
      {exportOpen && (
        <Suspense fallback={null}>
          <ExportModal
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            profile={activeProfile}
            objective={objective}
            kernelFlags={kernelFlags}
            compatRuntimes={compatRuntimes}
            initialMode={exportMode}
            initialTab={exportTab}
            onPreviewHud={() => setHudOpen(true)}
            installedVoicePacks={installedVoicePacks}
            activeVoicePackId={activeVoicePackId}
          />
        </Suspense>
      )}

      {/* Live HUD Mode Preview Overlay */}
      <HudOverlay
        open={hudOpen}
        profile={activeProfile}
        objective={objective}
        connectivity={connectivity}
        activeSlot={activeSlot}
        minerActiveCount={minerBoards.filter((b) => b.status === 'mining').length}
        minerHashrateHps={minerBoards.filter((b) => b.status === 'mining').reduce((s, b) => s + b.hashrateHps, 0)}
        onExit={() => setHudOpen(false)}
        onOpenDeployHud={() => {
          setHudOpen(false);
          setExportMode('hud');
          setExportOpen(true);
        }}
      />

      {/* First-Boot Wi-Fi & Data Access Prompt for Eva Seed Growth */}
      <FirstBootModal
        open={firstBootOpen}
        profile={activeProfile}
        connectivity={connectivity}
        onChoose={(mode) => {
          let showTourNext = false;
          try {
            localStorage.setItem(FIRSTBOOT_STORAGE_KEY, '1');
            showTourNext = localStorage.getItem(TOUR_STORAGE_KEY) !== '1';
          } catch {
            showTourNext = false;
          }
          setFirstBootOpen(false);
          handleSetConnectivity(mode);
          if (mode === 'online') {
            setAutoExpand(true);
            setConsoleEntries((prev) => [
              ...prev,
              {
                id: `fb-${Date.now()}`,
                kind: 'system',
                timestamp: formatTime(),
                text: 'Ethernet / Wi-Fi / internet access granted. Generic Ethernet/Wi-Fi/BT/data drivers active — Eva seed growth enabled.',
              },
            ]);
          } else if (mode === 'metered') {
            setConsoleEntries((prev) => [
              ...prev,
              {
                id: `fb-${Date.now()}`,
                kind: 'system',
                timestamp: formatTime(),
                text: 'Metered data access granted. Small critical patches sync now; large runtime downloads deferred.',
              },
            ]);
          } else {
            setConsoleEntries((prev) => [
              ...prev,
              {
                id: `fb-${Date.now()}`,
                kind: 'system',
                timestamp: formatTime(),
                text: 'Staying offline for now. Generic Ethernet, Wi-Fi, Bluetooth, and data drivers remain ready and seed growth is queued.',
              },
            ]);
          }
          if (showTourNext) {
            setTourMinimized(false);
            setTourOpen(true);
          }
        }}
      />

      {/* Interactive First-Boot Tour (Devices, Apps, Options & Deployment Modes) */}
      <FirstBootTourModal
        open={tourOpen}
        minimized={tourMinimized}
        profiles={profiles}
        activeProfileId={activeProfileId}
        connectivity={connectivity}
        darkMode={darkMode}
        onSelectProfile={(id) => setActiveProfileId(id)}
        onOpenWindow={(id) => focusWindow(id)}
        onOpenExport={(mode) => {
          setExportMode(mode);
          setExportOpen(true);
        }}
        onPreviewHud={() => setHudOpen(true)}
        onSetConnectivity={handleSetConnectivity}
        onToggleDark={() => setDarkMode((v) => !v)}
        onMinimize={() => setTourMinimized(true)}
        onResume={() => setTourMinimized(false)}
        onClose={() => {
          try {
            localStorage.setItem(TOUR_STORAGE_KEY, '1');
          } catch {
            // Ignore storage errors
          }
          setTourMinimized(false);
          setTourOpen(false);
        }}
      />
    </div>
  );
}
