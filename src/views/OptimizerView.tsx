import { useState } from 'react';
import { RefreshCw, ArrowLeftRight, Check, AlertCircle, Wifi, WifiOff, Radio, Trash2, ShieldCheck, Cpu, Volume2, Download } from 'lucide-react';
import type {
  BootSlotState,
  ConnectivityMode,
  DeviceFirmwarePackage,
  DeviceUpdateCategory,
  HardwareProfile,
  OptimizationObjective,
  QueuedSyncItem,
  TuningPatch,
  UpdateHistoryEntry,
} from '../types.ts';
import { computeProfileMetrics, OBJECTIVE_META } from '../data/presets.ts';
import { DEVICE_CATEGORY_LABELS } from '../data/deviceUpdates.ts';
import { FREE_FEMALE_VOICE_PACKS, speakWithVoicePack } from '../data/voicePacks.ts';
import { EfficiencyCurveChart } from '../components/Charts.tsx';

interface OptimizerViewProps {
  profile: HardwareProfile;
  objective: OptimizationObjective;
  connectivity: ConnectivityMode;
  autoUpdate: boolean;
  autoExpand: boolean;
  autoDeviceUpdates: boolean;
  deviceUpdates: DeviceFirmwarePackage[];
  isScanningDevices: boolean;
  slots: BootSlotState[];
  history: UpdateHistoryEntry[];
  syncQueue: QueuedSyncItem[];
  isSyncing: boolean;
  learnedContext?: string;
  onSetObjective: (obj: OptimizationObjective) => void;
  onSetConnectivity: (mode: ConnectivityMode) => void;
  onToggleAutoUpdate: () => void;
  onToggleAutoExpand: () => void;
  onToggleAutoDeviceUpdates: () => void;
  onScanDeviceUpdates: () => void;
  onInstallDeviceUpdate: (pkgId: string) => void;
  onInstallAllDeviceUpdates: () => void;
  onApplyTuningPatch: (patch: TuningPatch) => void;
  onCheckUpdate: () => void;
  onSwitchSlot: () => void;
  onFlushQueue: () => void;
  onClearQueueItem: (id: string) => void;
  installedVoicePacks?: string[];
  activeVoicePackId?: string;
  onToggleVoicePack?: (packId: string) => void;
  onSelectVoicePack?: (packId: string) => void;
}

export function OptimizerView({
  profile,
  objective,
  connectivity,
  autoUpdate,
  autoExpand,
  autoDeviceUpdates,
  deviceUpdates,
  isScanningDevices,
  slots,
  history,
  syncQueue,
  isSyncing,
  learnedContext,
  onSetObjective,
  onSetConnectivity,
  onToggleAutoUpdate,
  onToggleAutoExpand,
  onToggleAutoDeviceUpdates,
  onScanDeviceUpdates,
  onInstallDeviceUpdate,
  onInstallAllDeviceUpdates,
  onApplyTuningPatch,
  onCheckUpdate,
  onSwitchSlot,
  onFlushQueue,
  onClearQueueItem,
  installedVoicePacks = [],
  activeVoicePackId = 'eva-amy-en-us',
  onToggleVoicePack,
  onSelectVoicePack,
}: OptimizerViewProps) {
  const [tuningPatch, setTuningPatch] = useState<TuningPatch | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedName, setAppliedName] = useState<string | null>(null);
  const [fwFilter, setFwFilter] = useState<'all' | DeviceUpdateCategory>('all');

  const metrics = computeProfileMetrics(profile, objective);
  const pendingDeviceUpdates = deviceUpdates.filter((d) => d.status !== 'up_to_date');
  const filteredDeviceUpdates =
    fwFilter === 'all' ? deviceUpdates : deviceUpdates.filter((d) => d.category === fwFilter);
  const fwCategories = Array.from(new Set(deviceUpdates.map((d) => d.category)));

  const handleSynthesizeTuning = async () => {
    setError(null);
    if (connectivity === 'offline') {
      setError('Internet or data access is required for Eva to synthesize a fresh tuning patch.');
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/os/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hardware: {
            name: profile.name,
            arch: profile.arch,
            cpuCores: profile.cpuCores,
            ramGB: profile.ramGB,
            accelerator: profile.accelerator,
            powerWatts: profile.powerWatts,
            storage: profile.storage,
          },
          objective: OBJECTIVE_META[objective].label,
          currentTuning: profile.defaultTuning,
          learnedContext,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error || 'Could not generate tuning profile.');
        return;
      }
      setTuningPatch(data.tuning);
      setAppliedName(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Eva OS optimizer endpoint.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-5 sm:p-7 space-y-7 max-w-6xl mx-auto">
      {/* Header & Eva Update Status */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Eva Update & Self-Optimizer
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Automatically pulls verified delta updates and adapts kernel tuning when internet or data access is available.
          </p>
        </div>

        <button
          type="button"
          onClick={onCheckUpdate}
          disabled={isSyncing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          {connectivity === 'offline' ? 'Queue update check' : isSyncing ? 'Checking...' : 'Check for updates'}
        </button>
      </div>

      {/* Live Auto-Scaled Hardware Tier Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-4 py-3 rounded-xl bg-white/65 dark:bg-slate-800/40 border border-slate-200/90 dark:border-slate-700/70 text-xs">
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Active scaling tier</div>
          <div className="font-semibold text-[#0067C0] dark:text-[#60A5FA] mt-0.5">
            {metrics.scaling.tierLabel} · {profile.cpuCores}C / {profile.ramGB} GB
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Memory & hugepages</div>
          <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            zswap {metrics.scaling.memory.zswapPct}% · swap {metrics.scaling.memory.vmSwappiness}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Compute queues</div>
          <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {metrics.scaling.compute.aiThreads} AI · {metrics.scaling.compute.ioQueues} I/O
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Network buffer & WinApps</div>
          <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            rmem {metrics.scaling.compute.netRmemMaxLabel} · {metrics.scaling.compute.maxConcurrentWinApps} apps
          </div>
        </div>
      </section>

      {/* Data Access Policy & Pending Sync Queue */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 p-4 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Data access policy
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Controls how Eva OS expands drivers and fetches self-updates.
              </p>
            </div>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-900/70">
              {(
                [
                  { mode: 'online', label: 'Internet', icon: Wifi },
                  { mode: 'metered', label: 'Metered', icon: Radio },
                  { mode: 'offline', label: 'Offline', icon: WifiOff },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => onSetConnectivity(item.mode)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      connectivity === item.mode
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onToggleAutoExpand}
              className="flex items-center justify-between p-3 rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/40 text-left hover:bg-white dark:hover:bg-slate-900/70 transition-colors"
            >
              <div>
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Auto-expand on reconnect
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Fetch missing native drivers when online
                </div>
              </div>
              <span className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA]">
                {autoExpand ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleAutoUpdate}
              className="flex items-center justify-between p-3 rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/40 text-left hover:bg-white dark:hover:bg-slate-900/70 transition-colors"
            >
              <div>
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Automatic delta self-updates
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Verify signatures and stage to Slot B
                </div>
              </div>
              <span className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA]">
                {autoUpdate ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        </div>

        {/* Sync Queue */}
        <div className="lg:col-span-5 p-4 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Pending sync queue
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {syncQueue.length} item{syncQueue.length === 1 ? '' : 's'}
              </span>
            </div>
            {syncQueue.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                All requested expansions and delta updates are up to date. Switch to Offline or Metered mode to test deferred syncing.
              </p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70 max-h-36 overflow-auto">
                {syncQueue.map((item) => (
                  <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {item.category} · {item.sizeMB} MB
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onClearQueueItem(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {syncQueue.length > 0 && (
            <button
              type="button"
              onClick={onFlushQueue}
              disabled={connectivity === 'offline' || isSyncing}
              className="w-full py-2 px-3 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors"
            >
              {connectivity === 'offline'
                ? 'Reconnect to sync queue'
                : isSyncing
                  ? 'Applying queued items...'
                  : 'Download & apply queue'}
            </button>
          )}
        </div>
      </section>

      {/* Automatic Hardware & Firmware Updates (CPU, GPU, Chipset, UEFI, Network) */}
      <section className="p-4 sm:p-5 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA]" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Automatic device & firmware updates
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Signed microcode, GPU drivers, chipset packages, NVMe, Wi-Fi/5G, and UEFI/BIOS capsules staged atomically with A/B rollback.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleAutoDeviceUpdates}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                autoDeviceUpdates
                  ? 'bg-[#0067C0]/10 dark:bg-[#3B82F6]/15 border-[#0067C0]/40 dark:border-[#60A5FA]/40 text-[#0067C0] dark:text-[#60A5FA]'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              Auto-update: {autoDeviceUpdates ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={onScanDeviceUpdates}
              disabled={isScanningDevices}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanningDevices ? 'animate-spin' : ''}`} />
              {isScanningDevices ? 'Scanning…' : 'Scan devices'}
            </button>
            {pendingDeviceUpdates.length > 0 && (
              <button
                type="button"
                onClick={onInstallAllDeviceUpdates}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white whitespace-nowrap shrink-0"
              >
                {connectivity === 'offline'
                  ? `Queue ${pendingDeviceUpdates.length} updates`
                  : `Install all (${pendingDeviceUpdates.length})`}
              </button>
            )}
          </div>
        </div>

        {/* Category filter tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFwFilter('all')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
              fwFilter === 'all'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                : 'bg-white/70 dark:bg-slate-900/50 border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            All ({deviceUpdates.length})
          </button>
          {fwCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFwFilter(cat)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                fwFilter === cat
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                  : 'bg-white/70 dark:bg-slate-900/50 border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
              }`}
            >
              {DEVICE_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {/* High-density firmware & device updates table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200/90 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/45">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/90 dark:border-slate-700/80 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2 px-3.5">Component</th>
                <th className="py-2 px-3">Category</th>
                <th className="py-2 px-3">Version</th>
                <th className="py-2 px-3 text-right">Size</th>
                <th className="py-2 px-3">Verification</th>
                <th className="py-2 px-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
              {filteredDeviceUpdates.map((pkg) => {
                const isUpToDate = pkg.status === 'up_to_date';
                const isQueued = pkg.status === 'queued';
                const isMeteredHeavy = connectivity === 'metered' && pkg.sizeMB > 50;
                return (
                  <tr key={pkg.id} className="hover:bg-slate-100/70 dark:hover:bg-slate-800/45">
                    <td className="py-2.5 px-3.5 align-middle">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {pkg.component}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md truncate">
                        {pkg.vendor} · {pkg.releaseNotes}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-600 dark:text-slate-300">
                      {DEVICE_CATEGORY_LABELS[pkg.category]}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums whitespace-nowrap">
                      {isUpToDate ? (
                        <span className="text-emerald-700 dark:text-emerald-400">{pkg.currentVersion}</span>
                      ) : (
                        <span className="text-slate-600 dark:text-slate-400">
                          {pkg.currentVersion} <span className="text-slate-400">→</span>{' '}
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {pkg.availableVersion}
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {pkg.sizeMB} MB
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="font-mono">{pkg.signatureId}</span>
                      </div>
                      {!isUpToDate && pkg.rebootRequired && (
                        <div className="text-[10px] text-amber-700 dark:text-amber-400">
                          Slot reboot required
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      {isUpToDate ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          <Check className="w-3.5 h-3.5" />
                          Up to date
                        </span>
                      ) : isQueued ? (
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                          Queued
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onInstallDeviceUpdate(pkg.id)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#0067C0]/10 dark:bg-[#3B82F6]/15 text-[#0067C0] dark:text-[#60A5FA] hover:bg-[#0067C0]/20 transition-colors"
                        >
                          {connectivity === 'offline' || isMeteredHeavy ? 'Queue' : 'Update'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Self-Optimizer Objective & Efficiency Curve */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
        <div className="lg:col-span-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Optimization objective
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Changes memory reservation, scheduler aggressiveness, and thermal budget immediately.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(OBJECTIVE_META) as OptimizationObjective[]).map((key) => {
              const active = objective === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSetObjective(key)}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-[#0067C0]/10 dark:bg-[#3B82F6]/15 border-[#0067C0] dark:border-[#60A5FA]'
                      : 'bg-white/60 dark:bg-slate-800/40 border-slate-200/90 dark:border-slate-700/70 hover:bg-white dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {OBJECTIVE_META[key].label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {OBJECTIVE_META[key].description}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleSynthesizeTuning}
            disabled={loading || connectivity === 'offline'}
            className="w-full py-2 px-4 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 disabled:opacity-50 transition-colors"
          >
            {loading ? 'Eva is synthesizing tuning...' : 'Ask Eva for tuning patch'}
          </button>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 p-4 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70">
          <EfficiencyCurveChart
            objective={objective}
            specializationRatio={metrics.specializationRatio}
            baseWatts={profile.powerWatts}
            currentWatts={metrics.estimatedWatts}
            efficiencyMultiplier={metrics.efficiencyMultiplier}
          />
        </div>
      </section>

      {/* Optional Synthesized Tuning Patch Diff */}
      {tuningPatch && (
        <section className="p-4 rounded-xl bg-white/85 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tuningPatch.profileName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tuningPatch.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onApplyTuningPatch(tuningPatch);
                setAppliedName(tuningPatch.profileName);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap shrink-0"
            >
              {appliedName === tuningPatch.profileName ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Applied
                </>
              ) : (
                'Apply tuning patch'
              )}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Parameter</th>
                  <th className="py-2 px-3">Previous</th>
                  <th className="py-2 px-3">Tuned</th>
                  <th className="py-2 pl-3">Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                {tuningPatch.parameters.map((p) => (
                  <tr key={p.key}>
                    <td className="py-2 pr-3 font-mono text-slate-900 dark:text-slate-100">{p.key}</td>
                    <td className="py-2 px-3 font-mono text-slate-500 dark:text-slate-400">{p.previousValue}</td>
                    <td className="py-2 px-3 font-mono font-medium text-[#0067C0] dark:text-[#60A5FA]">{p.newValue}</td>
                    <td className="py-2 pl-3 text-slate-600 dark:text-slate-300">{p.rationale}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Safety guardrail: {tuningPatch.safetyGuardrail}
          </div>
        </section>
      )}

      {/* Free Female Voice Packs (Optional Upgrade Add-ons) */}
      <section className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Free Female Voice Packs (Add on Upgrade)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Zero MB added to the 12–18 MB seed. Open-source Piper ONNX female voices download only when upgrading online; Eva Lite uses your device’s built-in voice offline.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {installedVoicePacks.length} installed ·{' '}
            {FREE_FEMALE_VOICE_PACKS.filter((p) => installedVoicePacks.includes(p.id)).reduce(
              (s, p) => s + p.sizeMB,
              0
            )}{' '}
            MB on disk
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {FREE_FEMALE_VOICE_PACKS.map((pack) => {
            const installed = pack.engine === 'system' || installedVoicePacks.includes(pack.id);
            const active = activeVoicePackId === pack.id;
            return (
              <div
                key={pack.id}
                className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                  active
                    ? 'bg-white dark:bg-slate-800/85 border-[#0067C0] dark:border-[#3B82F6]'
                    : 'bg-white/65 dark:bg-slate-800/35 border-slate-200/85 dark:border-slate-700/70'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {pack.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {pack.languageLabel} · {pack.license}
                        {pack.compact ? ' · Pi Zero friendly' : ''}
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                      {pack.sizeMB === 0 ? '0 MB' : `${pack.sizeMB} MB`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                    {pack.description}
                  </p>
                  <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    Model: {pack.modelId}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => speakWithVoicePack(pack.samplePhrase, pack)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Preview
                  </button>

                  {installed && !active && onSelectVoicePack && (
                    <button
                      type="button"
                      onClick={() => onSelectVoicePack(pack.id)}
                      className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white"
                    >
                      Use voice
                    </button>
                  )}

                  {active && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <Check className="w-3.5 h-3.5" />
                      Active
                    </span>
                  )}

                  {pack.engine !== 'system' && onToggleVoicePack && (
                    <button
                      type="button"
                      onClick={() => onToggleVoicePack(pack.id)}
                      className={`ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        installed
                          ? 'text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400'
                          : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                      }`}
                    >
                      {installed ? (
                        <>Remove</>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          {connectivity === 'offline' ? 'Queue' : 'Add on upgrade'}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Atomic A/B Boot Slots & Update History */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Atomic A/B partitions
            </h2>
            <button
              type="button"
              onClick={onSwitchSlot}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Switch slot
            </button>
          </div>

          <div className="space-y-2.5">
            {slots.map((slot) => (
              <div
                key={slot.id}
                className={`p-3.5 rounded-xl border ${
                  slot.active
                    ? 'bg-white dark:bg-slate-800/85 border-[#0067C0] dark:border-[#3B82F6]'
                    : 'bg-white/55 dark:bg-slate-800/35 border-slate-200/80 dark:border-slate-700/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Slot {slot.id}
                    <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                      {slot.active ? 'Active' : slot.health === 'staged' ? 'Staged update' : 'Rollback standby'}
                    </span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    {slot.footprintMB} MB
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  {slot.buildLabel} · {slot.kernelLine}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Update & evolution history
          </h2>
          <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/70 bg-white/70 dark:bg-slate-900/45 divide-y divide-slate-200/70 dark:divide-slate-800/70 max-h-60 overflow-auto">
            {history.map((entry) => (
              <div key={entry.id} className="p-3 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {entry.action}
                    <span className="ml-2 font-normal text-slate-500 dark:text-slate-400">
                      Slot {entry.slot} · {entry.timestamp}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 mt-0.5">{entry.summary}</div>
                </div>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                  {entry.deltaMB === 0 ? '0 MB' : entry.deltaMB > 0 ? `+${entry.deltaMB} MB` : `${entry.deltaMB} MB`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
