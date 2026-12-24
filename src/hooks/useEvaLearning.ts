import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EvaLearningEntry, EvaLearningSource } from '../types.ts';

const STORAGE_KEY = 'eva-learning-v1';
const MAX_ENTRIES = 60;

function makeId(prefix = 'mem'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function readStored(): EvaLearningEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is EvaLearningEntry =>
        Boolean(e && typeof e.id === 'string' && typeof e.rule === 'string')
    );
  } catch {
    return [];
  }
}

export function formatLearnedContext(entries: EvaLearningEntry[], deviceId?: string): string {
  if (entries.length === 0) return '';
  const prioritized = [...entries].sort((a, b) => {
    const aPin = a.pinned ? 1 : 0;
    const bPin = b.pinned ? 1 : 0;
    if (aPin !== bPin) return bPin - aPin;
    const aMatch = deviceId && a.deviceId === deviceId ? 1 : 0;
    const bMatch = deviceId && b.deviceId === deviceId ? 1 : 0;
    if (aMatch !== bMatch) return bMatch - aMatch;
    return b.confidence - a.confidence;
  });

  const lines: string[] = [];
  let total = 0;
  for (const item of prioritized) {
    const scope = item.deviceName ? `[${item.deviceName}] ` : '';
    const line = `- (${item.category}, ${item.confidence}% conf) ${scope}${item.rule}`;
    if (total + line.length + 1 > 1400) break;
    lines.push(line);
    total += line.length + 1;
  }
  return lines.join('\n');
}

export function useEvaLearning() {
  const [entries, setEntries] = useState<EvaLearningEntry[]>(() => {
    if (typeof window === 'undefined') return [];
    return readStored();
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [entries]);

  const recordLearning = useCallback(
    (input: {
      source: EvaLearningSource;
      category: EvaLearningEntry['category'];
      rule: string;
      confidence?: number;
      deviceId?: string;
      deviceName?: string;
      pinned?: boolean;
      rating?: 'up' | 'down';
    }) => {
      const trimmed = input.rule.trim().slice(0, 220);
      if (!trimmed) return;
      const norm = trimmed.toLowerCase();
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      setEntries((prev) => {
        const existingIdx = prev.findIndex(
          (e) =>
            e.rule.toLowerCase() === norm &&
            (e.deviceId ?? '') === (input.deviceId ?? '')
        );
        if (existingIdx >= 0) {
          const updated = [...prev];
          const cur = updated[existingIdx];
          updated[existingIdx] = {
            ...cur,
            timestamp: now,
            confidence: Math.min(100, Math.max(cur.confidence, input.confidence ?? 70) + 8),
            rating: input.rating ?? cur.rating,
            pinned: input.pinned ?? cur.pinned,
          };
          return updated;
        }
        const next: EvaLearningEntry = {
          id: makeId(input.source),
          timestamp: now,
          source: input.source,
          category: input.category,
          rule: trimmed,
          confidence: Math.min(100, Math.max(25, input.confidence ?? 72)),
          deviceId: input.deviceId,
          deviceName: input.deviceName,
          pinned: input.pinned,
          rating: input.rating,
        };
        return [next, ...prev].slice(0, MAX_ENTRIES);
      });
    },
    []
  );

  const togglePin = useCallback((id: string) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, pinned: !e.pinned } : e))
    );
  }, []);

  const removeEntry = useCallback((id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const clearUnpinned = useCallback(() => {
    setEntries((prev) => prev.filter((e) => e.pinned));
  }, []);

  const exportJson = useCallback(() => {
    const payload = JSON.stringify(
      {
        schema: 'eva.os/self-learning/v1',
        exportedAt: new Date().toISOString(),
        count: entries.length,
        entries,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eva-learned-memory.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [entries]);

  const stats = useMemo(() => {
    const avgConfidence =
      entries.length === 0
        ? 0
        : Math.round(entries.reduce((sum, e) => sum + e.confidence, 0) / entries.length);
    const pinnedCount = entries.filter((e) => e.pinned).length;
    const feedbackCount = entries.filter((e) => e.source === 'feedback').length;
    return { total: entries.length, avgConfidence, pinnedCount, feedbackCount };
  }, [entries]);

  return {
    entries,
    stats,
    recordLearning,
    togglePin,
    removeEntry,
    clearUnpinned,
    exportJson,
  };
}
