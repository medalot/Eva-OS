import { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  RefreshCw,
  Search,
  Sparkles,
  Terminal,
  Wifi,
  WifiOff,
  Radio,
  Sun,
  Moon,
  SlidersHorizontal,
  HardDrive,
  Layers,
  Globe,
  Pickaxe,
  Mic,
  Keyboard,
  Mouse,
  Hand,
  Image as ImageIcon,
  Download,
  Upload,
  LayoutGrid,
  Gamepad2,
} from 'lucide-react';
import { exportEvaSettingsBackup, importEvaSettingsBackup } from '../utils/settingsBackup.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import {
  SHELL_STYLE_OPTIONS,
  type ConnectivityMode,
  type HardwareProfile,
  type InputMode,
  type NavSection,
  type QueuedSyncItem,
  type ShellStyle,
  type ToastMessage,
  type WindowInstance,
} from '../types.ts';
import { LanguageSelector, useI18n } from '../i18n/index.tsx';

interface TaskbarAndOverlaysProps {
  windows: WindowInstance[];
  activeWindowId: NavSection | null;
  startOpen: boolean;
  quickOpen: boolean;
  darkMode: boolean;
  connectivity: ConnectivityMode;
  autoExpand: boolean;
  autoUpdate: boolean;
  syncQueue: QueuedSyncItem[];
  isSyncing: boolean;
  profiles: HardwareProfile[];
  activeProfileId: string;
  onToggleStart: () => void;
  onToggleQuick: () => void;
  onCloseOverlays: () => void;
  onOpenWindow: (id: NavSection) => void;
  onOpenExport: () => void;
  onToggleDark: () => void;
  onSetConnectivity: (mode: ConnectivityMode) => void;
  onToggleAutoExpand: () => void;
  onToggleAutoUpdate: () => void;
  onFlushQueue: () => void;
  onSelectProfile: (id: string) => void;
  onOpenFirstBoot?: () => void;
  onOpenTour?: () => void;
  voiceOpen?: boolean;
  onToggleVoice?: () => void;
  keypadOpen?: boolean;
  onToggleKeypad?: () => void;
  inputMode?: InputMode;
  detectedTouch?: boolean;
  onSetInputMode?: (mode: InputMode) => void;
  onOpenWallpaper?: () => void;
  onOpenPalette?: () => void;
  onShowDesktop?: () => void;
  notifications?: ToastMessage[];
  onClearNotifications?: () => void;
  shellStyle?: ShellStyle;
  onSetShellStyle?: (style: ShellStyle) => void;
}

const APP_ITEMS: Array<{ id: NavSection; label: string; desc: string; icon: typeof Cpu }> = [
  { id: 'overview', label: 'System', desc: 'Seed & adaptive overview', icon: SlidersHorizontal },
  { id: 'hardware', label: 'Device Manager', desc: 'Silicon & driver matrix', icon: Cpu },
  { id: 'evolution', label: 'Eva', desc: 'Adaptive AI evolution', icon: Sparkles },
  { id: 'browser', label: 'Browser', desc: 'Private sandboxed web', icon: Globe },
  { id: 'compat', label: 'Apps', desc: 'Linux, Windows, Android & Web', icon: Layers },
  { id: 'optimizer', label: 'Eva Update', desc: 'OS, GPU, CPU & firmware', icon: RefreshCw },
  { id: 'miner', label: 'Eva Miner', desc: 'ESP32 & Bitaxe BTC fleet', icon: Pickaxe },
  { id: 'console', label: 'Terminal', desc: 'Eva OS shell', icon: Terminal },
];

export function StrataWindowLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="2" y="2" width="9.2" height="9.2" rx="1.6" fill="#0078D4" />
      <rect x="12.8" y="2" width="9.2" height="9.2" rx="1.6" fill="#2899F5" />
      <rect x="2" y="12.8" width="9.2" height="9.2" rx="1.6" fill="#1884DF" />
      <rect x="12.8" y="12.8" width="9.2" height="9.2" rx="1.6" fill="#4BB2FF" />
    </svg>
  );
}

export function TaskbarAndOverlays({
  windows,
  activeWindowId,
  startOpen,
  quickOpen,
  darkMode,
  connectivity,
  autoExpand,
  autoUpdate,
  syncQueue,
  isSyncing,
  profiles,
  activeProfileId,
  onToggleStart,
  onToggleQuick,
  onCloseOverlays,
  onOpenWindow,
  onOpenExport,
  onToggleDark,
  onSetConnectivity,
  onToggleAutoExpand,
  onToggleAutoUpdate,
  onFlushQueue,
  onSelectProfile,
  onOpenFirstBoot,
  onOpenTour,
  voiceOpen,
  onToggleVoice,
  keypadOpen,
  onToggleKeypad,
  inputMode = 'auto',
  detectedTouch = false,
  onSetInputMode,
  onOpenWallpaper,
  onOpenPalette,
  onShowDesktop,
  notifications = [],
  onClearNotifications,
  shellStyle = 'win11',
  onSetShellStyle,
}: TaskbarAndOverlaysProps) {
  const { t, lang } = useI18n();
  const [search, setSearch] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const startBtnRef = useRef<HTMLButtonElement | null>(null);
  const quickBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!startOpen && !quickOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const returnTo = startOpen ? startBtnRef.current : quickBtnRef.current;
      onCloseOverlays();
      window.setTimeout(() => returnTo?.focus(), 0);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startOpen, quickOpen, onCloseOverlays]);

  const timeStr = now.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  const dateStr = now.toLocaleDateString(lang, { month: 'numeric', day: 'numeric', year: 'numeric' });

  const localizedApps = APP_ITEMS.map((item) => {
    const labelMap: Record<NavSection, string> = {
      overview: t.apps.overview,
      hardware: t.apps.hardware,
      evolution: t.apps.evolution,
      browser: t.apps.browser,
      compat: t.apps.compat,
      optimizer: t.apps.optimizer,
      miner: t.apps.miner,
      console: t.apps.console,
    };
    const descMap: Record<NavSection, string> = {
      overview: t.apps.overviewDesc,
      hardware: t.apps.hardwareDesc,
      evolution: t.apps.evolutionDesc,
      browser: t.apps.browserDesc,
      compat: t.apps.compatDesc,
      optimizer: t.apps.optimizerDesc,
      miner: t.apps.minerDesc,
      console: t.apps.consoleDesc,
    };
    return { ...item, label: labelMap[item.id], desc: descMap[item.id] };
  });

  const filteredApps = localizedApps.filter(
    (app) =>
      app.label.toLowerCase().includes(search.toLowerCase()) ||
      app.desc.toLowerCase().includes(search.toLowerCase())
  );

  const ConnectivityIcon =
    connectivity === 'online' ? Wifi : connectivity === 'metered' ? Radio : WifiOff;
  const connectivityLabel =
    connectivity === 'online'
      ? t.common.online
      : connectivity === 'metered'
        ? t.common.metered
        : t.common.offline;

  return (
    <>
      {/* Backdrop catcher when flyouts are open */}
      {(startOpen || quickOpen) && (
        <div
          className="fixed inset-0 z-[900]"
          onClick={onCloseOverlays}
          aria-hidden="true"
        />
      )}

      {/* Start Menu / App Launcher (centered on Win11/macOS, far-left on Win10) */}
      {startOpen && (
        <div
          role="dialog"
          aria-label="Start Menu"
          className={`mica-window fixed z-[920] w-[min(560px,calc(100vw-20px))] border border-slate-300/80 dark:border-slate-700/80 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.34)] dark:shadow-[0_28px_72px_-12px_rgba(0,0,0,0.72)] overflow-hidden ${
            shellStyle === 'win10'
              ? 'left-0 sm:left-2 bottom-[48px] rounded-[2px]'
              : shellStyle === 'macos'
                ? 'left-1/2 -translate-x-1/2 top-10 max-h-[calc(100vh-116px)] overflow-y-auto rounded-[16px]'
                : 'left-1/2 -translate-x-1/2 bottom-[60px] rounded-[12px]'
          }`}
        >
          <div className="p-5 pb-4 space-y-5">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.startMenu.searchPlaceholder}
                className="w-full h-9 pl-10 pr-3 rounded-full text-sm bg-white/85 dark:bg-[#0E141E]/90 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0067C0]/40"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {t.startMenu.pinnedApps}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onOpenExport();
                    onCloseOverlays();
                  }}
                  className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
                >
                  {t.startMenu.deployIso}
                </button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {filteredApps.map((app) => {
                  const Icon = app.icon;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        onOpenWindow(app.id);
                        onCloseOverlays();
                      }}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700/50 transition-colors text-center"
                    >
                      <span className="w-9 h-9 rounded-lg bg-white/90 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-[#0067C0] dark:text-[#60A5FA]">
                        <Icon className="w-4.5 h-4.5" strokeWidth={1.8} />
                      </span>
                      <span className="text-[11px] font-medium text-slate-800 dark:text-slate-200 leading-tight line-clamp-1">
                        {app.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2 px-1">
                {t.startMenu.detectedTargets}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {profiles.slice(0, 6).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectProfile(p.id);
                      onOpenWindow('hardware');
                      onCloseOverlays();
                    }}
                    className={`flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors ${
                      p.id === activeProfileId
                        ? 'bg-[#0067C0]/10 dark:bg-[#3B82F6]/15'
                        : 'hover:bg-slate-200/60 dark:hover:bg-slate-700/40'
                    }`}
                  >
                    <HardDrive className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {p.arch} · {p.ramGB} GB RAM
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="px-5 py-3 bg-slate-200/50 dark:bg-[#0D131C]/70 border-t border-slate-300/60 dark:border-slate-700/60 flex items-center justify-between gap-4">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
              Eva OS · {connectivityLabel}
            </span>
            <button
              type="button"
              onClick={onToggleDark}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-300/50 dark:hover:bg-slate-700/60 transition-colors whitespace-nowrap shrink-0"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {darkMode ? t.common.lightMode : t.common.darkMode}
            </button>
          </div>
        </div>
      )}

      {/* Quick Settings Flyout (drops from top menu bar on macOS, bottom tray otherwise) */}
      {quickOpen && (
        <div
          role="dialog"
          aria-label="Quick Settings"
          className={`mica-window fixed right-3 z-[920] w-[min(352px,calc(100vw-24px))] max-h-[calc(100vh-80px)] overflow-y-auto border border-slate-300/80 dark:border-slate-700/80 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_28px_72px_-12px_rgba(0,0,0,0.72)] ${
            shellStyle === 'macos'
              ? 'top-9 rounded-[14px]'
              : shellStyle === 'win10'
                ? 'bottom-[48px] rounded-[2px]'
                : 'bottom-[60px] rounded-[12px]'
          }`}
        >
          <div className="p-4 space-y-4">
            <div>
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                {t.quickSettings.title}
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { mode: 'online', label: t.common.internet, icon: Wifi },
                    { mode: 'metered', label: t.common.metered, icon: Radio },
                    { mode: 'offline', label: t.common.offline, icon: WifiOff },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = connectivity === item.mode;
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      onClick={() => onSetConnectivity(item.mode)}
                      className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-xs font-medium transition-colors capitalize ${
                        active
                          ? 'bg-[#0067C0] dark:bg-[#2563EB] text-white border-[#0067C0] dark:border-[#2563EB]'
                          : 'bg-white/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-300/70 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                {connectivity === 'online'
                  ? t.quickSettings.onlineHint
                  : connectivity === 'metered'
                    ? t.quickSettings.meteredHint
                    : t.quickSettings.offlineHint}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-700/70">
              <button
                type="button"
                onClick={onToggleAutoExpand}
                className={`py-2.5 px-3 rounded-lg border text-left transition-colors ${
                  autoExpand
                    ? 'bg-[#0067C0]/12 dark:bg-[#3B82F6]/20 border-[#0067C0]/40 dark:border-[#60A5FA]/40 text-slate-900 dark:text-slate-100'
                    : 'bg-white/60 dark:bg-slate-800/50 border-slate-300/70 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <div className="text-xs font-medium">{t.quickSettings.autoExpand}</div>
                <div className="text-[11px] opacity-80">
                  {autoExpand ? t.quickSettings.onReconnect : t.quickSettings.manualOnly}
                </div>
              </button>
              <button
                type="button"
                onClick={onToggleAutoUpdate}
                className={`py-2.5 px-3 rounded-lg border text-left transition-colors ${
                  autoUpdate
                    ? 'bg-[#0067C0]/12 dark:bg-[#3B82F6]/20 border-[#0067C0]/40 dark:border-[#60A5FA]/40 text-slate-900 dark:text-slate-100'
                    : 'bg-white/60 dark:bg-slate-800/50 border-slate-300/70 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <div className="text-xs font-medium">{t.quickSettings.selfUpdate}</div>
                <div className="text-[11px] opacity-80">
                  {autoUpdate ? t.quickSettings.enabled : t.quickSettings.paused}
                </div>
              </button>
            </div>

            {onSetInputMode && (
              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Input mode (Mouse / Touch)
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Detected: {detectedTouch ? 'Touchscreen' : 'Mouse'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Auto', icon: SlidersHorizontal },
                      { id: 'mouse', label: 'Mouse', icon: Mouse },
                      { id: 'touch', label: 'Touch', icon: Hand },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = inputMode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSetInputMode(item.id)}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[#0067C0] dark:bg-[#2563EB] text-white border-[#0067C0] dark:border-[#2563EB]'
                            : 'bg-white/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-300/70 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {onSetShellStyle && (
              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <LayoutGrid className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA]" />
                  <span>UI Style</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {SHELL_STYLE_OPTIONS.map((opt) => {
                    const active = shellStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSetShellStyle(opt.id)}
                        title={opt.description}
                        className={`py-2 px-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors ${
                          active
                            ? opt.id === 'gaming'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-[#0067C0] dark:bg-[#2563EB] text-white border-[#0067C0] dark:border-[#2563EB]'
                            : 'bg-white/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-300/70 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
              <LanguageSelector />
              {onOpenWallpaper && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseOverlays();
                    onOpenWallpaper();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700 bg-white/75 dark:bg-slate-800/75 hover:bg-white dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA]" />
                  <span>Wallpaper</span>
                </button>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400">{t.quickSettings.queuedTasks}</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {syncQueue.length}
                </span>
              </div>
              {syncQueue.length > 0 && (
                <button
                  type="button"
                  disabled={connectivity === 'offline' || isSyncing}
                  onClick={onFlushQueue}
                  className="w-full py-2 px-3 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors"
                >
                  {isSyncing
                    ? t.common.syncing
                    : connectivity === 'offline'
                      ? t.quickSettings.waitingData
                      : `${t.common.syncNow} (${syncQueue.length})`}
                </button>
              )}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const { count } = exportEvaSettingsBackup();
                    setBackupNotice(`Exported ${count} setting(s).`);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-slate-300/80 dark:border-slate-700 bg-white/75 dark:bg-slate-800/75 hover:bg-white dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <Download className="w-3 h-3" />
                  <span>Backup</span>
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-slate-300/80 dark:border-slate-700 bg-white/75 dark:bg-slate-800/75 hover:bg-white dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <Upload className="w-3 h-3" />
                  <span>Restore</span>
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    const res = await importEvaSettingsBackup(file);
                    if (res.error) {
                      setBackupNotice(res.error);
                    } else {
                      setBackupNotice(`Restored ${res.restoredCount} setting(s). Reloading...`);
                      window.setTimeout(() => window.location.reload(), 650);
                    }
                  }}
                />
              </div>
              {backupNotice && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">{backupNotice}</p>
              )}
              <PWAInstallButton />
              {notifications.length > 0 && (
                <div className="pt-2 border-t border-slate-300/60 dark:border-slate-700/60 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Recent Activity ({notifications.length})
                    </span>
                    {onClearNotifications && (
                      <button
                        type="button"
                        onClick={onClearNotifications}
                        className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                    {notifications.slice(0, 5).map((note) => (
                      <div
                        key={note.id}
                        className="rounded-md bg-white/60 dark:bg-slate-900/50 px-2 py-1 text-[10px] leading-snug"
                      >
                        <div className="font-medium text-slate-800 dark:text-slate-100 truncate">
                          {note.title}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 truncate">
                          {note.body}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="px-4 py-2.5 bg-slate-200/50 dark:bg-[#0D131C]/70 border-t border-slate-300/60 dark:border-slate-700/60 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleDark}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:underline"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {darkMode ? t.common.light : t.common.dark}
            </button>
            <div className="flex items-center gap-3">
              {onOpenTour && (
                <button
                  type="button"
                  onClick={onOpenTour}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
                >
                  {t.quickSettings.tour}
                </button>
              )}
              {onOpenFirstBoot && (
                <button
                  type="button"
                  onClick={onOpenFirstBoot}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
                >
                  {t.quickSettings.firstBoot}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation adapted per UI Style */}
      {shellStyle === 'macos' ? (
        <footer
          aria-label="Application Dock"
          className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-[910] w-fit max-w-[calc(100vw-16px)] px-2.5 py-1.5 rounded-2xl bg-white/60 dark:bg-[#111827]/68 backdrop-blur-2xl border border-white/60 dark:border-white/15 shadow-[0_18px_42px_-12px_rgba(15,23,42,0.35)] dark:shadow-[0_22px_50px_-10px_rgba(0,0,0,0.75)] select-none"
        >
          <nav
            aria-label="Dock applications"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            <button
              ref={startBtnRef}
              type="button"
              onClick={onToggleStart}
              aria-label="Launchpad"
              title="Launchpad"
              className="group relative w-11 h-11 shrink-0 rounded-xl bg-white/85 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 shadow-xs flex items-center justify-center hover:-translate-y-1.5 hover:scale-110 transition-transform duration-150"
            >
              <LayoutGrid className="w-5 h-5 text-[#0067C0] dark:text-[#60A5FA]" />
            </button>

            <span className="w-px h-7 bg-slate-400/40 dark:bg-slate-500/40 shrink-0 mx-0.5" aria-hidden="true" />

            {APP_ITEMS.map((item) => {
              const Icon = item.icon;
              const win = windows.find((w) => w.id === item.id);
              const isOpen = Boolean(win?.isOpen);
              const isActive = activeWindowId === item.id && !win?.isMinimized;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenWindow(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  className={`relative w-11 h-11 shrink-0 rounded-xl border shadow-xs flex items-center justify-center hover:-translate-y-1.5 hover:scale-110 transition-all duration-150 ${
                    isActive
                      ? 'bg-[#0067C0] dark:bg-[#2563EB] text-white border-[#0067C0]/60'
                      : 'bg-white/85 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700/80'
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={1.85} />
                  {isOpen && (
                    <span
                      className={`absolute -bottom-1 w-1.5 h-1.5 rounded-full ${
                        isActive ? 'bg-slate-900 dark:bg-white' : 'bg-slate-500 dark:bg-slate-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </footer>
      ) : shellStyle === 'gaming' ? (
        <footer
          aria-label="Gaming Pass bar"
          className="fixed inset-x-0 bottom-0 h-[52px] z-[910] bg-[#0B1210]/95 backdrop-blur-xl border-t border-emerald-500/25 px-3 flex items-center justify-between gap-2 select-none text-slate-100"
        >
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                if (onShowDesktop) onShowDesktop();
              }}
              className="h-9 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Gamepad2 className="w-4 h-4" />
              <span>Library</span>
            </button>

            {windows
              .filter((w) => w.isOpen)
              .map((win) => {
                const meta = APP_ITEMS.find((a) => a.id === win.id);
                if (!meta) return null;
                const Icon = meta.icon;
                const isActive = activeWindowId === win.id && !win.isMinimized;
                return (
                  <button
                    key={win.id}
                    type="button"
                    onClick={() => onOpenWindow(win.id)}
                    className={`h-9 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-white/8 text-slate-300 hover:bg-white/15 border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{meta.label}</span>
                  </button>
                );
              })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenPalette && (
              <button
                type="button"
                onClick={onOpenPalette}
                aria-label="Quick Launcher (Ctrl+K)"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10 transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>
            )}
            {onToggleVoice && (
              <button
                type="button"
                onClick={onToggleVoice}
                aria-label="Eva Voice Commands"
                className={`h-9 w-9 rounded-lg flex items-center justify-center transition-colors ${
                  voiceOpen ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
            <button
              ref={quickBtnRef}
              type="button"
              onClick={onToggleQuick}
              aria-label="Quick Settings & Switch UI"
              className={`h-9 px-2.5 rounded-lg flex items-center gap-2 text-xs font-medium whitespace-nowrap transition-colors ${
                quickOpen
                  ? 'bg-emerald-500/25 text-emerald-200'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <ConnectivityIcon className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline tabular-nums">{timeStr}</span>
            </button>
          </div>
        </footer>
      ) : shellStyle === 'win10' ? (
        <footer className="fixed inset-x-0 bottom-0 h-[44px] z-[910] bg-slate-100/95 dark:bg-[#101620]/96 backdrop-blur-md border-t border-slate-300/80 dark:border-slate-700/80 flex items-center justify-between gap-2 select-none">
          {/* Left-anchored Windows 10 Start + Search + Running/Pinned Apps */}
          <nav
            aria-label="Taskbar applications"
            className="flex items-center flex-1 min-w-0 h-full overflow-x-auto no-scrollbar"
          >
            <button
              ref={startBtnRef}
              type="button"
              onClick={onToggleStart}
              aria-label="Start Menu"
              title="Start"
              className={`w-12 h-full shrink-0 flex items-center justify-center transition-colors ${
                startOpen
                  ? 'bg-slate-300/80 dark:bg-slate-700/80'
                  : 'hover:bg-slate-200/85 dark:hover:bg-slate-800'
              }`}
            >
              <StrataWindowLogo className="w-4.5 h-4.5" />
            </button>

            {onOpenPalette && (
              <button
                type="button"
                onClick={onOpenPalette}
                aria-label="Type here to search"
                className="hidden md:flex items-center gap-2 h-full w-48 px-3 bg-white dark:bg-[#1B2432] border-x border-slate-300/80 dark:border-slate-700/80 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#222D3F] shrink-0 whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Type here to search</span>
              </button>
            )}

            {APP_ITEMS.map((item) => {
              const Icon = item.icon;
              const win = windows.find((w) => w.id === item.id);
              const isOpen = Boolean(win?.isOpen);
              const isActive = activeWindowId === item.id && !win?.isMinimized;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenWindow(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  className={`eva-taskbar-btn relative w-12 h-full shrink-0 flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-slate-200/95 dark:bg-slate-700/80 text-[#0067C0] dark:text-[#60A5FA]'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/75 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.85} />
                  {isOpen && (
                    <span
                      className={`absolute bottom-0 inset-x-1 h-[2px] ${
                        isActive ? 'bg-[#0067C0] dark:bg-[#60A5FA]' : 'bg-slate-400 dark:bg-slate-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Flat System Tray */}
          <div className="flex items-center h-full shrink-0">
            {onToggleVoice && (
              <button
                type="button"
                onClick={onToggleVoice}
                aria-label="Eva Voice Commands"
                className={`h-full w-9 flex items-center justify-center transition-colors ${
                  voiceOpen ? 'bg-[#0067C0] text-white' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
            {onToggleKeypad && (
              <button
                type="button"
                onClick={onToggleKeypad}
                aria-label="Built-in Keypad"
                className={`h-full w-9 flex items-center justify-center transition-colors ${
                  keypadOpen ? 'bg-[#0067C0] text-white' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800'
                }`}
              >
                <Keyboard className="w-4 h-4" />
              </button>
            )}
            <button
              ref={quickBtnRef}
              type="button"
              onClick={onToggleQuick}
              aria-label={`Quick settings, network: ${connectivityLabel}`}
              className={`h-full px-2.5 flex items-center gap-2 text-slate-800 dark:text-slate-200 transition-colors ${
                quickOpen ? 'bg-slate-300/70 dark:bg-slate-700/70' : 'hover:bg-slate-200/80 dark:hover:bg-slate-800'
              }`}
            >
              <ConnectivityIcon className="w-4 h-4" />
              <span className="flex flex-col items-end justify-center leading-tight">
                <span className="text-[11px] font-medium tabular-nums">{timeStr}</span>
                <span className="hidden sm:block text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {dateStr}
                </span>
              </span>
            </button>
            {onShowDesktop && (
              <button
                type="button"
                onClick={onShowDesktop}
                aria-label="Show desktop"
                title="Show desktop"
                className="hidden sm:block w-1.5 h-full border-l border-slate-300/90 dark:border-slate-700 hover:bg-slate-300/70 dark:hover:bg-slate-700 transition-colors shrink-0"
              />
            )}
          </div>
        </footer>
      ) : (
        /* Centered Windows 11-style Taskbar */
        <footer className="mica-bar fixed inset-x-0 bottom-0 h-[50px] z-[910] border-t border-slate-300/70 dark:border-slate-700/60 px-3 flex items-center justify-between gap-2 select-none">
          {/* Left balance / minimal host indicator */}
          <div className="hidden md:flex items-center gap-2 min-w-[140px]">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300 px-2 py-1.5 whitespace-nowrap shrink-0">
              Eva OS
            </span>
          </div>

          {/* Center Dock Icons (scrollable on compact phones so icons never clip) */}
          <nav
            aria-label="Taskbar applications"
            className="flex items-center justify-start sm:justify-center gap-1 flex-1 min-w-0 overflow-x-auto no-scrollbar"
          >
            <button
              ref={startBtnRef}
              type="button"
              onClick={onToggleStart}
              aria-label="Start Menu"
              title="Start"
              className={`w-10 h-10 shrink-0 rounded-lg flex items-center justify-center transition-all duration-150 ${
                startOpen
                  ? 'bg-slate-300/70 dark:bg-slate-700/70 scale-95'
                  : 'hover:bg-slate-200/80 dark:hover:bg-slate-700/50'
              }`}
            >
              <StrataWindowLogo className="w-5 h-5" />
            </button>

            {APP_ITEMS.map((item) => {
              const Icon = item.icon;
              const win = windows.find((w) => w.id === item.id);
              const isOpen = Boolean(win?.isOpen);
              const isActive = activeWindowId === item.id && !win?.isMinimized;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenWindow(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  className={`eva-taskbar-btn relative w-10 h-10 shrink-0 rounded-lg flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-white/80 dark:bg-slate-700/70 text-[#0067C0] dark:text-[#60A5FA]'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/50'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.85} />
                  {isOpen && (
                    <span
                      className={`absolute bottom-1 h-[3px] rounded-full transition-all ${
                        isActive
                          ? 'w-4 bg-[#0067C0] dark:bg-[#60A5FA]'
                          : 'w-1.5 bg-slate-400 dark:bg-slate-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}

            {onOpenPalette && (
              <button
                type="button"
                onClick={onOpenPalette}
                aria-label="Quick Launcher (Ctrl+K)"
                title="Quick Launcher (Ctrl+K)"
                className="w-10 h-10 shrink-0 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/50 transition-colors"
              >
                <Search className="w-[17px] h-[17px]" strokeWidth={1.85} />
              </button>
            )}
            {onToggleVoice && (
              <button
                type="button"
                onClick={onToggleVoice}
                aria-label="Eva Voice Commands"
                title="Eva Voice Commands"
                className={`w-10 h-10 shrink-0 rounded-lg flex items-center justify-center transition-colors ${
                  voiceOpen
                    ? 'bg-[#0067C0] text-white dark:bg-[#2563EB]'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/50'
                }`}
              >
                <Mic className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </button>
            )}
          </nav>

          {/* Right System Tray */}
          <div className="flex items-center justify-end gap-1 shrink-0 md:min-w-[140px]">
            {onToggleKeypad && (
              <button
                type="button"
                onClick={onToggleKeypad}
                aria-label="Built-in Keypad"
                title="Built-in Keypad (Numpad & Keyboard)"
                className={`h-9 w-9 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                  keypadOpen
                    ? 'bg-[#0067C0] text-white dark:bg-[#2563EB]'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700/50'
                }`}
              >
                <Keyboard className="w-4 h-4" />
              </button>
            )}
            <button
              ref={quickBtnRef}
              type="button"
              onClick={onToggleQuick}
              aria-label={`Quick settings, network: ${connectivityLabel}`}
              title={`Quick Settings · Network: ${connectivityLabel}`}
              className={`h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-slate-800 dark:text-slate-200 transition-colors shrink-0 ${
                quickOpen
                  ? 'bg-slate-300/70 dark:bg-slate-700/70 text-slate-950 dark:text-white'
                  : 'hover:bg-slate-200/80 dark:hover:bg-slate-700/50'
              }`}
            >
              <span className="flex items-center gap-1">
                <ConnectivityIcon className="w-4 h-4" />
                {syncQueue.length > 0 && (
                  <span className="font-mono text-[11px] tabular-nums">{syncQueue.length}</span>
                )}
              </span>
              <span className="flex flex-col items-end justify-center leading-tight">
                <span className="text-[11px] font-medium tabular-nums">{timeStr}</span>
                <span className="hidden sm:block text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {dateStr}
                </span>
              </span>
            </button>
            {onShowDesktop && (
              <button
                type="button"
                onClick={onShowDesktop}
                aria-label="Show desktop"
                title="Show desktop (Minimize all)"
                className="hidden sm:block w-1.5 h-8 ml-1 rounded-sm border-l border-slate-300/80 dark:border-slate-700/80 hover:bg-slate-300/70 dark:hover:bg-slate-700/70 transition-colors shrink-0"
              />
            )}
          </div>
        </footer>
      )}
    </>
  );
}
