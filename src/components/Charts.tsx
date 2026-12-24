import type { HardwareProfile, OptimizationObjective } from '../types.ts';
import { computeProfileMetrics, SEED_IMAGE_MB } from '../data/presets.ts';

interface FootprintChartProps {
  profiles: HardwareProfile[];
  activeId: string;
  objective: OptimizationObjective;
  onSelect: (id: string) => void;
}

export function FootprintScalingChart({
  profiles,
  activeId,
  objective,
  onSelect,
}: FootprintChartProps) {
  const rows = profiles.map((p) => {
    const m = computeProfileMetrics(p, objective);
    return {
      id: p.id,
      name: p.name.replace('This Host ', 'Host '),
      seed: SEED_IMAGE_MB,
      expanded: m.footprintMB,
      ram: m.idleRamMB,
      specRatio: m.specializationRatio,
    };
  });

  const maxSize = Math.max(250, ...rows.map((r) => r.expanded));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Adaptive Footprint Scaling
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Every target boots from the same 42 MB generic seed and expands strictly for detected silicon.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-slate-400 dark:bg-slate-600" />
            Generic seed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[#2563EB]" />
            Expanded image
          </span>
        </div>
      </div>

      <div className="space-y-3 pt-1">
        {rows.map((row) => {
          const isActive = row.id === activeId;
          const seedPct = Math.max(3, (row.seed / maxSize) * 100);
          const expandedPct = Math.max(seedPct, (row.expanded / maxSize) * 100);

          return (
            <button
              key={row.id}
              type="button"
              onClick={() => onSelect(row.id)}
              className={`w-full text-left py-2.5 px-3 rounded-lg transition-colors border ${
                isActive
                  ? 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700'
                  : 'border-transparent hover:bg-slate-100/50 dark:hover:bg-slate-800/30'
              }`}
            >
              <div className="flex items-baseline justify-between gap-4 mb-1.5">
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {row.name}
                  {isActive && (
                    <span className="ml-2 text-xs font-normal text-[#2563EB] dark:text-[#60A5FA]">
                      Selected
                    </span>
                  )}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                  {row.seed} MB → {row.expanded} MB
                  <span className="text-slate-400 dark:text-slate-500"> · {row.ram} MB RAM</span>
                </span>
              </div>
              <div className="relative h-2.5 w-full rounded-[3px] bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-[#2563EB] transition-all duration-300 rounded-[3px]"
                  style={{ width: `${expandedPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-slate-400 dark:bg-slate-500 transition-all duration-300 rounded-l-[3px]"
                  style={{ width: `${seedPct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface EfficiencyCurveProps {
  objective: OptimizationObjective;
  specializationRatio: number;
  baseWatts: number;
  currentWatts: number;
  efficiencyMultiplier: number;
}

export function EfficiencyCurveChart({
  objective,
  specializationRatio,
  baseWatts,
  currentWatts,
  efficiencyMultiplier,
}: EfficiencyCurveProps) {
  const width = 520;
  const height = 180;
  const padL = 38;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const loadPoints = [0, 20, 40, 60, 80, 100];
  const genericCurve = loadPoints.map((x) => {
    const y = Math.min(100, 14 + x * 0.62 - Math.pow(x / 100, 2) * 8);
    return { x, y };
  });

  const bonus = (efficiencyMultiplier - 1) * 32 + specializationRatio * 0.14;
  const objBoost =
    objective === 'max_performance' ? 14 : objective === 'power_saver' ? 4 : objective === 'min_footprint' ? 6 : 9;

  const tunedCurve = loadPoints.map((x) => {
    const y = Math.min(100, 14 + x * 0.68 + (x > 0 ? (bonus + objBoost) * (x / 100) : 0));
    return { x, y };
  });

  const toSvg = (pt: { x: number; y: number }) => ({
    sx: padL + (pt.x / 100) * plotW,
    sy: padT + plotH - (pt.y / 100) * plotH,
  });

  const makePath = (pts: Array<{ x: number; y: number }>) =>
    pts
      .map((p, idx) => {
        const { sx, sy } = toSvg(p);
        return `${idx === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
      })
      .join(' ');

  const areaPath = `${makePath(tunedCurve)} L ${(padL + plotW).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Projected throughput efficiency across load (generic seed vs active Eva OS profile)
        </span>
        <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
          Idle {currentWatts.toFixed(1)}W / {baseWatts}W TDP
        </span>
      </div>
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto max-h-[210px]" role="img" aria-label="Projected throughput efficiency chart">
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = padT + plotH - (tick / 100) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                >
                  {tick}
                </text>
              </g>
            );
          })}
          {loadPoints.map((tick) => {
            const x = padL + (tick / 100) * plotW;
            return (
              <text
                key={tick}
                x={x}
                y={height - 8}
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
              >
                {tick}%
              </text>
            );
          })}
          <path d={areaPath} className="fill-[#2563EB]/10 dark:fill-[#3B82F6]/12" />
          <path
            d={makePath(genericCurve)}
            fill="none"
            className="stroke-slate-400 dark:stroke-slate-500"
            strokeWidth={1.75}
            strokeDasharray="4 4"
          />
          <path
            d={makePath(tunedCurve)}
            fill="none"
            className="stroke-[#2563EB] dark:stroke-[#60A5FA]"
            strokeWidth={2.25}
          />
        </svg>
      </div>
      <div className="flex items-center gap-5 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-0 border-t-2 border-dashed border-slate-400 dark:border-slate-500" />
          Generic seed baseline
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-0.5 bg-[#2563EB] dark:bg-[#60A5FA]" />
          Active tuned profile ({efficiencyMultiplier.toFixed(2)}×)
        </span>
      </div>
    </div>
  );
}
