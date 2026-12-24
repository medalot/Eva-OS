import type {
  MinerBoardClass,
  MinerBoardState,
  MinerConfig,
  MinerPoolPreset,
  MinerTuningPreset,
} from '../types.ts';

export const MINER_POOL_PRESETS: Array<{
  id: MinerPoolPreset;
  label: string;
  host: string;
  port: number;
  note: string;
}> = [
  {
    id: 'public-pool',
    label: 'Public Pool (Solo)',
    host: 'public-pool.io',
    port: 21496,
    note: 'Open-source Stratum v1 solo pool commonly paired with NerdMiner & Bitaxe.',
  },
  {
    id: 'solo-ckpool',
    label: 'Solo CKPool',
    host: 'solo.ckpool.org',
    port: 3333,
    note: 'Low-latency solo Bitcoin Stratum v1 pool with 2% block fee on find.',
  },
  {
    id: 'nerdminers',
    label: 'NerdMiners Pool',
    host: 'pool.nerdminers.org',
    port: 3333,
    note: 'Lightweight pool tuned for low-difficulty ESP32 & CYD lottery boards.',
  },
  {
    id: 'custom',
    label: 'Custom Stratum v1',
    host: '',
    port: 3333,
    note: 'Point Eva directly at your own Umbrel/Start9 Public Pool or LAN Stratum proxy.',
  },
];

export const MINER_BOARD_TEMPLATES: Record<
  MinerBoardClass,
  {
    label: string;
    shortDesc: string;
    chip: string;
    baseHashrateHps: number;
    powerWatts: number;
    baseTempC: number;
    firmwareVersion: string;
    isAsicCompanion: boolean;
  }
> = {
  'nerdminer-cyd': {
    label: 'NerdMiner CYD (ESP32-2432S028)',
    shortDesc: 'Bare ESP32 · ~350 KH/s–1 MH/s · 2.8" TFT display',
    chip: 'ESP32-D0WDQ6 (520 KB SRAM)',
    baseHashrateHps: 680_000,
    powerWatts: 1.0,
    baseTempC: 41,
    firmwareVersion: 'eva-micro-1.8.1',
    isAsicCompanion: false,
  },
  'esp32s3-dongle': {
    label: 'ESP32-S3 USB Miner Dongle',
    shortDesc: 'Dual-core ESP32-S3 · ~850 KH/s–1.2 MH/s · 1.2 W',
    chip: 'ESP32-S3 (520 KB SRAM + 8 MB PSRAM)',
    baseHashrateHps: 980_000,
    powerWatts: 1.2,
    baseTempC: 44,
    firmwareVersion: 'eva-micro-1.8.1',
    isAsicCompanion: false,
  },
  'bitaxe-supra': {
    label: 'Bitaxe Supra (ESP32-S3 + BM1368)',
    shortDesc: 'ASIC companion · ~650 GH/s · ~14 W · PWM fan',
    chip: 'ESP32-S3 + BM1368 ASIC',
    baseHashrateHps: 650_000_000_000,
    powerWatts: 14,
    baseTempC: 57,
    firmwareVersion: 'axeos-eva-2.6.2',
    isAsicCompanion: true,
  },
  'bitaxe-gamma': {
    label: 'Bitaxe Gamma (ESP32-S3 + BM1370)',
    shortDesc: 'ASIC companion · ~1.15 TH/s · ~18 W · PWM fan',
    chip: 'ESP32-S3 + BM1370 ASIC',
    baseHashrateHps: 1_150_000_000_000,
    powerWatts: 18,
    baseTempC: 61,
    firmwareVersion: 'axeos-eva-2.6.2',
    isAsicCompanion: true,
  },
};

export const TUNING_MULTIPLIERS: Record<
  MinerTuningPreset,
  { label: string; hashFactor: number; powerFactor: number; tempOffset: number; note: string }
> = {
  eco: {
    label: 'Eco / Cool',
    hashFactor: 0.82,
    powerFactor: 0.72,
    tempOffset: -6,
    note: 'Lower voltage/clock for silent passive cooling and minimal draw.',
  },
  balanced: {
    label: 'Balanced',
    hashFactor: 1.0,
    powerFactor: 1.0,
    tempOffset: 0,
    note: 'Stock NerdMiner/AxeOS frequency curve with safe thermal headroom.',
  },
  max: {
    label: 'Max Hash',
    hashFactor: 1.18,
    powerFactor: 1.28,
    tempOffset: 7,
    note: 'Full 240 MHz ESP32 or tuned ASIC frequency (requires active fan on Bitaxe).',
  },
};

export const INITIAL_MINER_CONFIG: MinerConfig = {
  mode: 'solo_lottery',
  poolPreset: 'public-pool',
  poolHost: 'public-pool.io',
  poolPort: 21496,
  btcAddress: '',
  workerPrefix: 'eva-node',
  tuning: 'balanced',
  autoStartOnBoot: true,
  thermalCutoffC: 72,
};

export const INITIAL_MINER_BOARDS: MinerBoardState[] = [
  {
    id: 'board-cyd-01',
    name: 'NerdMiner CYD #1',
    boardClass: 'nerdminer-cyd',
    chip: MINER_BOARD_TEMPLATES['nerdminer-cyd'].chip,
    connection: 'simulated',
    portOrHost: '/dev/ttyUSB0 (preview)',
    firmwareVersion: MINER_BOARD_TEMPLATES['nerdminer-cyd'].firmwareVersion,
    status: 'mining',
    hashrateHps: 680_000,
    baseHashrateHps: MINER_BOARD_TEMPLATES['nerdminer-cyd'].baseHashrateHps,
    powerWatts: 1.0,
    tempC: 41,
    sharesAccepted: 14,
    sharesRejected: 0,
    bestDifficulty: 4.82,
    uptimeSeconds: 18420,
    workerName: 'eva-node.cyd1',
  },
  {
    id: 'board-bitaxe-01',
    name: 'Bitaxe Gamma #1',
    boardClass: 'bitaxe-gamma',
    chip: MINER_BOARD_TEMPLATES['bitaxe-gamma'].chip,
    connection: 'simulated',
    portOrHost: '192.168.1.42 (preview)',
    firmwareVersion: MINER_BOARD_TEMPLATES['bitaxe-gamma'].firmwareVersion,
    status: 'mining',
    hashrateHps: 1_150_000_000_000,
    baseHashrateHps: MINER_BOARD_TEMPLATES['bitaxe-gamma'].baseHashrateHps,
    powerWatts: 18.0,
    tempC: 61,
    sharesAccepted: 128,
    sharesRejected: 1,
    bestDifficulty: 18420.5,
    uptimeSeconds: 42910,
    workerName: 'eva-node.gamma1',
  },
];

export function formatHashrate(hps: number): string {
  if (!Number.isFinite(hps) || hps <= 0) return '0 H/s';
  if (hps >= 1e12) return `${(hps / 1e12).toFixed(2)} TH/s`;
  if (hps >= 1e9) return `${(hps / 1e9).toFixed(1)} GH/s`;
  if (hps >= 1e6) return `${(hps / 1e6).toFixed(2)} MH/s`;
  if (hps >= 1e3) return `${(hps / 1e3).toFixed(1)} KH/s`;
  return `${Math.round(hps)} H/s`;
}

export function formatUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return `${d}d ${h % 24}h`;
  }
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

export function formatDifficulty(diff: number): string {
  if (!Number.isFinite(diff) || diff <= 0) return '0';
  if (diff >= 1e9) return `${(diff / 1e9).toFixed(2)}G`;
  if (diff >= 1e6) return `${(diff / 1e6).toFixed(2)}M`;
  if (diff >= 1e3) return `${(diff / 1e3).toFixed(2)}K`;
  return diff.toFixed(2);
}

export function isValidBtcAddress(addr: string): boolean {
  const trimmed = addr.trim();
  if (!trimmed) return false;
  return /^(bc1[a-zA-HJ-NP-Z0-9]{25,87}|tb1[a-zA-HJ-NP-Z0-9]{25,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(
    trimmed
  );
}

export function createBoardFromTemplate(
  boardClass: MinerBoardClass,
  workerPrefix: string,
  index: number,
  customName?: string,
  connection: MinerBoardState['connection'] = 'simulated',
  portOrHost?: string
): MinerBoardState {
  const tpl = MINER_BOARD_TEMPLATES[boardClass];
  const shortTag = boardClass === 'nerdminer-cyd' ? 'cyd' : boardClass === 'esp32s3-dongle' ? 's3' : boardClass === 'bitaxe-supra' ? 'supra' : 'gamma';
  return {
    id: `board-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: customName?.trim() || `${tpl.label.split(' (')[0]} #${index}`,
    boardClass,
    chip: tpl.chip,
    connection,
    portOrHost:
      portOrHost?.trim() ||
      (tpl.isAsicCompanion ? `192.168.1.${50 + index} (preview)` : `/dev/ttyUSB${Math.max(0, index - 1)} (preview)`),
    firmwareVersion: tpl.firmwareVersion,
    status: 'paused',
    hashrateHps: 0,
    baseHashrateHps: tpl.baseHashrateHps,
    powerWatts: 0.2,
    tempC: 30,
    sharesAccepted: 0,
    sharesRejected: 0,
    bestDifficulty: 0,
    uptimeSeconds: 0,
    workerName: `${workerPrefix || 'eva-node'}.${shortTag}${index}`,
  };
}
