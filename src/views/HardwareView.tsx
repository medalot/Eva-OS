import { useMemo, useState } from 'react';
import { Plus, Search, RefreshCw, ArrowUpCircle, Scissors, RotateCcw, Wifi, Cable, Bluetooth, Signal, Mouse, Hand } from 'lucide-react';
import type { ConnectivityMode, DeviceFirmwarePackage, DriverStatus, HardwareProfile } from '../types.ts';
import { GENERIC_CONNECTIVITY_DRIVERS, GENERIC_INPUT_DRIVERS, SEED_IMAGE_MB } from '../data/presets.ts';

interface HardwareViewProps {
  profiles: HardwareProfile[];
  activeProfile: HardwareProfile;
  connectivity: ConnectivityMode;
  deviceUpdates: DeviceFirmwarePackage[];
  autoDeviceUpdates: boolean;
  onSelectProfile: (id: string) => void;
  onSetDriverStatus: (driverId: string, status: DriverStatus) => void;
  onUpgradeAll: () => void;
  onResetDrivers: () => void;
  onAddCustomProfile: (profile: HardwareProfile) => void;
  onRefreshHost: () => void;
  onOpenUpdates: () => void;
  onInstallAllDeviceUpdates: () => void;
  hostLoading: boolean;
}

export function HardwareView({
  profiles,
  activeProfile,
  connectivity,
  deviceUpdates,
  autoDeviceUpdates,
  onSelectProfile,
  onSetDriverStatus,
  onUpgradeAll,
  onResetDrivers,
  onAddCustomProfile,
  onRefreshHost,
  onOpenUpdates,
  onInstallAllDeviceUpdates,
  hostLoading,
}: HardwareViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | DriverStatus>('all');
  const [showBuilder, setShowBuilder] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customFormFactor, setCustomFormFactor] = useState('Smartphone');
  const [customArch, setCustomArch] = useState('arm64');
  const [customCores, setCustomCores] = useState(8);
  const [customRam, setCustomRam] = useState(12);
  const [customAccel, setCustomAccel] = useState('Mobile GPU + NPU');
  const [customWatts, setCustomWatts] = useState(6);

  const filteredDrivers = useMemo(() => {
    return activeProfile.drivers.filter((d) => {
      const matchesFilter = filter === 'all' || d.status === filter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        d.subsystem.toLowerCase().includes(q) ||
        d.genericDriver.toLowerCase().includes(q) ||
        d.nativeDriver.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [activeProfile.drivers, filter, search]);

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customName.trim() || `Custom ${customArch} Device`;
    const isLowPower = customWatts <= 15;
    const isHighEnd = customRam >= 64 || customCores >= 24;

    const newProfile: HardwareProfile = {
      id: `custom-${Date.now()}`,
      name: cleanName,
      tierLabel: customFormFactor,
      formFactor: `${customArch} ${customFormFactor} · ${customRam} GB`,
      arch: customArch,
      cpuModel: `${customArch.toUpperCase()} Custom Processor (${customCores} cores)`,
      cpuCores: customCores,
      ramGB: customRam,
      accelerator: customAccel.trim() || 'CPU Vector Fallback',
      storage: isLowPower ? 'UFS 4.0 / MicroSD' : 'NVMe SSD',
      network: isHighEnd ? '25GbE / 100GbE NIC' : customFormFactor === 'Smartphone' ? '5G + Wi-Fi 7' : 'GbE / Wi-Fi 6E',
      powerWatts: customWatts,
      seedSizeMB: SEED_IMAGE_MB,
      baseIdleRamMB: isLowPower ? 84 : isHighEnd ? 280 : 128,
      baseBootMs: isLowPower ? 2050 : isHighEnd ? 2900 : 1550,
      isCustom: true,
      drivers: [
        {
          id: 'drv-c-cpu',
          subsystem: 'CPU & Scheduler',
          genericDriver: 'smp-generic',
          nativeDriver: `${customArch}-tuned-eevdf`,
          status: 'generic',
          baseSizeMB: 3,
          footprintDeltaMB: isHighEnd ? 24 : 10,
          ramDeltaMB: 6,
          throughputGainPct: 38,
          description: `Architecture-specific scheduling for ${customCores}-core ${customArch}.`,
          critical: true,
        },
        {
          id: 'drv-c-accel',
          subsystem: 'Compute Accelerator',
          genericDriver: 'generic-fb-stub',
          nativeDriver: `${customArch}-compute-runtime`,
          status: 'generic',
          baseSizeMB: 4,
          footprintDeltaMB: isHighEnd ? 340 : 68,
          ramDeltaMB: isHighEnd ? 120 : 28,
          throughputGainPct: 125,
          description: `Hardware driver stack for ${customAccel || 'detected compute unit'}.`,
          critical: false,
        },
        {
          id: 'drv-c-storage',
          subsystem: 'Storage Layer',
          genericDriver: 'blk-generic',
          nativeDriver: isLowPower ? 'mmc-dma-tuned' : 'nvme-io_uring',
          status: 'generic',
          baseSizeMB: 2,
          footprintDeltaMB: 6,
          ramDeltaMB: 4,
          throughputGainPct: 29,
          description: 'Optimized queue depth and DMA polling for detected storage.',
          critical: true,
        },
        {
          id: 'drv-c-net',
          subsystem: 'Network Interface',
          genericDriver: 'eth-generic',
          nativeDriver: isHighEnd ? 'xdp-rdma-offload' : 'napi-bbr-offload',
          status: 'generic',
          baseSizeMB: 2,
          footprintDeltaMB: isHighEnd ? 26 : 8,
          ramDeltaMB: 8,
          throughputGainPct: 44,
          description: 'Improves delta update speed and lowers packet CPU overhead.',
          critical: true,
        },
        {
          id: 'drv-c-extra',
          subsystem: 'Audio & Legacy IO',
          genericDriver: 'snd-legacy-stub',
          nativeDriver: 'none',
          status: 'generic',
          baseSizeMB: 7,
          footprintDeltaMB: -7,
          ramDeltaMB: -10,
          throughputGainPct: 0,
          description: 'Can be pruned on headless or server installs.',
          critical: false,
        },
      ],
      defaultTuning: [
        { key: 'cpu.governor', category: 'cpu', previousValue: 'ondemand', value: isLowPower ? 'powersave' : 'schedutil', rationale: 'Matches custom thermal envelope.' },
        { key: 'vm.swappiness', category: 'memory', previousValue: '60', value: isLowPower ? '30' : '15', rationale: 'Tuned for available RAM headroom.' },
        { key: 'zswap.enabled', category: 'memory', previousValue: '0', value: '1 (zstd)', rationale: 'Compresses cold memory pages transparently.' },
      ],
    };

    onAddCustomProfile(newProfile);
    setCustomName('');
    setShowBuilder(false);
  };

  return (
    <div className="p-5 sm:p-7 space-y-6 max-w-6xl mx-auto">
      {/* Header & Target Selector */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Device Manager
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between SBCs, phones, tablets, edge nodes, GPU servers, or this live container. Drivers expand on demand with data access.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefreshHost}
            disabled={hostLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${hostLoading ? 'animate-spin' : ''}`} />
            Re-probe host
          </button>
          <button
            type="button"
            onClick={() => setShowBuilder((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Custom device
          </button>
        </div>
      </div>

      {/* Hardware Profile Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {profiles.map((profile) => {
          const active = profile.id === activeProfile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => onSelectProfile(profile.id)}
              className={`text-left p-3.5 rounded-xl border transition-colors ${
                active
                  ? 'bg-white dark:bg-slate-800/90 border-[#0067C0] dark:border-[#3B82F6] ring-1 ring-[#0067C0]/30'
                  : 'bg-white/55 dark:bg-slate-800/35 border-slate-200/80 dark:border-slate-700/70 hover:bg-white/85 dark:hover:bg-slate-800/65'
              }`}
            >
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {profile.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {profile.tierLabel}
              </div>
              <div className="mt-2 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300 truncate">
                {profile.arch} · {profile.cpuCores}C · {profile.ramGB} GB · {profile.powerWatts}W
              </div>
            </button>
          );
        })}
      </div>

      {/* Automatic CPU / GPU / Chipset Firmware Update Strip */}
      {(() => {
        const pending = deviceUpdates.filter((u) => u.status !== 'up_to_date');
        return (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/70 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70">
            <div className="text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {pending.length > 0
                  ? `${pending.length} CPU, GPU, chipset & firmware update${pending.length === 1 ? '' : 's'} ready`
                  : 'All device firmware, CPU microcode, GPU & chipset drivers are up to date'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Auto-update {autoDeviceUpdates ? 'enabled — verified via signed LVFS & vendor channels' : 'paused — manual approval required'}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenUpdates}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                View details
              </button>
              {pending.length > 0 && (
                <button
                  type="button"
                  onClick={onInstallAllDeviceUpdates}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] text-white whitespace-nowrap shrink-0"
                >
                  {connectivity === 'offline' ? 'Queue updates' : 'Update all hardware'}
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Baseline Generic Connectivity Drivers Included in Seed */}
      <div className="p-3.5 rounded-xl bg-white/70 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Generic seed connectivity drivers (always included)
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Ready at first boot over Ethernet, Wi-Fi, Bluetooth, or Data
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {GENERIC_CONNECTIVITY_DRIVERS.map((drv) => {
            const Icon =
              drv.id === 'generic-wifi'
                ? Wifi
                : drv.id === 'generic-ethernet'
                  ? Cable
                  : drv.id === 'generic-bt'
                    ? Bluetooth
                    : Signal;
            return (
              <div
                key={drv.id}
                className="p-2.5 rounded-lg bg-slate-50/90 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                  <Icon className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
                  <span>{drv.label}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 leading-snug break-words">
                  {drv.modules.join(', ')}
                </div>
              </div>
            );
          })}
        </div>
        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Generic input drivers (touchscreen &amp; mouse)
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Unified libinput + evdev stack for mice, trackpads, styluses &amp; touchscreens
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {GENERIC_INPUT_DRIVERS.map((drv) => {
              const Icon = drv.id === 'generic-mouse' ? Mouse : Hand;
              return (
                <div
                  key={drv.id}
                  className="p-2.5 rounded-lg bg-slate-50/90 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1"
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                    <Icon className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
                    <span>{drv.label}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 leading-snug break-words">
                    {drv.modules.join(', ')}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {drv.summary}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Optional Custom Hardware Form */}
      {showBuilder && (
        <form
          onSubmit={handleCreateCustom}
          className="p-4 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-slate-300/80 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
        >
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Device name</span>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g., Pixel 9 Pro, Galaxy Tab, Jetson"
              className="w-full h-9 px-3 rounded-lg text-sm bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Form factor</span>
            <select
              value={customFormFactor}
              onChange={(e) => setCustomFormFactor(e.target.value)}
              className="w-full h-9 px-3 rounded-lg text-sm bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            >
              <option value="Smartphone">Smartphone</option>
              <option value="Tablet">Tablet</option>
              <option value="Single-Board Computer">Single-Board Computer (SBC)</option>
              <option value="Laptop / Mini PC">Laptop / Mini PC</option>
              <option value="Bare-Metal AI Server">Rackmount Server</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Architecture</span>
            <select
              value={customArch}
              onChange={(e) => setCustomArch(e.target.value)}
              className="w-full h-9 px-3 rounded-lg text-sm bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            >
              <option value="arm64">arm64 (Phone, Tablet, Pi, Ampere)</option>
              <option value="x86_64">x86_64 (Mini PC, Laptop, Server)</option>
              <option value="riscv64">riscv64 (SBC & Embedded)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Accelerator</span>
            <input
              type="text"
              value={customAccel}
              onChange={(e) => setCustomAccel(e.target.value)}
              className="w-full h-9 px-3 rounded-lg text-sm bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">CPU cores</span>
            <input
              type="number"
              min={1}
              max={256}
              value={customCores}
              onChange={(e) => setCustomCores(Math.max(1, Number(e.target.value) || 1))}
              className="w-full h-9 px-3 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">RAM (GB)</span>
            <input
              type="number"
              min={0.5}
              max={4096}
              step={0.5}
              value={customRam}
              onChange={(e) => setCustomRam(Math.max(0.5, Number(e.target.value) || 1))}
              className="w-full h-9 px-3 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Power envelope (W)</span>
            <input
              type="number"
              min={2}
              max={4000}
              value={customWatts}
              onChange={(e) => setCustomWatts(Math.max(2, Number(e.target.value) || 5))}
              className="w-full h-9 px-3 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </label>
          <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] text-white"
            >
              Add profile
            </button>
          </div>
        </form>
      )}

      {/* Driver Matrix Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter subsystems or drivers"
              className="h-8 w-56 pl-8 pr-3 rounded-lg text-xs bg-white/80 dark:bg-slate-900/70 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]/30"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            {(['all', 'generic', 'specialized', 'pruned'] as const).map((tab) => (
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetDrivers}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to seed
          </button>
          <button
            type="button"
            onClick={onUpgradeAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white whitespace-nowrap shrink-0"
          >
            <ArrowUpCircle className="w-3.5 h-3.5" />
            {connectivity === 'offline' ? 'Queue native drivers' : 'Expand all native'}
          </button>
        </div>
      </div>

      {/* High-Density Driver Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200/90 dark:border-slate-700/70 bg-white/70 dark:bg-slate-900/45">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200/90 dark:border-slate-700/80 text-xs font-medium text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-4">Subsystem</th>
              <th className="py-2.5 px-4">Active driver</th>
              <th className="py-2.5 px-4">State</th>
              <th className="py-2.5 px-4 text-right">Size delta</th>
              <th className="py-2.5 px-4 text-right">Gain</th>
              <th className="py-2.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
            {filteredDrivers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                  No drivers match the current filter.
                </td>
              </tr>
            ) : (
              filteredDrivers.map((drv) => {
                const isMeteredHeavy = connectivity === 'metered' && drv.footprintDeltaMB > 50;
                const activeDriverName =
                  drv.status === 'specialized'
                    ? drv.nativeDriver
                    : drv.status === 'pruned'
                      ? 'Removed (headless)'
                      : drv.genericDriver;

                return (
                  <tr
                    key={drv.id}
                    className="hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-2.5 px-4 align-middle">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {drv.subsystem}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs truncate">
                        {drv.description}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {activeDriverName}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          drv.status === 'specialized'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : drv.status === 'pruned'
                              ? 'text-slate-500 dark:text-slate-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {drv.status === 'specialized'
                          ? 'Native'
                          : drv.status === 'pruned'
                            ? 'Pruned'
                            : 'Generic seed'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {drv.status === 'specialized'
                        ? `+${drv.footprintDeltaMB} MB`
                        : drv.status === 'pruned'
                          ? `${Math.min(0, drv.footprintDeltaMB)} MB`
                          : '0 MB'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {drv.status === 'specialized' ? `+${drv.throughputGainPct}%` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {drv.status !== 'specialized' && drv.nativeDriver !== 'none' && (
                          <button
                            type="button"
                            onClick={() => onSetDriverStatus(drv.id, 'specialized')}
                            className="px-2.5 py-1 rounded-md font-medium bg-[#0067C0]/10 dark:bg-[#3B82F6]/15 text-[#0067C0] dark:text-[#60A5FA] hover:bg-[#0067C0]/20 transition-colors"
                          >
                            {connectivity === 'offline' || isMeteredHeavy ? 'Queue' : 'Upgrade'}
                          </button>
                        )}
                        {drv.status === 'specialized' && (
                          <button
                            type="button"
                            onClick={() => onSetDriverStatus(drv.id, 'generic')}
                            className="px-2.5 py-1 rounded-md font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/70 transition-colors"
                          >
                            Revert
                          </button>
                        )}
                        {!drv.critical && drv.status !== 'pruned' && (
                          <button
                            type="button"
                            onClick={() => onSetDriverStatus(drv.id, 'pruned')}
                            title="Prune module to save space"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                          >
                            <Scissors className="w-3 h-3" />
                            Prune
                          </button>
                        )}
                      </div>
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
