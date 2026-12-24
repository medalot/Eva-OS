import { useMemo, useState } from 'react';
import {
  Search,
  Layers,
  Play,
  AlertCircle,
  Download,
  Trash2,
  WifiOff,
  Check,
  Terminal,
  Smartphone,
  Globe,
  Box,
  Laptop,
  AppWindow,
  ExternalLink,
} from 'lucide-react';
import type {
  AppEcosystem,
  CompatAdvice,
  CompatRuntime,
  ConnectivityMode,
  HardwareProfile,
} from '../types.ts';
import {
  APP_ECOSYSTEMS,
  COMPAT_PRESET_APPS,
  GOOGLE_MOBILE_APPS,
  getCompatibilitySummary,
  isMobileProfile,
  isRuntimeRecommended,
} from '../data/compat.ts';

interface CompatViewProps {
  profile: HardwareProfile;
  connectivity: ConnectivityMode;
  runtimes: CompatRuntime[];
  onToggleRuntime: (id: string) => void;
  onInstallRecommended: () => void;
  onSetConnectivity: (mode: ConnectivityMode) => void;
}

const ECOSYSTEM_ICONS: Record<AppEcosystem, typeof Layers> = {
  linux: Terminal,
  windows: AppWindow,
  android: Smartphone,
  web: Globe,
  container: Box,
  macos: Laptop,
};

function getEcosystemBadgeClass(level: 'Native' | 'Translated' | 'Containerized' | 'Experimental'): string {
  switch (level) {
    case 'Native':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Translated':
      return 'text-[#0067C0] dark:text-[#60A5FA]';
    case 'Containerized':
      return 'text-indigo-700 dark:text-indigo-400';
    default:
      return 'text-amber-700 dark:text-amber-400';
  }
}

export function CompatView({
  profile,
  connectivity,
  runtimes,
  onToggleRuntime,
  onInstallRecommended,
  onSetConnectivity,
}: CompatViewProps) {
  const [filter, setFilter] = useState<'all' | 'recommended' | 'installed' | 'available'>('all');
  const [ecosystemFilter, setEcosystemFilter] = useState<AppEcosystem | 'all'>('all');
  const [search, setSearch] = useState('');

  const [selectedExe, setSelectedExe] = useState('');
  const [customExe, setCustomExe] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [advice, setAdvice] = useState<CompatAdvice | null>(null);
  const [launched, setLaunched] = useState(false);

  const isMobile = useMemo(() => isMobileProfile(profile), [profile]);
  const gappsRuntime = useMemo(() => runtimes.find((r) => r.id === 'waydroid-gapps'), [runtimes]);
  const microgRuntime = useMemo(() => runtimes.find((r) => r.id === 'microg'), [runtimes]);
  const waydroidRuntime = useMemo(() => runtimes.find((r) => r.id === 'waydroid'), [runtimes]);
  const googleMobileReady = Boolean(gappsRuntime?.installed || microgRuntime?.installed);

  const installedRuntimes = useMemo(() => runtimes.filter((r) => r.installed), [runtimes]);
  const totalCompatMB = useMemo(
    () => installedRuntimes.reduce((sum, r) => sum + r.sizeMB, 0),
    [installedRuntimes]
  );

  const activeEcosystemCount = useMemo(() => {
    const active = new Set<AppEcosystem>();
    for (const rt of installedRuntimes) {
      if (rt.ecosystem) active.add(rt.ecosystem);
    }
    return active.size;
  }, [installedRuntimes]);

  const countsByEcosystem = useMemo(() => {
    const map: Record<AppEcosystem, { installed: number; total: number }> = {
      linux: { installed: 0, total: 0 },
      windows: { installed: 0, total: 0 },
      android: { installed: 0, total: 0 },
      web: { installed: 0, total: 0 },
      container: { installed: 0, total: 0 },
      macos: { installed: 0, total: 0 },
    };
    for (const rt of runtimes) {
      const eco: AppEcosystem = rt.ecosystem ?? 'windows';
      map[eco].total += 1;
      if (rt.installed) map[eco].installed += 1;
    }
    return map;
  }, [runtimes]);

  const filteredRuntimes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runtimes.filter((rt) => {
      const eco: AppEcosystem = rt.ecosystem ?? 'windows';
      if (ecosystemFilter !== 'all' && eco !== ecosystemFilter) return false;
      const rec = isRuntimeRecommended(rt, profile);
      if (filter === 'recommended' && !rec) return false;
      if (filter === 'installed' && !rt.installed) return false;
      if (filter === 'available' && rt.installed) return false;
      if (!q) return true;
      const formatsText = (rt.formats ?? []).join(' ').toLowerCase();
      return (
        rt.name.toLowerCase().includes(q) ||
        rt.category.toLowerCase().includes(q) ||
        rt.description.toLowerCase().includes(q) ||
        eco.includes(q) ||
        formatsText.includes(q)
      );
    });
  }, [runtimes, profile, filter, ecosystemFilter, search]);

  const handleCheckCompatibility = async (overrideName?: string, overrideExe?: string) => {
    const appName = (overrideName ?? customExe.trim()) || 'Application';
    const exeName = (overrideExe ?? (selectedExe.trim() || customExe.trim())) || appName;

    setError(null);
    setLaunched(false);

    if (connectivity === 'offline') {
      setError('Internet or data access is required to analyze an app launch recipe.');
      return;
    }

    setChecking(true);
    try {
      const resp = await fetch('/api/os/compat-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appName,
          exeName,
          hardware: {
            name: profile.name,
            arch: profile.arch,
            cpuCores: profile.cpuCores,
            ramGB: profile.ramGB,
            accelerator: profile.accelerator,
            powerWatts: profile.powerWatts,
          },
          installedRuntimes: installedRuntimes.map((r) => r.name),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error || 'Could not evaluate app compatibility.');
        return;
      }
      setAdvice(data.advice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Eva OS app support engine.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="p-5 sm:p-7 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            App Support
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Run Linux (.flatpak, .AppImage, .deb, .rpm), Windows (.exe, .msi), Android (.apk), Web/PWA, Container, and experimental macOS apps on {profile.name} ({profile.arch}).
          </p>
        </div>

        <button
          type="button"
          onClick={onInstallRecommended}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          {connectivity === 'offline' ? 'Queue recommended stack' : `Install recommended for ${profile.arch}`}
        </button>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-slate-200/90 dark:border-slate-700/70 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/90 dark:divide-slate-700/70">
        <div className="py-3 pr-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Installed runtimes</div>
          <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {installedRuntimes.length} / {runtimes.length}
          </div>
        </div>
        <div className="py-3 sm:px-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active ecosystems</div>
          <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {activeEcosystemCount} / {APP_ECOSYSTEMS.length}
          </div>
        </div>
        <div className="py-3 pr-4 sm:px-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">App layer footprint</div>
          <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {totalCompatMB} <span className="text-xs font-normal text-slate-500">MB</span>
          </div>
        </div>
        <div className="py-3 sm:pl-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Data link</div>
          <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize pt-1">
            {connectivity}
          </div>
        </div>
      </div>

      {/* Supported Formats Matrix */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Supported ecosystems
          </h2>
          {ecosystemFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setEcosystemFilter('all')}
              className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline"
            >
              Show all ecosystems
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {APP_ECOSYSTEMS.map((eco) => {
            const Icon = ECOSYSTEM_ICONS[eco.id];
            const counts = countsByEcosystem[eco.id];
            const selected = ecosystemFilter === eco.id;

            return (
              <button
                key={eco.id}
                type="button"
                onClick={() => setEcosystemFilter(selected ? 'all' : eco.id)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  selected
                    ? 'bg-[#0067C0]/8 dark:bg-[#3B82F6]/12 border-[#0067C0]/60 dark:border-[#60A5FA]/60'
                    : 'bg-white/75 dark:bg-slate-800/45 border-slate-200/90 dark:border-slate-700/70 hover:bg-white dark:hover:bg-slate-800/75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Icon className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA]" strokeWidth={1.8} />
                    {eco.label}
                  </span>
                  <span className={`text-[11px] font-medium ${getEcosystemBadgeClass(eco.supportLevel)}`}>
                    {eco.supportLevel}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-snug">
                  {eco.summary}
                </p>
                <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  <span className="truncate">{eco.formats.slice(0, 3).join(' · ')}</span>
                  <span className="shrink-0 text-slate-500 dark:text-slate-400">
                    {counts.installed}/{counts.total} ready
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Google Apps for Phone & Tablet */}
      <section className="p-4 sm:p-5 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Google apps (Phone &amp; Tablet)
              </h2>
              <span className="text-[11px] font-medium text-[#0067C0] dark:text-[#60A5FA]">
                {isMobile ? `Active on ${profile.name}` : 'Included in mobile builds'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-3xl leading-relaxed">
              Phone and tablet builds ship with Google Play Store and core Google apps through Waydroid GAPPS, battery-friendly microG (open Play Services), and sandboxed PWAs. On unlocked bootloaders, Play Protect device registration may be needed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (waydroidRuntime && !waydroidRuntime.installed) {
                  onToggleRuntime('waydroid');
                }
                if (microgRuntime) {
                  onToggleRuntime('microg');
                }
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300/80 dark:border-slate-600 text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {microgRuntime?.installed ? 'Remove microG' : connectivity === 'offline' ? 'Queue microG' : 'Use microG (light)'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (waydroidRuntime && !waydroidRuntime.installed) {
                  onToggleRuntime('waydroid');
                }
                if (gappsRuntime) {
                  onToggleRuntime('waydroid-gapps');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap"
            >
              {gappsRuntime?.installed ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  GAPPS active
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  {connectivity === 'offline' ? 'Queue Google GAPPS' : 'Enable Google GAPPS'}
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {GOOGLE_MOBILE_APPS.map((app) => (
            <div
              key={app.id}
              className="p-3 rounded-lg bg-white/85 dark:bg-[#0E141E]/75 border border-slate-200/80 dark:border-slate-700/70 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                    {app.name}
                  </span>
                  <span
                    className={`text-[10px] font-mono shrink-0 ${
                      googleMobileReady || app.delivery.includes('PWA')
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {app.delivery}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                  {app.description}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-800/70 text-[11px]">
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {app.sizeMB} MB · {app.category}
                </span>
                {app.url ? (
                  <a
                    href={app.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
                  >
                    Open
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {gappsRuntime?.installed ? 'In GAPPS' : 'Needs GAPPS'}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Eva Universal App Advisor */}
      <section className="p-4 sm:p-5 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Eva app advisor
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pick a preset or enter any app name or package format (.exe, .flatpak, .AppImage, .deb, .apk, PWA, OCI, .dmg) for tailored launch commands on {profile.name}.
            </p>
          </div>
          {connectivity === 'offline' && (
            <button
              type="button"
              onClick={() => onSetConnectivity('online')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300"
            >
              <WifiOff className="w-3.5 h-3.5" />
              Reconnect for advisor
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCheckCompatibility();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={customExe}
            onChange={(e) => {
              setCustomExe(e.target.value);
              setSelectedExe('');
            }}
            placeholder="e.g., Blender.flatpak, Obsidian.AppImage, Spotify.apk, game.exe, postgres OCI, app.dmg"
            className="flex-1 h-9 px-3 rounded-lg text-sm bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0067C0]/30"
          />
          <button
            type="submit"
            disabled={checking || connectivity === 'offline' || !customExe.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            {checking ? 'Analyzing...' : 'Check & tune'}
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {COMPAT_PRESET_APPS.map((preset) => (
            <button
              key={preset.exe}
              type="button"
              disabled={checking || connectivity === 'offline'}
              onClick={() => {
                setCustomExe(preset.name);
                setSelectedExe(preset.exe);
                handleCheckCompatibility(preset.name, preset.exe);
              }}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-slate-300/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {preset.name}
            </button>
          ))}
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 text-xs text-rose-800 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {advice && (
          <div className="p-4 rounded-lg bg-white/90 dark:bg-[#0E141E]/85 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <span>{advice.appName}</span>
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    · {advice.recommendedRunner} · {advice.rating}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-3xl leading-relaxed">
                  {advice.notes}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLaunched(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap shrink-0"
              >
                {launched ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Runtime staged
                  </>
                ) : (
                  <>
                    <Layers className="w-3.5 h-3.5" />
                    Stage runtime
                  </>
                )}
              </button>
            </div>

            <div className="p-2.5 rounded-md bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto">
              {advice.envVars.length > 0 ? `${advice.envVars.join(' ')} ` : ''}
              {advice.launchCommand}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>Required: {advice.requiredRuntimes.join(', ')}</span>
              <span>Estimated RAM: ~{advice.estimatedRamMB} MB</span>
            </div>
          </div>
        )}
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Flatpak, Proton, .apk, OCI..."
              className="h-8 w-56 pl-8 pr-3 rounded-lg text-xs bg-white/80 dark:bg-slate-900/70 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]/30"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            {(['all', 'recommended', 'installed', 'available'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {filteredRuntimes.length} runtime{filteredRuntimes.length === 1 ? '' : 's'} shown
        </span>
      </div>

      {/* App Support Runtimes Matrix */}
      <div className="overflow-x-auto rounded-xl border border-slate-200/90 dark:border-slate-700/70 bg-white/70 dark:bg-slate-900/45">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200/90 dark:border-slate-700/80 text-xs font-medium text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-4">Runtime / layer</th>
              <th className="py-2.5 px-4">Formats</th>
              <th className="py-2.5 px-4">Compatibility</th>
              <th className="py-2.5 px-4 text-right">Size</th>
              <th className="py-2.5 px-4 text-right">State</th>
              <th className="py-2.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
            {filteredRuntimes.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                  No app runtimes match your filter.
                </td>
              </tr>
            ) : (
              filteredRuntimes.map((rt) => {
                const compat = getCompatibilitySummary(rt, profile);
                const recommended = isRuntimeRecommended(rt, profile);
                const heavyMetered = connectivity === 'metered' && rt.sizeMB > 50 && !rt.installed;
                const formatText = rt.formats && rt.formats.length > 0 ? rt.formats.join(', ') : rt.category;

                return (
                  <tr
                    key={rt.id}
                    className="hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-3 px-4 align-middle">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {rt.name}
                        {recommended && (
                          <span className="ml-2 text-[11px] font-normal text-[#0067C0] dark:text-[#60A5FA]">
                            Recommended
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md mt-0.5 leading-snug">
                        {rt.description}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatText}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={
                          compat.status === 'native'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : compat.status === 'translated'
                              ? 'text-[#0067C0] dark:text-[#60A5FA]'
                              : compat.status === 'heavy'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {compat.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {rt.sizeMB} MB
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {rt.installed ? 'Installed' : 'Not installed'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {rt.installed ? (
                        <button
                          type="button"
                          onClick={() => onToggleRuntime(rt.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleRuntime(rt.id)}
                          className="px-2.5 py-1 rounded-md font-medium bg-[#0067C0]/10 dark:bg-[#3B82F6]/15 text-[#0067C0] dark:text-[#60A5FA] hover:bg-[#0067C0]/20 transition-colors"
                        >
                          {connectivity === 'offline' || heavyMetered ? 'Queue' : 'Install'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
