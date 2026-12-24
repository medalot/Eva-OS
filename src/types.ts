export type NavSection = 'overview' | 'hardware' | 'evolution' | 'compat' | 'browser' | 'optimizer' | 'miner' | 'console';

export type ConnectivityMode = 'online' | 'metered' | 'offline';

export type DeploymentMode = 'all-in-one' | 'standard' | 'on-the-go' | 'hud' | 'seedling';

export type InputMode = 'auto' | 'mouse' | 'touch';

export type ShellStyle = 'win11' | 'win10' | 'macos' | 'gaming';

export const SHELL_STYLE_STORAGE_KEY = 'eva-shell-style-v1';

export const SHELL_STYLE_OPTIONS: Array<{
  id: ShellStyle;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  { id: 'win11', label: 'Windows 11', shortLabel: 'Win 11', description: 'Centered Mica taskbar & rounded windows' },
  { id: 'win10', label: 'Windows 10', shortLabel: 'Win 10', description: 'Classic left-aligned flat taskbar & sharp frames' },
  { id: 'macos', label: 'macOS Desktop', shortLabel: 'macOS', description: 'Top menu bar, traffic lights & floating dock' },
  { id: 'gaming', label: 'Gaming Pass', shortLabel: 'Gaming', description: 'Full-screen console & cloud stream library' },
];

export interface QueuedSyncItem {
  id: string;
  title: string;
  category: 'driver' | 'update' | 'evolution' | 'tuning' | 'compat' | 'firmware';
  sizeMB: number;
  queuedAt: string;
  payload?: {
    type:
      | 'upgrade_driver'
      | 'upgrade_all_drivers'
      | 'apply_update'
      | 'install_compat'
      | 'apply_device_update'
      | 'apply_all_device_updates';
    driverId?: string;
    buildLabel?: string;
    compatId?: string;
    deviceUpdateId?: string;
  };
}

export interface WindowInstance {
  id: NavSection;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
}

export interface ToastMessage {
  id: string;
  title: string;
  body: string;
  tone: 'info' | 'success' | 'warning';
}

export type Architecture = 'arm64' | 'x86_64' | 'riscv64' | string;

export type DriverStatus = 'generic' | 'specialized' | 'pruned';

export type OptimizationObjective = 'balanced' | 'max_performance' | 'min_footprint' | 'power_saver';

export type BootSlotId = 'A' | 'B';

export interface DriverModule {
  id: string;
  subsystem: string;
  genericDriver: string;
  nativeDriver: string;
  status: DriverStatus;
  baseSizeMB: number;
  footprintDeltaMB: number; // positive when specialized adds size, negative if pruned
  ramDeltaMB: number;
  throughputGainPct: number;
  description: string;
  critical: boolean;
}

export interface TuningParameter {
  key: string;
  category: 'cpu' | 'memory' | 'io' | 'network' | 'accelerator' | 'power';
  previousValue: string;
  value: string;
  rationale: string;
}

export interface HardwareProfile {
  id: string;
  name: string;
  tierLabel: string;
  formFactor: string;
  arch: Architecture;
  cpuModel: string;
  cpuCores: number;
  ramGB: number;
  accelerator: string;
  storage: string;
  network: string;
  powerWatts: number;
  seedSizeMB: number;
  baseIdleRamMB: number;
  baseBootMs: number;
  imageUrl?: string;
  isLiveHost?: boolean;
  isCustom?: boolean;
  drivers: DriverModule[];
  defaultTuning: TuningParameter[];
}

export interface EvolutionPlan {
  planTitle: string;
  summary: string;
  recommendedKernelFlags: string[];
  driverActions: Array<{
    driverId: string;
    action: 'upgrade' | 'prune' | 'keep_generic';
    reason: string;
  }>;
  expandedModules: Array<{
    name: string;
    sizeMB: number;
    purpose: string;
  }>;
  projectedFootprintMB: number;
  projectedIdleRamMB: number;
  estimatedEfficiencyGainPct: number;
  estimatedBootMs: number;
  verificationSteps: string[];
}

export interface TuningPatch {
  profileName: string;
  summary: string;
  parameters: Array<{
    key: string;
    category: 'cpu' | 'memory' | 'io' | 'network' | 'accelerator' | 'power';
    previousValue: string;
    newValue: string;
    rationale: string;
  }>;
  expectedLatencyDeltaPct: number;
  expectedPowerDeltaPct: number;
  expectedRamSavedMB: number;
  safetyGuardrail: string;
}

export interface BootSlotState {
  id: BootSlotId;
  active: boolean;
  buildLabel: string;
  kernelLine: string;
  footprintMB: number;
  idleRamMB: number;
  verifiedAt: string;
  health: 'verified' | 'staged' | 'standby';
}

export interface UpdateHistoryEntry {
  id: string;
  timestamp: string;
  slot: BootSlotId;
  action: string;
  summary: string;
  deltaMB: number;
  reversible: boolean;
}

export interface HostInspection {
  hostname: string;
  platform: string;
  arch: string;
  kernelRelease: string;
  cpuModel: string;
  cpuCores: number;
  cpuSpeedMHz: number;
  ramTotalGB: number;
  ramFreeGB: number;
  uptimeSeconds: number;
  loadAvg1m: number;
  nodeVersion: string;
  endianness: string;
}

export interface ShellAction {
  type:
    | 'set_objective'
    | 'upgrade_driver'
    | 'prune_driver'
    | 'upgrade_all_drivers'
    | 'switch_slot'
    | 'stage_update'
    | 'start_mining'
    | 'stop_mining'
    | 'set_miner_mode';
  target?: string;
  value?: string;
  label: string;
}

export interface ConsoleEntry {
  id: string;
  kind: 'input' | 'output' | 'error' | 'system';
  text: string;
  timestamp: string;
  actions?: ShellAction[];
  applied?: boolean;
}

export type AppEcosystem = 'windows' | 'linux' | 'android' | 'web' | 'container' | 'macos';

export interface CompatRuntime {
  id: string;
  name: string;
  category: string;
  ecosystem?: AppEcosystem;
  formats?: string[];
  version: string;
  sizeMB: number;
  ramOverheadMB: number;
  installed: boolean;
  arches: string[];
  description: string;
  requires: string[];
  envHint: string;
}

export interface CompatAdvice {
  appName: string;
  recommendedRunner: string;
  requiredRuntimes: string[];
  rating: 'Native-like' | 'Playable / Tuned' | 'Partial / VM Suggested' | 'Hardware Limited';
  launchCommand: string;
  envVars: string[];
  notes: string;
  estimatedRamMB: number;
}

export type ScalingTierId =
  | 'nano'
  | 'compact'
  | 'balanced'
  | 'desktop'
  | 'workstation'
  | 'server'
  | 'cluster';

export interface ResourceScalingPlan {
  tierId: ScalingTierId;
  tierLabel: string;
  summary: string;
  cpuCores: number;
  ramGB: number;
  memory: {
    osCoreMB: number;
    pageCacheGB: number;
    zswapPct: number;
    zswapPoolGB: number;
    aiHeadroomGB: number;
    winCompatBudgetGB: number;
    hugepageSize: string;
    hugepagesCount: number;
    hugepagesLabel: string;
    vmSwappiness: number;
    vfsCachePressure: number;
    maxModelClass: string;
  };
  compute: {
    systemCores: number;
    appCores: number;
    aiThreads: number;
    ioQueues: number;
    netRmemMaxBytes: number;
    netRmemMaxLabel: string;
    governor: string;
    maxConcurrentWinApps: number;
    numaAware: boolean;
    irqBalance: boolean;
  };
  footprintCapMB: number;
  kernelFlags: string[];
}

export type DeviceUpdateCategory =
  | 'cpu'
  | 'gpu'
  | 'chipset'
  | 'storage'
  | 'network'
  | 'firmware'
  | 'npu'
  | 'audio';

export type DeviceUpdateSeverity = 'security' | 'performance' | 'stability';

export type DeviceUpdateStatus = 'update_available' | 'up_to_date' | 'queued';

export interface DeviceFirmwarePackage {
  id: string;
  component: string;
  category: DeviceUpdateCategory;
  vendor: string;
  currentVersion: string;
  availableVersion: string;
  sizeMB: number;
  severity: DeviceUpdateSeverity;
  status: DeviceUpdateStatus;
  releaseNotes: string;
  rebootRequired: boolean;
  signatureId: string;
  lastChecked: string;
}

export interface BrowserSecurityReport {
  url: string;
  hostname: string;
  isHttps: boolean;
  reachable: boolean;
  statusCode: number | null;
  grade: 'A' | 'B' | 'C' | 'Blocked' | 'Offline';
  embeddable: boolean;
  embedReason: string | null;
  checkedAt: string;
  error?: string;
  headers: {
    hsts: boolean;
    csp: boolean;
    xContentTypeOptions: boolean;
    referrerPolicy: string | null;
    permissionsPolicy: boolean;
    xFrameOptions: string | null;
  };
}

export type MinerBoardClass = 'nerdminer-cyd' | 'esp32s3-dongle' | 'bitaxe-supra' | 'bitaxe-gamma';

export type MinerPoolPreset = 'public-pool' | 'solo-ckpool' | 'nerdminers' | 'custom';

export type MinerTuningPreset = 'eco' | 'balanced' | 'max';

export interface MinerBoardState {
  id: string;
  name: string;
  boardClass: MinerBoardClass;
  chip: string;
  connection: 'simulated' | 'usb-serial' | 'lan-axeos';
  portOrHost: string;
  firmwareVersion: string;
  status: 'mining' | 'paused' | 'offline';
  hashrateHps: number;
  baseHashrateHps: number;
  powerWatts: number;
  tempC: number;
  sharesAccepted: number;
  sharesRejected: number;
  bestDifficulty: number;
  uptimeSeconds: number;
  workerName: string;
}

export interface MinerConfig {
  mode: 'solo_lottery' | 'pooled';
  poolPreset: MinerPoolPreset;
  poolHost: string;
  poolPort: number;
  btcAddress: string;
  workerPrefix: string;
  tuning: MinerTuningPreset;
  autoStartOnBoot: boolean;
  thermalCutoffC: number;
}

export type EvaLearningSource = 'feedback' | 'plan' | 'tuning' | 'driver' | 'voice' | 'shell' | 'manual';

export interface EvaLearningEntry {
  id: string;
  timestamp: string;
  source: EvaLearningSource;
  category: 'preference' | 'hardware' | 'thermal' | 'power' | 'app' | 'workflow';
  rule: string;
  confidence: number; // 0..100
  deviceId?: string;
  deviceName?: string;
  pinned?: boolean;
  rating?: 'up' | 'down';
}
