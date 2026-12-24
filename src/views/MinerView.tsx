import { useState } from 'react';
import {
  Activity,
  Cpu,
  Download,
  Flame,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Usb,
  Zap,
  AlertTriangle,
  CheckCircle2,
  Terminal,
  Copy,
  Check,
} from 'lucide-react';
import type {
  ConnectivityMode,
  MinerBoardClass,
  MinerBoardState,
  MinerConfig,
  MinerPoolPreset,
  MinerTuningPreset,
} from '../types.ts';
import {
  formatDifficulty,
  formatHashrate,
  formatUptime,
  isValidBtcAddress,
  MINER_BOARD_TEMPLATES,
  MINER_POOL_PRESETS,
  TUNING_MULTIPLIERS,
} from '../data/miner.ts';

interface MinerViewProps {
  boards: MinerBoardState[];
  config: MinerConfig;
  connectivity: ConnectivityMode;
  onUpdateConfig: (next: MinerConfig) => void;
  onStartAll: () => void;
  onPauseAll: () => void;
  onToggleBoard: (boardId: string) => void;
  onRebootBoard: (boardId: string) => void;
  onRemoveBoard: (boardId: string) => void;
  onAddBoard: (boardClass: MinerBoardClass, customName: string, connection?: MinerBoardState['connection'], portOrHost?: string) => void;
  onApplyToFleet: () => void;
  onNotify: (title: string, body: string, tone?: 'info' | 'success' | 'warning') => void;
  onOpenConsole: () => void;
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface SerialPortLike {
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
}

export function MinerView({
  boards,
  config,
  connectivity,
  onUpdateConfig,
  onStartAll,
  onPauseAll,
  onToggleBoard,
  onRebootBoard,
  onRemoveBoard,
  onAddBoard,
  onApplyToFleet,
  onNotify,
  onOpenConsole,
}: MinerViewProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newBoardClass, setNewBoardClass] = useState<MinerBoardClass>('nerdminer-cyd');
  const [newBoardName, setNewBoardName] = useState('');
  const [newBoardHost, setNewBoardHost] = useState('');
  const [bundleBusy, setBundleBusy] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [bundleResult, setBundleResult] = useState<{
    configJson: string;
    flashSh: string;
    bridgePy: string;
    systemdUnit: string;
    platformioIni: string;
  } | null>(null);

  const activeBoards = boards.filter((b) => b.status === 'mining');
  const totalHashrateHps = activeBoards.reduce((sum, b) => sum + b.hashrateHps, 0);
  const totalPowerWatts = boards.reduce((sum, b) => sum + (b.status === 'mining' ? b.powerWatts : 0.2), 0);
  const totalShares = boards.reduce((sum, b) => sum + b.sharesAccepted, 0);
  const peakDiff = boards.reduce((max, b) => Math.max(max, b.bestDifficulty), 0);
  const addressTrimmed = config.btcAddress.trim();
  const addressValid = isValidBtcAddress(addressTrimmed);

  const flashPreviewCmd = `sh flash-esp32.sh --pool ${config.poolHost || 'public-pool.io'}:${config.poolPort} --worker ${config.workerPrefix || 'eva-node'}${addressTrimmed ? ` --btc ${addressTrimmed}` : ''}`;

  const handlePoolPreset = (presetId: MinerPoolPreset) => {
    const preset = MINER_POOL_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onUpdateConfig({
      ...config,
      poolPreset: presetId,
      poolHost: preset.id === 'custom' ? config.poolHost : preset.host,
      poolPort: preset.port,
    });
  };

  const handleDetectUsbSerial = async () => {
    const nav = navigator as Navigator & {
      serial?: {
        requestPort: (opts?: { filters?: Array<{ usbVendorId?: number }> }) => Promise<SerialPortLike>;
      };
    };
    if (!nav.serial?.requestPort) {
      onNotify(
        'Web Serial unavailable',
        'Use Chrome/Edge locally or run eva-miner-bridge.py on Eva OS to auto-detect /dev/ttyUSB* & /dev/ttyACM* ESP32 boards.',
        'warning'
      );
      return;
    }

    try {
      const port = await nav.serial.requestPort({
        filters: [{ usbVendorId: 0x303a }, { usbVendorId: 0x10c4 }, { usbVendorId: 0x1a86 }],
      });
      const info = port.getInfo?.();
      const vidHex = info?.usbVendorId ? `0x${info.usbVendorId.toString(16)}` : 'USB-serial';
      const detectedClass: MinerBoardClass = info?.usbVendorId === 0x303a ? 'esp32s3-dongle' : 'nerdminer-cyd';
      onAddBoard(detectedClass, `ESP32 Serial (${vidHex})`, 'usb-serial', `web-serial:${vidHex}`);
      onNotify(
        'USB-serial board linked',
        `Detected Espressif/UART device (${vidHex}). Flash the Eva Micro bundle to start live Stratum v1 hashing.`,
        'success'
      );
    } catch {
      onNotify('Selection canceled', 'No USB-serial board was selected.', 'info');
    }
  };

  const handleGenerateBundle = async () => {
    setBundleBusy(true);
    try {
      const res = await fetch('/api/miner/bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config, boards }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to build ESP32 mining bundle.');
      setBundleResult(data.bundle);
      onNotify(
        'Flash & bridge bundle ready',
        'Generated eva-miner-config.json, flash-esp32.sh, eva-miner-bridge.py, and systemd unit.',
        'success'
      );
    } catch (err) {
      onNotify(
        'Bundle error',
        err instanceof Error ? err.message : 'Unable to generate mining bundle.',
        'warning'
      );
    } finally {
      setBundleBusy(false);
    }
  };

  const handleCopyCmd = async () => {
    try {
      await navigator.clipboard.writeText(flashPreviewCmd);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      onNotify('Copy failed', 'Select the flash command text manually to copy.', 'info');
    }
  };

  const handleCreateBoard = () => {
    onAddBoard(newBoardClass, newBoardName, undefined, newBoardHost);
    setNewBoardName('');
    setNewBoardHost('');
    setShowAddForm(false);
  };

  return (
    <div className="p-5 sm:p-6 space-y-5 text-slate-900 dark:text-slate-100">
      {/* Header & Primary Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Eva Bitcoin Miner Orchestrator
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl">
            Manage ESP32 solo miners (NerdMiner / CYD, ESP32-S3) and Bitaxe-class ASIC companions over Stratum v1, USB-serial, and LAN.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onStartAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] text-white transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            Start all
          </button>
          <button
            type="button"
            onClick={onPauseAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/80 dark:bg-slate-800/80 border border-slate-300/80 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors"
          >
            <Pause className="w-3.5 h-3.5" />
            Pause all
          </button>
          <button
            type="button"
            onClick={handleDetectUsbSerial}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/80 dark:bg-slate-800/80 border border-slate-300/80 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors"
          >
            <Usb className="w-3.5 h-3.5" />
            Detect USB Serial
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/80 dark:bg-slate-800/80 border border-slate-300/80 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add board
          </button>
          <button
            type="button"
            onClick={handleGenerateBundle}
            disabled={bundleBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <Download className="w-3.5 h-3.5" />
            {bundleBusy ? 'Building...' : 'Flash & bridge bundle'}
          </button>
        </div>
      </div>

      {/* Honest Preview / Hardware Bridge Notice */}
      <div className="p-3.5 rounded-xl bg-amber-50/85 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="leading-relaxed">
          <span className="font-semibold">Hardware bridge note:</span> Board telemetry shown below is simulated inside the web preview until real ESP32/Bitaxe hardware is connected via <span className="font-mono">Detect USB Serial</span> or the downloadable <span className="font-mono">eva-miner-bridge.py</span> daemon on an Eva OS host. Bare ESP32 miners (~350 KH/s–1 MH/s) are low-power lottery/educational miners, not profitable industrial ASICs.
          {connectivity === 'offline' && (
            <span className="block mt-1 font-medium">
              Currently offline: boards will queue Stratum config changes until network access returns.
            </span>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <Activity className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA]" />
            Total hashrate
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums mt-1">
            {formatHashrate(totalHashrateHps)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {config.mode === 'solo_lottery' ? 'Solo lottery mode' : 'Pooled Stratum v1'}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            Power draw
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums mt-1">
            {totalPowerWatts.toFixed(1)} W
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {TUNING_MULTIPLIERS[config.tuning].label} envelope
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <Cpu className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Active miners
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums mt-1">
            {activeBoards.length} / {boards.length}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Cutoff at {config.thermalCutoffC}°C
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <Flame className="w-3.5 h-3.5 text-orange-500" />
            Shares / Best diff
          </div>
          <div className="text-xl font-semibold font-mono tabular-nums mt-1">
            {totalShares} <span className="text-sm font-normal text-slate-500 dark:text-slate-400">/ {formatDifficulty(peakDiff)}</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Preview telemetry
          </div>
        </div>
      </div>

      {/* Optional Add Board Drawer */}
      {showAddForm && (
        <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-[#0067C0]/35 dark:border-[#60A5FA]/35 space-y-3">
          <div className="text-xs font-semibold">Add ESP32 / Bitaxe mining board</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Board template</label>
              <select
                value={newBoardClass}
                onChange={(e) => setNewBoardClass(e.target.value as MinerBoardClass)}
                className="w-full h-9 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700"
              >
                {Object.entries(MINER_BOARD_TEMPLATES).map(([id, tpl]) => (
                  <option key={id} value={id}>
                    {tpl.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Display name</label>
              <input
                type="text"
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                placeholder="e.g. Desk CYD Miner"
                className="w-full h-9 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Serial port or LAN IP (optional)</label>
              <input
                type="text"
                value={newBoardHost}
                onChange={(e) => setNewBoardHost(e.target.value)}
                placeholder="/dev/ttyUSB1 or 192.168.1.55"
                className="w-full h-9 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {MINER_BOARD_TEMPLATES[newBoardClass].shortDesc}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700/60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateBoard}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] text-white"
              >
                Add to fleet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Downloadable Bundle Output */}
      {bundleResult && (
        <div className="p-4 rounded-xl bg-slate-900 dark:bg-slate-950 text-slate-100 border border-slate-700 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white">Real ESP32 & Bitaxe deployment bundle ready</div>
              <div className="text-[11px] text-slate-400">
                Download these files to flash physical hardware with esptool and run Eva’s LAN/USB bridge daemon.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBundleResult(null)}
              className="text-[11px] text-slate-400 hover:text-white self-start sm:self-auto"
            >
              Dismiss
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadTextFile('eva-miner-config.json', bundleResult.configJson, 'application/json')}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 border border-slate-600"
            >
              eva-miner-config.json
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('flash-esp32.sh', bundleResult.flashSh, 'text/x-shellscript')}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 border border-slate-600"
            >
              flash-esp32.sh
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('eva-miner-bridge.py', bundleResult.bridgePy, 'text/x-python')}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 border border-slate-600"
            >
              eva-miner-bridge.py
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('eva-miner-bridge.service', bundleResult.systemdUnit, 'text/plain')}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 border border-slate-600"
            >
              eva-miner-bridge.service
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('platformio.ini', bundleResult.platformioIni, 'text/plain')}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 border border-slate-600"
            >
              platformio.ini
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800">
            <code className="text-[11px] font-mono text-sky-300 truncate">{flashPreviewCmd}</code>
            <button
              type="button"
              onClick={handleCopyCmd}
              className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white shrink-0"
            >
              {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCmd ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      {/* Main Split: Fleet + Stratum Config */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Connected Miner Boards */}
        <section className="xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Mining fleet ({boards.length})</h2>
            <button
              type="button"
              onClick={onOpenConsole}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline"
            >
              <Terminal className="w-3.5 h-3.5" />
              Open Eva shell
            </button>
          </div>

          {boards.length === 0 ? (
            <div className="p-8 rounded-xl bg-white/60 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">No miner boards configured</div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Add a NerdMiner CYD, ESP32-S3 dongle, or Bitaxe board, or click Detect USB Serial.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {boards.map((board) => {
                const isMining = board.status === 'mining';
                const overTemp = board.tempC >= config.thermalCutoffC - 4;
                return (
                  <div
                    key={board.id}
                    className="p-4 rounded-xl bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isMining ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          <h3 className="text-sm font-semibold truncate">{board.name}</h3>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono truncate">
                          {board.chip} · {board.portOrHost} · {board.firmwareVersion}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleBoard(board.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                            isMining
                              ? 'bg-slate-200/80 dark:bg-slate-700/70 hover:bg-slate-300/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
                              : 'bg-[#0067C0] hover:bg-[#005BA1] text-white'
                          }`}
                        >
                          {isMining ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          {isMining ? 'Pause' : 'Mine'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRebootBoard(board.id)}
                          title="Reboot miner"
                          className="p-1.5 rounded-lg bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBoard(board.id)}
                          title="Remove board"
                          className="p-1.5 rounded-lg bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/50 text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Hashrate</div>
                        <div className="font-mono font-semibold tabular-nums">
                          {isMining ? formatHashrate(board.hashrateHps) : '0 H/s'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Power</div>
                        <div className="font-mono tabular-nums">{board.powerWatts.toFixed(1)} W</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Temp</div>
                        <div
                          className={`font-mono tabular-nums ${
                            overTemp ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''
                          }`}
                        >
                          {board.tempC.toFixed(0)}°C
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Shares / Best</div>
                        <div className="font-mono tabular-nums">
                          {board.sharesAccepted} / {formatDifficulty(board.bestDifficulty)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Uptime</div>
                        <div className="font-mono tabular-nums">{formatUptime(board.uptimeSeconds)}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Stratum v1 & Tuning Configuration */}
        <section className="xl:col-span-5 p-4 rounded-xl bg-white/75 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70 space-y-4 h-fit">
          <div>
            <h2 className="text-sm font-semibold">Stratum v1 & payout configuration</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Eva pushes these pool, payout, and thermal guardrails to every linked ESP32 or Bitaxe board.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'solo_lottery', label: 'Solo lottery' },
                { id: 'pooled', label: 'Pooled mining' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateConfig({ ...config, mode: opt.id })}
                className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                  config.mode === opt.id
                    ? 'bg-[#0067C0] text-white border-[#0067C0]'
                    : 'bg-white/70 dark:bg-slate-900/60 border-slate-300/70 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Pool preset
            </label>
            <select
              value={config.poolPreset}
              onChange={(e) => handlePoolPreset(e.target.value as MinerPoolPreset)}
              className="w-full h-9 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700"
            >
              {MINER_POOL_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} {p.host ? `(${p.host}:${p.port})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Stratum host
              </label>
              <input
                type="text"
                value={config.poolHost}
                onChange={(e) => onUpdateConfig({ ...config, poolPreset: 'custom', poolHost: e.target.value })}
                placeholder="public-pool.io"
                className="w-full h-9 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Port
              </label>
              <input
                type="number"
                value={config.poolPort}
                onChange={(e) =>
                  onUpdateConfig({ ...config, poolPort: Math.max(1, Math.min(65535, Number(e.target.value) || 3333)) })
                }
                className="w-full h-9 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Bitcoin payout address
              </label>
              {addressTrimmed && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                    addressValid ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {addressValid ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                  {addressValid ? 'Valid format' : 'Check BTC address'}
                </span>
              )}
            </div>
            <input
              type="text"
              value={config.btcAddress}
              onChange={(e) => onUpdateConfig({ ...config, btcAddress: e.target.value })}
              placeholder="bc1q..."
              className="w-full h-9 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Worker prefix
              </label>
              <input
                type="text"
                value={config.workerPrefix}
                onChange={(e) => onUpdateConfig({ ...config, workerPrefix: e.target.value })}
                placeholder="eva-node"
                className="w-full h-9 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Thermal cutoff (°C)
              </label>
              <input
                type="number"
                min={50}
                max={85}
                value={config.thermalCutoffC}
                onChange={(e) =>
                  onUpdateConfig({ ...config, thermalCutoffC: Math.max(50, Math.min(85, Number(e.target.value) || 72)) })
                }
                className="w-full h-9 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Clock & cooling profile
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['eco', 'balanced', 'max'] as MinerTuningPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateConfig({ ...config, tuning: preset })}
                  className={`py-2 px-2 rounded-lg border text-[11px] font-medium transition-colors ${
                    config.tuning === preset
                      ? 'bg-[#0067C0]/12 dark:bg-[#3B82F6]/20 border-[#0067C0] dark:border-[#60A5FA] text-[#0067C0] dark:text-[#93C5FD]'
                      : 'bg-white/60 dark:bg-slate-900/50 border-slate-300/70 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {TUNING_MULTIPLIERS[preset].label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
              {TUNING_MULTIPLIERS[config.tuning].note}
            </p>
          </div>

          <label className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-slate-200/70 dark:border-slate-700/60 cursor-pointer">
            <span>Auto-start mining bridge on Eva OS boot</span>
            <input
              type="checkbox"
              checked={config.autoStartOnBoot}
              onChange={(e) => onUpdateConfig({ ...config, autoStartOnBoot: e.target.checked })}
              className="rounded border-slate-300 text-[#0067C0] focus:ring-[#0067C0]"
            />
          </label>

          <button
            type="button"
            onClick={onApplyToFleet}
            className="w-full py-2 px-3 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] text-white transition-colors"
          >
            Apply Stratum & tuning to all boards
          </button>
        </section>
      </div>
    </div>
  );
}
