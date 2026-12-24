import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Cpu,
  Sparkles,
  Globe,
  Layers,
  RefreshCw,
  Pickaxe,
  Terminal,
  Download,
  Wrench,
  Sun,
  Moon,
  Image as ImageIcon,
  Minimize2,
  Columns2,
  Compass,
  Scan,
  ArrowRight,
  HardDrive,
  LayoutGrid,
} from 'lucide-react';
import {
  SHELL_STYLE_OPTIONS,
  type HardwareProfile,
  type NavSection,
  type ShellStyle,
} from '../types.ts';

export interface CommandPaletteProps {
  open: boolean;
  darkMode: boolean;
  shellStyle?: ShellStyle;
  profiles: HardwareProfile[];
  activeProfileId: string;
  onClose: () => void;
  onOpenWindow: (id: NavSection) => void;
  onSelectProfile: (id: string) => void;
  onOpenDeploy: (tab?: 'iso' | 'recovery') => void;
  onToggleDark: () => void;
  onOpenWallpaper: () => void;
  onOpenHud: () => void;
  onShowDesktop: () => void;
  onTileWindows: () => void;
  onReprobeHost: () => void;
  onOpenTour: () => void;
  onSetShellStyle?: (style: ShellStyle) => void;
}

interface PaletteItem {
  id: string;
  group: 'Apps' | 'Actions' | 'Devices';
  label: string;
  hint: string;
  keywords: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette({
  open,
  darkMode,
  shellStyle = 'win11',
  profiles,
  activeProfileId,
  onClose,
  onOpenWindow,
  onSelectProfile,
  onOpenDeploy,
  onToggleDark,
  onOpenWallpaper,
  onOpenHud,
  onShowDesktop,
  onTileWindows,
  onReprobeHost,
  onOpenTour,
  onSetShellStyle,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const apps: PaletteItem[] = [
      { id: 'app-overview', group: 'Apps', label: 'System Overview', hint: 'Seed & adaptive summary', keywords: 'system home overview seed', icon: SlidersHorizontal, run: () => onOpenWindow('overview') },
      { id: 'app-hardware', group: 'Apps', label: 'Device Manager', hint: 'Hardware & driver matrix', keywords: 'hardware drivers silicon cpu ram', icon: Cpu, run: () => onOpenWindow('hardware') },
      { id: 'app-evolution', group: 'Apps', label: 'Eva AI', hint: 'Adaptive evolution & memory', keywords: 'eva ai evolution memory voice', icon: Sparkles, run: () => onOpenWindow('evolution') },
      { id: 'app-browser', group: 'Apps', label: 'Browser', hint: 'Private sandboxed web', keywords: 'web browser https privacy', icon: Globe, run: () => onOpenWindow('browser') },
      { id: 'app-compat', group: 'Apps', label: 'Apps & Compatibility', hint: 'Linux, Windows, Android & Web', keywords: 'apps proton wine flatpak android apk', icon: Layers, run: () => onOpenWindow('compat') },
      { id: 'app-optimizer', group: 'Apps', label: 'Eva Update', hint: 'OS, GPU, CPU & firmware', keywords: 'update optimize tuning slot kernel', icon: RefreshCw, run: () => onOpenWindow('optimizer') },
      { id: 'app-miner', group: 'Apps', label: 'Eva Miner', hint: 'ESP32 & Bitaxe BTC fleet', keywords: 'miner esp32 bitcoin bitaxe stratum', icon: Pickaxe, run: () => onOpenWindow('miner') },
      { id: 'app-console', group: 'Apps', label: 'Terminal', hint: 'Eva OS shell console', keywords: 'terminal shell cli console bash', icon: Terminal, run: () => onOpenWindow('console') },
    ];

    const actions: PaletteItem[] = [
      { id: 'act-deploy', group: 'Actions', label: 'Deploy / Build USB ISO', hint: 'Multi-arch bootable ISO with seed', keywords: 'iso usb export deploy rufus build flash', icon: Download, run: () => onOpenDeploy('iso') },
      { id: 'act-recovery', group: 'Actions', label: 'USB Repair & Recovery Tools', hint: 'REPAIR.SH, PERSIST.SH & cheatsheet', keywords: 'repair recovery rescue fsck persist backup', icon: Wrench, run: () => onOpenDeploy('recovery') },
      { id: 'act-tile', group: 'Actions', label: 'Tile Active Windows Side-by-Side', hint: 'Snap two open windows 50/50', keywords: 'tile snap split side window layout', icon: Columns2, run: onTileWindows },
      { id: 'act-desktop', group: 'Actions', label: 'Show Desktop (Minimize All)', hint: 'Toggle all open windows', keywords: 'desktop minimize hide show', icon: Minimize2, run: onShowDesktop },
      { id: 'act-reprobe', group: 'Actions', label: 'Re-probe Host Hardware', hint: 'Refresh CPU, RAM & architecture', keywords: 'probe scan host inspect hardware', icon: Scan, run: onReprobeHost },
      { id: 'act-hud', group: 'Actions', label: 'Preview HUD Mode', hint: 'Minimal OLED glanceable shell', keywords: 'hud visor ar glasses overlay', icon: Sparkles, run: onOpenHud },
      { id: 'act-theme', group: 'Actions', label: darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode', hint: 'Toggle desktop appearance', keywords: 'theme dark light appearance mode', icon: darkMode ? Sun : Moon, run: onToggleDark },
      { id: 'act-wallpaper', group: 'Actions', label: 'Change Wallpaper', hint: 'Presets, upload, blur & dim', keywords: 'wallpaper background image theme', icon: ImageIcon, run: onOpenWallpaper },
      { id: 'act-tour', group: 'Actions', label: 'Start Guided Tour', hint: 'Explore devices, options & deploy', keywords: 'tour help guide onboarding', icon: Compass, run: onOpenTour },
      ...(onSetShellStyle
        ? SHELL_STYLE_OPTIONS.map((opt) => ({
            id: `act-ui-${opt.id}`,
            group: 'Actions' as const,
            label: `Switch UI: ${opt.label}`,
            hint: `${opt.description}${shellStyle === opt.id ? ' (Active)' : ''}`,
            keywords: `ui style shell theme layout mac macos windows win10 win11 gaming xbox pass stream ${opt.label.toLowerCase()}`,
            icon: LayoutGrid,
            run: () => onSetShellStyle(opt.id),
          }))
        : []),
    ];

    const devices: PaletteItem[] = profiles.map((p) => ({
      id: `dev-${p.id}`,
      group: 'Devices',
      label: p.name,
      hint: `${p.arch} · ${p.cpuCores} cores · ${p.ramGB} GB RAM${p.id === activeProfileId ? ' (Active)' : ''}`,
      keywords: `device profile target ${p.name} ${p.arch} ${p.id}`,
      icon: HardDrive,
      run: () => onSelectProfile(p.id),
    }));

    return [...apps, ...actions, ...devices];
  }, [
    activeProfileId,
    darkMode,
    shellStyle,
    onOpenDeploy,
    onOpenHud,
    onOpenTour,
    onOpenWallpaper,
    onOpenWindow,
    onReprobeHost,
    onSelectProfile,
    onSetShellStyle,
    onShowDesktop,
    onTileWindows,
    onToggleDark,
    profiles,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.hint.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [items, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIdx(0);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault();
        const target = filtered[activeIdx];
        onClose();
        target.run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIdx, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Eva OS Command Palette"
      onClick={onClose}
      className="fixed inset-0 z-[970] flex items-start justify-center pt-[12vh] px-4 bg-slate-950/50 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mica-window w-full max-w-xl rounded-2xl border border-slate-300/85 dark:border-slate-700/85 shadow-2xl overflow-hidden flex flex-col max-h-[68vh]"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">
          <Search className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to an app, action, recovery tool, or device..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400">
            ESC
          </kbd>
        </div>

        <div className="overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching apps, actions, or devices.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIdx;
              const showGroup = idx === 0 || filtered[idx - 1].group !== item.group;
              return (
                <div key={item.id}>
                  {showGroup && (
                    <div className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onClose();
                      item.run();
                    }}
                    className={`w-full px-4 py-2 flex items-center gap-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#0067C0]/12 dark:bg-[#2563EB]/20 text-slate-950 dark:text-white'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#0067C0] dark:text-[#60A5FA]' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{item.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.hint}
                      </div>
                    </div>
                    {isSelected && <ArrowRight className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <span>Use &uarr;&darr; to navigate, Enter to run</span>
          <span className="font-mono">Ctrl+K / &#8984;K</span>
        </div>
      </div>
    </div>
  );
}
