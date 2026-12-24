const EVA_BACKUP_VERSION = 1;

export const BACKUP_KEYS = [
  'strata-os-desktop-v1',
  'eva-lang-v1',
  'eva-learning-v1',
  'eva-voice-packs-v1',
  'eva-firstboot-done-v1',
  'eva-tour-done-v1',
  'eva-miner-v1',
  'eva-browser-bookmarks-v1',
  'eva-browser-privacy-v1',
  'eva-keypad-mode-v1',
  'eva-input-mode-v1',
  'eva-wallpaper-v1',
  'eva-shell-style-v1',
] as const;

export interface EvaSettingsBackup {
  app: 'eva-os';
  version: number;
  exportedAt: string;
  entries: Record<string, string>;
}

export function exportEvaSettingsBackup(): { fileName: string; count: number } {
  const entries: Record<string, string> = {};
  for (const key of BACKUP_KEYS) {
    try {
      const value = localStorage.getItem(key);
      if (value !== null) {
        entries[key] = value;
      }
    } catch {
      // Ignore storage access errors in restricted iframes
    }
  }
  const payload: EvaSettingsBackup = {
    app: 'eva-os',
    version: EVA_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    entries,
  };
  const dateStamp = payload.exportedAt.slice(0, 10);
  const fileName = `eva-os-backup-${dateStamp}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return { fileName, count: Object.keys(entries).length };
}

export async function importEvaSettingsBackup(
  file: File
): Promise<{ restoredCount: number; error?: string }> {
  try {
    if (file.size > 5 * 1024 * 1024) {
      return { restoredCount: 0, error: 'Backup file is too large (max 5 MB).' };
    }
    const text = await file.text();
    const parsed = JSON.parse(text) as Partial<EvaSettingsBackup>;
    if (
      !parsed ||
      parsed.app !== 'eva-os' ||
      typeof parsed.entries !== 'object' ||
      parsed.entries === null
    ) {
      return { restoredCount: 0, error: 'Invalid Eva OS backup file format.' };
    }
    const allowed = new Set<string>(BACKUP_KEYS);
    let restoredCount = 0;
    for (const [key, value] of Object.entries(parsed.entries)) {
      if (!allowed.has(key) || typeof value !== 'string') continue;
      if (value.length > 2 * 1024 * 1024) continue;
      try {
        localStorage.setItem(key, value);
        restoredCount += 1;
      } catch {
        // Ignore quota errors on individual keys
      }
    }
    if (restoredCount === 0) {
      return { restoredCount: 0, error: 'No recognized Eva OS settings found in backup.' };
    }
    return { restoredCount };
  } catch {
    return { restoredCount: 0, error: 'Could not read JSON backup file.' };
  }
}
