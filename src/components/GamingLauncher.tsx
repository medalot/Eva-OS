import { useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  Download,
  Gamepad2,
  Globe,
  Layers,
  LayoutGrid,
  Monitor,
  Pickaxe,
  Play,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type { ConnectivityMode, HardwareProfile, NavSection, ShellStyle } from '../types.ts';
import { SHELL_STYLE_OPTIONS } from '../types.ts';
import { useI18n } from '../i18n/index.tsx';

import heroArtwork from '../assets/images/eva_desktop_dark_1797830075655.webp';
import handheldArtwork from '../assets/images/hw_pc_handheld_1797917675916.webp';
import switchArtwork from '../assets/images/hw_switch_handheld_1797917675644.webp';
import tvStreamArtwork from '../assets/images/hw_tv_box_1797917676993.webp';
import gpuServerArtwork from '../assets/images/hw_gpu_server_1797826573077.webp';
import minerArtwork from '../assets/images/hw_esp32_miner_1797918808050.webp';
import sbcArtwork from '../assets/images/eva_sbc_desktop_1797830078712.webp';
import edgeBoxArtwork from '../assets/images/hw_edge_box_1797826570853.webp';
import deployUsbArtwork from '../assets/images/deploy_onthego_1797919688308.webp';
import recoveryArtwork from '../assets/images/deploy_seedling_1797919689277.webp';
import hudArtwork from '../assets/images/deploy_hud_1797919689414.webp';

type CategoryFilter = 'all' | 'apps' | 'devices' | 'recovery';

interface GamingTile {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<CategoryFilter, 'all'>;
  meta: string;
  image: string;
  icon: typeof Cpu;
  action: () => void;
}

interface GamingLauncherProps {
  activeProfile: HardwareProfile;
  connectivity: ConnectivityMode;
  shellStyle: ShellStyle;
  onOpenWindow: (id: NavSection) => void;
  onOpenDeploy: (tab?: 'iso' | 'recovery') => void;
  onOpenHud: () => void;
  onOpenPalette: () => void;
  onSetShellStyle: (style: ShellStyle) => void;
}

export function GamingLauncher({
  activeProfile,
  connectivity,
  shellStyle,
  onOpenWindow,
  onOpenDeploy,
  onOpenHud,
  onOpenPalette,
  onSetShellStyle,
}: GamingLauncherProps) {
  const { lang } = useI18n();
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [uiMenuOpen, setUiMenuOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const tiles = useMemo<GamingTile[]>(
    () => [
      {
        id: 'compat',
        title: 'Game & App Library',
        subtitle: 'Proton, Winlator, Android APK & Web Apps',
        category: 'apps',
        meta: '4 runtimes',
        image: handheldArtwork,
        icon: Layers,
        action: () => onOpenWindow('compat'),
      },
      {
        id: 'browser',
        title: 'Cloud Stream Browser',
        subtitle: 'Private HTTPS sandbox for cloud gaming & web',
        category: 'apps',
        meta: 'Sandboxed',
        image: tvStreamArtwork,
        icon: Globe,
        action: () => onOpenWindow('browser'),
      },
      {
        id: 'evolution',
        title: 'Eva AI Copilot',
        subtitle: 'Adaptive tuning & hardware intelligence',
        category: 'apps',
        meta: 'On-device + Cloud',
        image: sbcArtwork,
        icon: Sparkles,
        action: () => onOpenWindow('evolution'),
      },
      {
        id: 'hardware',
        title: 'Device Manager',
        subtitle: `${activeProfile.name} silicon & native drivers`,
        category: 'devices',
        meta: `${activeProfile.cpuCores}C · ${activeProfile.ramGB} GB`,
        image: switchArtwork,
        icon: Cpu,
        action: () => onOpenWindow('hardware'),
      },
      {
        id: 'optimizer',
        title: 'Eva Update',
        subtitle: 'Atomic OS slots, GPU & firmware updates',
        category: 'devices',
        meta: 'A/B Verified',
        image: gpuServerArtwork,
        icon: RefreshCw,
        action: () => onOpenWindow('optimizer'),
      },
      {
        id: 'miner',
        title: 'Eva Miner Fleet',
        subtitle: 'ESP32 & Bitaxe Stratum node monitor',
        category: 'devices',
        meta: 'Live telemetry',
        image: minerArtwork,
        icon: Pickaxe,
        action: () => onOpenWindow('miner'),
      },
      {
        id: 'overview',
        title: 'System Overview',
        subtitle: 'Seed profile, scaling & adaptive status',
        category: 'devices',
        meta: activeProfile.arch,
        image: heroArtwork,
        icon: SlidersHorizontal,
        action: () => onOpenWindow('overview'),
      },
      {
        id: 'console',
        title: 'Eva Shell Terminal',
        subtitle: 'Direct CLI access & diagnostics',
        category: 'apps',
        meta: 'POSIX',
        image: edgeBoxArtwork,
        icon: Terminal,
        action: () => onOpenWindow('console'),
      },
      {
        id: 'deploy-usb',
        title: 'Deploy USB ISO',
        subtitle: 'Build bootable persistent Live USB with Seed',
        category: 'recovery',
        meta: 'BIOS + UEFI',
        image: deployUsbArtwork,
        icon: Download,
        action: () => onOpenDeploy('iso'),
      },
      {
        id: 'repair-usb',
        title: 'USB Repair & Recovery',
        subtitle: 'Diagnostics, fsck, boot repair & backup',
        category: 'recovery',
        meta: 'REPAIR.SH',
        image: recoveryArtwork,
        icon: Wrench,
        action: () => onOpenDeploy('recovery'),
      },
      {
        id: 'hud',
        title: 'Glanceable HUD',
        subtitle: 'Minimal OLED overlay for handhelds & visors',
        category: 'recovery',
        meta: 'Low power',
        image: hudArtwork,
        icon: Monitor,
        action: onOpenHud,
      },
    ],
    [activeProfile.arch, activeProfile.cpuCores, activeProfile.name, activeProfile.ramGB, onOpenDeploy, onOpenHud, onOpenWindow]
  );

  const visibleTiles = useMemo(
    () => (filter === 'all' ? tiles : tiles.filter((tile) => tile.category === filter)),
    [tiles, filter]
  );

  useEffect(() => {
    setFocusedIdx(0);
  }, [filter]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, [role="dialog"], .mica-window')) return;
      if (visibleTiles.length === 0) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusedIdx((i) => (i + 1) % visibleTiles.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFocusedIdx((i) => (i - 1 + visibleTiles.length) % visibleTiles.length);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIdx((i) => Math.min(visibleTiles.length - 1, i + 4));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIdx((i) => Math.max(0, i - 4));
      } else if (e.key === 'Enter' && visibleTiles[focusedIdx]) {
        e.preventDefault();
        visibleTiles[focusedIdx].action();
      } else if (e.key === 'Escape' && uiMenuOpen) {
        setUiMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visibleTiles, focusedIdx, uiMenuOpen]);

  const timeStr = now.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  const ConnectivityIcon =
    connectivity === 'online' ? Wifi : connectivity === 'metered' ? Radio : WifiOff;

  return (
    <section
      aria-label="Eva Gaming Pass Library"
      className="fixed inset-0 bottom-[52px] z-[8] overflow-y-auto bg-[#0A0F0E] text-slate-100 select-none"
      onClick={() => uiMenuOpen && setUiMenuOpen(false)}
    >
      {/* Subtle top emerald atmosphere wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[360px] bg-gradient-to-b from-emerald-950/55 via-[#0A0F0E]/60 to-transparent"
      />

      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 pt-5 pb-10 space-y-7">
        {/* Console Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="w-8 h-8 rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center shadow-lg shadow-emerald-900/40">
                <Gamepad2 className="w-4.5 h-4.5" strokeWidth={2.2} />
              </span>
              <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
                Eva Pass
              </span>
            </div>

            <nav aria-label="Library categories" className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'apps', label: 'Apps' },
                  { id: 'devices', label: 'Devices' },
                  { id: 'recovery', label: 'USB & Recovery' },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenPalette}
              aria-label="Search library"
              className="h-9 px-3 rounded-lg bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Search</span>
            </button>

            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setUiMenuOpen((v) => !v)}
                className="h-9 px-3 rounded-lg bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-medium text-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-emerald-400" />
                <span>Switch UI</span>
              </button>
              {uiMenuOpen && (
                <div className="absolute right-0 top-11 w-56 p-1.5 rounded-xl bg-[#111A18] border border-emerald-500/25 shadow-2xl z-30">
                  {SHELL_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setUiMenuOpen(false);
                        onSetShellStyle(opt.id);
                      }}
                      className={`w-full px-3 py-2 rounded-lg text-left transition-colors ${
                        shellStyle === opt.id
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] text-slate-400">{opt.description}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="hidden md:flex items-center gap-2 pl-2 text-xs text-slate-300 tabular-nums whitespace-nowrap shrink-0">
              <ConnectivityIcon className="w-4 h-4 text-emerald-400" />
              <span>{timeStr}</span>
            </div>
          </div>
        </header>

        {/* Featured Hero Banner */}
        <div className="relative rounded-2xl overflow-hidden border border-white/10 min-h-[240px] sm:min-h-[290px] flex items-end bg-[#111917]">
          <img
            src={handheldArtwork}
            alt="Eva OS handheld gaming and cloud stream showcase"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#060B0A]/95 via-[#060B0A]/75 to-[#060B0A]/25"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#060B0A]/90 via-transparent to-transparent"
          />

          <div className="relative z-10 p-6 sm:p-8 max-w-xl space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-400">
              Featured · {activeProfile.name}
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
              Play, stream &amp; manage on any device
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-md">
              Launch Linux, Windows, Android, and cloud web apps instantly — or boot your persistent Eva OS USB drive straight into console mode.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onOpenWindow('compat')}
                className="h-10 px-5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Launch Library</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenDeploy('iso')}
                className="h-10 px-4 rounded-lg bg-white/12 hover:bg-white/20 border border-white/15 text-white font-medium text-xs sm:text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Deploy USB</span>
              </button>
            </div>
          </div>
        </div>

        {/* Library Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              {filter === 'all'
                ? 'Jump Back In'
                : filter === 'apps'
                  ? 'Apps & Streaming'
                  : filter === 'devices'
                    ? 'System & Devices'
                    : 'USB & Recovery Toolkit'}
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">
              {visibleTiles.length} tile{visibleTiles.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {visibleTiles.map((tile, idx) => {
              const Icon = tile.icon;
              const isFocused = idx === focusedIdx;
              return (
                <button
                  key={tile.id}
                  type="button"
                  onMouseEnter={() => setFocusedIdx(idx)}
                  onClick={tile.action}
                  className={`group relative rounded-xl overflow-hidden bg-[#121B19] text-left transition-all duration-150 focus-visible:outline-none ${
                    isFocused
                      ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#0A0F0E] scale-[1.015] shadow-xl shadow-emerald-950/60'
                      : 'border border-white/10 hover:border-emerald-400/50'
                  }`}
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0F1815]">
                    <img
                      src={tile.image}
                      alt={tile.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#0A0F0E]/90 via-[#0A0F0E]/20 to-transparent"
                    />
                    <span className="absolute left-3 bottom-2.5 w-8 h-8 rounded-lg bg-[#0A0F0E]/80 border border-white/15 backdrop-blur-sm flex items-center justify-center text-emerald-400">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="absolute right-3 bottom-3 text-[11px] font-medium text-slate-200 tabular-nums">
                      {tile.meta}
                    </span>
                  </div>
                  <div className="p-3.5 space-y-0.5">
                    <div className="text-sm font-semibold text-white truncate">{tile.title}</div>
                    <div className="text-xs text-slate-400 line-clamp-1">{tile.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer keyboard / controller hint */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-white/10">
          <span>Use Arrow Keys + Enter to launch · Click Switch UI anytime to return to desktop</span>
          <span className="font-mono">Ctrl+K Quick Search</span>
        </div>
      </div>
    </section>
  );
}
