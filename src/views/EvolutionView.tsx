import { useState } from 'react';
import {
  Sparkles,
  WifiOff,
  Check,
  AlertCircle,
  Play,
  ThumbsUp,
  ThumbsDown,
  Brain,
  Pin,
  Trash2,
  Download,
  Mic,
  Plus,
} from 'lucide-react';
import type { ConnectivityMode, EvaLearningEntry, EvolutionPlan, HardwareProfile } from '../types.ts';
import { WORKLOAD_OPTIONS } from '../data/presets.ts';

interface EvolutionViewProps {
  profile: HardwareProfile;
  connectivity: ConnectivityMode;
  plan: EvolutionPlan | null;
  learningEntries: EvaLearningEntry[];
  learnedContext: string;
  onPlanGenerated: (plan: EvolutionPlan) => void;
  onApplyPlan: (plan: EvolutionPlan) => void;
  onSetConnectivity: (mode: ConnectivityMode) => void;
  onRatePlan: (plan: EvolutionPlan, rating: 'up' | 'down') => void;
  onAddLearning: (rule: string, category: EvaLearningEntry['category']) => void;
  onTogglePinLearning: (id: string) => void;
  onRemoveLearning: (id: string) => void;
  onClearUnpinnedLearning: () => void;
  onExportLearning: () => void;
  onOpenVoice: () => void;
}

export function EvolutionView({
  profile,
  connectivity,
  plan,
  learningEntries,
  learnedContext,
  onPlanGenerated,
  onApplyPlan,
  onSetConnectivity,
  onRatePlan,
  onAddLearning,
  onTogglePinLearning,
  onRemoveLearning,
  onClearUnpinnedLearning,
  onExportLearning,
  onOpenVoice,
}: EvolutionViewProps) {
  const [workload, setWorkload] = useState<string>(WORKLOAD_OPTIONS[0]);
  const [customGoal, setCustomGoal] = useState('');
  const [newRule, setNewRule] = useState('');
  const [newRuleCategory, setNewRuleCategory] = useState<EvaLearningEntry['category']>('preference');
  const [planRating, setPlanRating] = useState<'up' | 'down' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedPlanTitle, setAppliedPlanTitle] = useState<string | null>(null);

  const handleSynthesize = async () => {
    setError(null);
    if (connectivity === 'offline') {
      setError('Internet or data access is required to synthesize a cloud AI evolution plan. Switch network mode above to reconnect.');
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/os/evolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hardware: {
            name: profile.name,
            arch: profile.arch,
            cpuModel: profile.cpuModel,
            cpuCores: profile.cpuCores,
            ramGB: profile.ramGB,
            accelerator: profile.accelerator,
            storage: profile.storage,
            network: profile.network,
            powerWatts: profile.powerWatts,
          },
          drivers: profile.drivers,
          workload,
          customGoal,
          learnedContext,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error || 'Failed to synthesize evolution plan.');
        return;
      }
      onPlanGenerated(data.plan);
      setAppliedPlanTitle(null);
      setPlanRating(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Eva OS Evolution service.');
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (!plan) return;
    onApplyPlan(plan);
    setAppliedPlanTitle(plan.planTitle);
  };

  return (
    <div className="p-5 sm:p-7 space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Eva — Adaptive OS AI
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Eva inspects {profile.name} ({profile.arch} · {profile.ramGB} GB RAM) and designs the exact driver expansion, pruning, and kernel configuration.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenVoice}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <Mic className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA]" />
            Voice
          </button>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            Target: {profile.name}
          </span>
        </div>
      </div>

      {connectivity === 'offline' && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>You are currently offline. Cloud evolution synthesis requires internet or data access.</span>
          </div>
          <button
            type="button"
            onClick={() => onSetConnectivity('online')}
            className="px-3 py-1 rounded-md font-medium bg-amber-700 hover:bg-amber-800 text-white whitespace-nowrap shrink-0"
          >
            Reconnect internet
          </button>
        </div>
      )}

      {/* Synthesis Form */}
      <div className="p-4 sm:p-5 rounded-xl bg-white/75 dark:bg-slate-800/45 border border-slate-200/90 dark:border-slate-700/70 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Primary workload
            </span>
            <select
              value={workload}
              onChange={(e) => setWorkload(e.target.value)}
              className="w-full h-9 px-3 rounded-lg text-sm bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            >
              {WORKLOAD_OPTIONS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Constraints or goals (optional)
            </span>
            <input
              type="text"
              value={customGoal}
              onChange={(e) => setCustomGoal(e.target.value)}
              placeholder="e.g., keep idle RAM under 120 MB, disable Bluetooth"
              className="w-full h-9 px-3 rounded-lg text-sm bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {profile.drivers.filter((d) => d.status === 'generic').length} generic seed drivers can still be upgraded or pruned.
          </span>
          <button
            type="button"
            onClick={handleSynthesize}
            disabled={loading || connectivity === 'offline'}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? 'Eva is synthesizing plan...' : 'Ask Eva for evolution plan'}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-4 animate-pulse" aria-busy="true">
          <div className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
            <div className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && !plan && (
        <div className="py-12 px-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/40 dark:bg-slate-900/25">
          <Sparkles className="w-6 h-6 mx-auto text-slate-400 mb-2" />
          <h2 className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No evolution plan generated yet
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Select a workload objective above and generate a hardware-matched plan to replace generic seed drivers, prune unused subsystems, and add targeted kernel flags.
          </p>
        </div>
      )}

      {/* Synthesized Plan Result */}
      {!loading && plan && (
        <div className="space-y-5">
          <div className="p-5 rounded-xl bg-white/85 dark:bg-slate-800/55 border border-slate-200/90 dark:border-slate-700/80 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {plan.planTitle}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {plan.summary}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPlanRating('up');
                    onRatePlan(plan, 'up');
                  }}
                  title="Teach Eva you liked this plan"
                  aria-label="Thumbs up"
                  className={`p-2 rounded-lg border transition-colors ${
                    planRating === 'up'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlanRating('down');
                    onRatePlan(plan, 'down');
                  }}
                  title="Teach Eva to avoid this style of plan"
                  aria-label="Thumbs down"
                  className={`p-2 rounded-lg border transition-colors ${
                    planRating === 'down'
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 text-rose-700 dark:text-rose-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap shrink-0"
                >
                  {appliedPlanTitle === plan.planTitle ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Applied to OS
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      Apply plan to {profile.name}
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-200/80 dark:border-slate-700/70">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Projected footprint</div>
                <div className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {plan.projectedFootprintMB} MB
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Projected idle RAM</div>
                <div className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {plan.projectedIdleRamMB} MB
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Efficiency gain</div>
                <div className="font-mono text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  +{plan.estimatedEfficiencyGainPct}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Estimated boot</div>
                <div className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {(plan.estimatedBootMs / 1000).toFixed(2)} s
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Driver Actions */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Driver actions
              </h3>
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200/90 dark:border-slate-700/70 bg-white/65 dark:bg-slate-900/40">
                {plan.driverActions.map((act, idx) => (
                  <div key={`${act.driverId}-${idx}`} className="p-3 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-slate-900 dark:text-slate-100">
                        {act.driverId}
                      </span>
                      <span
                        className={`font-medium capitalize ${
                          act.action === 'upgrade'
                            ? 'text-[#0067C0] dark:text-[#60A5FA]'
                            : act.action === 'prune'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {act.action.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {act.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Expanded Modules & Flags */}
            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Expanded runtime modules
                </h3>
                <div className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200/90 dark:border-slate-700/70 bg-white/65 dark:bg-slate-900/40">
                  {plan.expandedModules.map((mod, idx) => (
                    <div key={`${mod.name}-${idx}`} className="p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {mod.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {mod.sizeMB} MB
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5">{mod.purpose}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recommended kernel flags
                </h3>
                <div className="p-3 rounded-xl bg-slate-950 text-slate-200 font-mono text-[11px] leading-relaxed break-words">
                  {plan.recommendedKernelFlags.join(' ')}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Post-expansion verification steps
            </h3>
            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {plan.verificationSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* Self-Learning Memory Section */}
      <section className="pt-5 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Brain className="w-5 h-5 text-[#0067C0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Eva Self-Learning Memory
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Eva adapts to your preferences automatically from plan ratings, applied drivers, tuning patches, voice commands, and manual rules. Stored locally and included in AI prompts.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {learningEntries.length} learned
            </span>
            {learningEntries.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onExportLearning}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export
                </button>
                <button
                  type="button"
                  onClick={onClearUnpinnedLearning}
                  className="px-2.5 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Clear unpinned
                </button>
              </>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = newRule.trim();
            if (!trimmed) return;
            onAddLearning(trimmed, newRuleCategory);
            setNewRule('');
          }}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
          <select
            value={newRuleCategory}
            onChange={(e) => setNewRuleCategory(e.target.value as EvaLearningEntry['category'])}
            className="h-9 px-2.5 rounded-lg text-xs bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          >
            <option value="preference">Preference</option>
            <option value="hardware">Hardware</option>
            <option value="power">Power</option>
            <option value="thermal">Thermal</option>
            <option value="app">Apps</option>
            <option value="workflow">Workflow</option>
          </select>
          <input
            type="text"
            value={newRule}
            onChange={(e) => setNewRule(e.target.value)}
            placeholder="Teach Eva a rule (e.g., prefer low RAM over desktop effects on Pi Zero)..."
            className="flex-1 min-w-[200px] h-9 px-3 rounded-lg text-xs bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={!newRule.trim()}
            className="inline-flex items-center gap-1 h-9 px-3.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white disabled:opacity-45 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Teach Eva
          </button>
        </form>

        {learningEntries.length === 0 ? (
          <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 text-center">
            No learned memories yet. Rate an evolution plan, apply a driver/tuning change, say &ldquo;Eva remember ...&rdquo; via voice, or add a rule above.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200/90 dark:border-slate-700/70 bg-white/70 dark:bg-slate-900/40">
            {learningEntries.slice(0, 12).map((entry) => (
              <div key={entry.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-slate-900 dark:text-slate-100 break-words">
                    {entry.rule}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span className="capitalize">{entry.category}</span>
                    <span>·</span>
                    <span>{entry.source}</span>
                    <span>·</span>
                    <span>{entry.confidence}%</span>
                    {entry.deviceName && (
                      <>
                        <span>·</span>
                        <span className="font-sans">{entry.deviceName}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{entry.timestamp}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onTogglePinLearning(entry.id)}
                    title={entry.pinned ? 'Unpin memory' : 'Pin memory'}
                    aria-label={entry.pinned ? 'Unpin memory' : 'Pin memory'}
                    className={`p-1.5 rounded-md transition-colors ${
                      entry.pinned
                        ? 'text-[#0067C0] dark:text-[#60A5FA] bg-[#0067C0]/10 dark:bg-[#3B82F6]/20'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveLearning(entry.id)}
                    title="Forget this memory"
                    aria-label="Forget this memory"
                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
