import { useEffect, useState } from 'react';
import {
  Check,
  Keyboard,
  Mic,
  Radio,
  Search,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  SHELL_STYLE_OPTIONS,
  type ConnectivityMode,
  type ShellStyle,
} from '../types.ts';
import { useI18n } from '../i18n/index.tsx';

interface MacMenuBarProps {
  activeAppLabel: string;
  connectivity: ConnectivityMode;
  darkMode: boolean;
  shellStyle: ShellStyle;
  syncQueueCount: number;
  quickOpen: boolean;
  voiceOpen: boolean;
  keypadOpen: boolean;
  onToggleLauncher: () => void;
  onToggleQuick: () => void;
  onOpenPalette: () => void;
  onToggleVoice: () => void;
  onToggleKeypad: () => void;
  onOpenDeploy: (tab?: 'iso' | 'recovery') => void;
  onTileWindows: () => void;
  onShowDesktop: () => void;
  onOpenWallpaper: () => void;
  onToggleDark: () => void;
  onSetShellStyle: (style: ShellStyle) => void;
}

type OpenMenu = 'file' | 'window' | 'view' | null;

export function MacMenuBar({
  activeAppLabel,
  connectivity,
  darkMode,
  shellStyle,
  syncQueueCount,
  quickOpen,
  voiceOpen,
  keypadOpen,
  onToggleLauncher,
  onToggleQuick,
  onOpenPalette,
  onToggleVoice,
  onToggleKeypad,
  onOpenDeploy,
  onTileWindows,
  onShowDesktop,
  onOpenWallpaper,
  onToggleDark,
  onSetShellStyle,
}: MacMenuBarProps) {
  const { lang } = useI18n();
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    const onClick = () => setOpenMenu(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onClick);
    };
  }, [openMenu]);

  const timeStr = now.toLocaleTimeString(lang, {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

  const ConnectivityIcon =
    connectivity === 'online' ? Wifi : connectivity === 'metered' ? Radio : WifiOff;

  const menuItemClass =
    'w-full px-3 py-1.5 text-left text-xs rounded-md flex items-center justify-between gap-4 text-slate-800 dark:text-slate-100 hover:bg-[#0067C0] hover:text-white transition-colors whitespace-nowrap';

  return (
    <header
      aria-label="Menu bar"
      className="fixed inset-x-0 top-0 h-7 z-[915] px-2.5 flex items-center justify-between gap-2 bg-white/75 dark:bg-[#0E141E]/78 backdrop-blur-xl border-b border-slate-300/60 dark:border-slate-700/60 select-none text-xs"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Left: Eva logo + Active app + Menus */}
      <div className="flex items-center gap-0.5 min-w-0">
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            onToggleLauncher();
          }}
          aria-label="Eva Menu"
          className="h-5 px-2 rounded-md flex items-center gap-1 text-slate-900 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-700/70 transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA]" />
        </button>

        <span className="h-5 px-2 flex items-center font-semibold text-slate-950 dark:text-white truncate max-w-[140px]">
          {activeAppLabel}
        </span>

        {/* File Menu */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
            className={`h-5 px-2 rounded-md text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors ${
              openMenu === 'file'
                ? 'bg-slate-300/80 dark:bg-slate-700/80'
                : 'hover:bg-slate-200/70 dark:hover:bg-slate-700/60'
            }`}
          >
            File
          </button>
          {openMenu === 'file' && (
            <div className="mica-window absolute left-0 top-6 w-52 p-1 rounded-xl border border-slate-300/80 dark:border-slate-700/80 shadow-xl z-[960]">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenDeploy('iso');
                }}
                className={menuItemClass}
              >
                <span>Deploy / Build USB ISO...</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenDeploy('recovery');
                }}
                className={menuItemClass}
              >
                <span>USB Repair &amp; Recovery...</span>
              </button>
              <div className="my-1 border-t border-slate-200/80 dark:border-slate-700/70" />
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenPalette();
                }}
                className={menuItemClass}
              >
                <span>Quick Launcher</span>
                <span className="opacity-65 text-[10px]">&#8984;K</span>
              </button>
            </div>
          )}
        </div>

        {/* Window Menu */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'window' ? null : 'window'))}
            className={`h-5 px-2 rounded-md text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors ${
              openMenu === 'window'
                ? 'bg-slate-300/80 dark:bg-slate-700/80'
                : 'hover:bg-slate-200/70 dark:hover:bg-slate-700/60'
            }`}
          >
            Window
          </button>
          {openMenu === 'window' && (
            <div className="mica-window absolute left-0 top-6 w-48 p-1 rounded-xl border border-slate-300/80 dark:border-slate-700/80 shadow-xl z-[960]">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onTileWindows();
                }}
                className={menuItemClass}
              >
                <span>Tile Side-by-Side</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onShowDesktop();
                }}
                className={menuItemClass}
              >
                <span>Minimize All Windows</span>
              </button>
            </div>
          )}
        </div>

        {/* View / UI Style Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'view' ? null : 'view'))}
            className={`h-5 px-2 rounded-md text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors ${
              openMenu === 'view'
                ? 'bg-slate-300/80 dark:bg-slate-700/80'
                : 'hover:bg-slate-200/70 dark:hover:bg-slate-700/60'
            }`}
          >
            View
          </button>
          {openMenu === 'view' && (
            <div className="mica-window absolute left-0 top-6 w-52 p-1 rounded-xl border border-slate-300/80 dark:border-slate-700/80 shadow-xl z-[960]">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                UI Style
              </div>
              {SHELL_STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onSetShellStyle(opt.id);
                  }}
                  className={menuItemClass}
                >
                  <span>{opt.label}</span>
                  {shellStyle === opt.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              ))}
              <div className="my-1 border-t border-slate-200/80 dark:border-slate-700/70" />
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onToggleDark();
                }}
                className={menuItemClass}
              >
                <span>{darkMode ? 'Light Appearance' : 'Dark Appearance'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenWallpaper();
                }}
                className={menuItemClass}
              >
                <span>Change Wallpaper...</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right Status Tray */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onOpenPalette}
          aria-label="Spotlight Search"
          title="Quick Launcher (Ctrl+K)"
          className="h-5 w-6 rounded flex items-center justify-center text-slate-800 dark:text-slate-200 hover:bg-slate-200/75 dark:hover:bg-slate-700/60 transition-colors"
        >
          <Search className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleVoice}
          aria-label="Eva Voice"
          title="Eva Voice Commands"
          className={`h-5 w-6 rounded flex items-center justify-center transition-colors ${
            voiceOpen
              ? 'bg-[#0067C0] text-white'
              : 'text-slate-800 dark:text-slate-200 hover:bg-slate-200/75 dark:hover:bg-slate-700/60'
          }`}
        >
          <Mic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleKeypad}
          aria-label="Built-in Keypad"
          title="Built-in Keypad"
          className={`hidden sm:flex h-5 w-6 rounded items-center justify-center transition-colors ${
            keypadOpen
              ? 'bg-[#0067C0] text-white'
              : 'text-slate-800 dark:text-slate-200 hover:bg-slate-200/75 dark:hover:bg-slate-700/60'
          }`}
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            onToggleQuick();
          }}
          aria-label="Control Center & Quick Settings"
          title="Control Center"
          className={`h-5 px-2 rounded flex items-center gap-1.5 text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
            quickOpen
              ? 'bg-slate-300/80 dark:bg-slate-700/80'
              : 'hover:bg-slate-200/75 dark:hover:bg-slate-700/60'
          }`}
        >
          <ConnectivityIcon className="w-3.5 h-3.5" />
          {syncQueueCount > 0 && (
            <span className="font-mono text-[10px] tabular-nums">{syncQueueCount}</span>
          )}
          <span className="text-[11px] font-medium tabular-nums">{timeStr}</span>
        </button>
      </div>
    </header>
  );
}
