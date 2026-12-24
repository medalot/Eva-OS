export interface ServerScalingPlan {
  tierId: string;
  tierLabel: string;
  cpuCores: number;
  ramGB: number;
  zswapPct: number;
  swappiness: number;
  vfsCachePressure: number;
  aiThreads: number;
  ioQueues: number;
  netRmemMaxBytes: number;
  winCompatBudgetGB: number;
  aiHeadroomGB: number;
  hugepages: string;
  maxConcurrentWinApps: number;
  governor: string;
  numaAware: boolean;
}

export function computeServerScalingPlan(
  rawCores: unknown,
  rawRamGB: unknown,
  objective = 'balanced'
): ServerScalingPlan {
  const cpuCores = Math.max(1, Math.min(1024, Math.round(Number(rawCores) || 1)));
  const ramGB = Math.max(0.5, Math.min(8192, Number(rawRamGB) || 1));
  const tierOrder = ['nano', 'compact', 'balanced', 'desktop', 'workstation', 'server', 'cluster'];
  const coreRank =
    cpuCores <= 2 ? 0 : cpuCores <= 4 ? 1 : cpuCores <= 10 ? 2 : cpuCores <= 20 ? 3 : cpuCores <= 48 ? 4 : cpuCores <= 128 ? 5 : 6;
  const ramRank =
    ramGB <= 2 ? 0 : ramGB <= 8 ? 1 : ramGB <= 20 ? 2 : ramGB <= 64 ? 3 : ramGB <= 192 ? 4 : ramGB <= 512 ? 5 : 6;
  const combinedRank = Math.min(6, Math.max(Math.min(coreRank, ramRank), Math.round((coreRank + ramRank) / 2)));
  const tierId = tierOrder[combinedRank];
  const tierLabel = tierId.charAt(0).toUpperCase() + tierId.slice(1);

  const zswapPct =
    ramGB <= 2 ? 40 : ramGB <= 8 ? 30 : ramGB <= 16 ? 25 : ramGB <= 32 ? 20 : ramGB <= 64 ? 12 : ramGB <= 192 ? 8 : 4;
  const swappiness =
    objective === 'min_footprint'
      ? Math.min(80, (ramGB <= 4 ? 60 : ramGB <= 16 ? 45 : ramGB <= 64 ? 25 : 15) + 10)
      : ramGB <= 2 ? 60 : ramGB <= 8 ? 40 : ramGB <= 16 ? 30 : ramGB <= 32 ? 20 : ramGB <= 128 ? 10 : 1;
  const vfsCachePressure = ramGB <= 4 ? 100 : ramGB <= 16 ? 60 : ramGB <= 64 ? 50 : 35;
  const aiThreads = Math.max(
    1,
    Math.min(cpuCores, objective === 'power_saver' ? Math.ceil(cpuCores * 0.5) : Math.ceil(cpuCores * 0.75))
  );
  const ioQueues = Math.max(1, Math.min(32, Math.pow(2, Math.floor(Math.log2(Math.max(1, Math.floor(cpuCores / 2)))))));
  const netRmemMaxBytes =
    ramGB <= 2 ? 262144 : ramGB <= 8 ? 1048576 : ramGB <= 32 ? 4194304 : ramGB <= 128 ? 16777216 : ramGB <= 512 ? 67108864 : 134217728;
  const winCompatBudgetGB =
    Math.round(ramGB * (tierId === 'nano' ? 0.14 : tierId === 'compact' ? 0.22 : tierId === 'cluster' ? 0.16 : 0.28) * 10) / 10;
  const aiHeadroomGB =
    Math.round(ramGB * (objective === 'min_footprint' ? 0.24 : objective === 'max_performance' ? 0.44 : 0.36) * 10) / 10;
  const hugepages =
    ramGB >= 192 ? '1G-pinned' : ramGB >= 24 ? 'always-2M' : ramGB >= 12 ? 'madvise-2M' : 'none';
  const maxConcurrentWinApps = Math.max(1, Math.min(128, Math.floor(Math.min(winCompatBudgetGB / 1.1, cpuCores * 1.5))));
  const governor =
    objective === 'power_saver' ? 'powersave' : objective === 'max_performance' || cpuCores >= 32 ? 'performance' : 'schedutil';

  return {
    tierId,
    tierLabel,
    cpuCores,
    ramGB,
    zswapPct,
    swappiness,
    vfsCachePressure,
    aiThreads,
    ioQueues,
    netRmemMaxBytes,
    winCompatBudgetGB,
    aiHeadroomGB,
    hugepages,
    maxConcurrentWinApps,
    governor,
    numaAware: cpuCores >= 24 || ramGB >= 128,
  };
}
