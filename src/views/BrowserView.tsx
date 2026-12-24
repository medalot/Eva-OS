import { useCallback, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Star,
  Eraser,
  Trash2,
  X,
  WifiOff,
  AlertTriangle,
  Info,
  RotateCcw,
} from 'lucide-react';
import type { BrowserSecurityReport, ConnectivityMode } from '../types.ts';
import {
  BUILTIN_AD_TRACKER_DOMAINS,
  PRIVACY_SETTINGS_KEY,
  loadPrivacySettings,
  matchBlockedDomain,
  stripTrackingQueryParams,
  type BrowserPrivacySettings,
} from '../data/privacyRules.ts';

interface BrowserViewProps {
  connectivity: ConnectivityMode;
  onSetConnectivity: (mode: ConnectivityMode) => void;
}

interface BrowserTab {
  id: string;
  title: string;
  url: string; // '' means Eva Secure Home
  input: string;
  history: string[];
  historyIndex: number;
  loading: boolean;
  error: string | null;
  report: BrowserSecurityReport | null;
  iframeKey: number;
}

interface FavoriteSite {
  id: string;
  label: string;
  url: string;
  desc: string;
}

const BOOKMARKS_STORAGE_KEY = 'eva-browser-bookmarks-v1';

const DEFAULT_BOOKMARKS: FavoriteSite[] = [
  { id: 'bm-wiki', label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Operating_system', desc: 'Encyclopedia (embed-friendly)' },
  { id: 'bm-osm', label: 'OpenStreetMap', url: 'https://www.openstreetmap.org', desc: 'Open map viewer' },
  { id: 'bm-kernel', label: 'Kernel.org', url: 'https://www.kernel.org', desc: 'Linux kernel upstream' },
  { id: 'bm-mdn', label: 'MDN Web Docs', url: 'https://developer.mozilla.org', desc: 'Web standards reference' },
  { id: 'bm-arch', label: 'Arch Wiki', url: 'https://wiki.archlinux.org', desc: 'Hardware & driver guides' },
  { id: 'bm-proton', label: 'ProtonDB', url: 'https://www.protondb.com', desc: 'Windows app compatibility' },
  { id: 'bm-wine', label: 'WineHQ', url: 'https://www.winehq.org', desc: 'Wine compatibility database' },
  { id: 'bm-privacy', label: 'Privacy Guides', url: 'https://www.privacyguides.org', desc: 'Hardening & privacy docs' },
];

function loadBookmarks(): FavoriteSite[] {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return DEFAULT_BOOKMARKS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_BOOKMARKS;
    return parsed.filter(
      (b): b is FavoriteSite =>
        Boolean(b && typeof b.id === 'string' && typeof b.label === 'string' && typeof b.url === 'string')
    );
  } catch {
    return DEFAULT_BOOKMARKS;
  }
}

const BLOCKED_SCHEME_RE = /^(javascript|data|vbscript|file|blob|chrome|about|ftp):/i;

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || h === '0.0.0.0') return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;
  return false;
}

function normalizeAndValidateUrl(raw: string, strictHttps: boolean): { ok: true; url: string; upgraded: boolean } | { ok: false; reason: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, url: '', upgraded: false };

  if (BLOCKED_SCHEME_RE.test(trimmed)) {
    return {
      ok: false,
      reason: 'Blocked unsafe link scheme. Eva Secure Browser only allows HTTPS web pages.',
    };
  }

  let upgraded = false;
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (!candidate.includes('.') || /\s/.test(candidate)) {
      return {
        ok: false,
        reason: 'Enter a valid web address such as wikipedia.org or https://kernel.org.',
      };
    }
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, reason: 'That address could not be parsed as a valid URL.' };
  }

  if (parsed.protocol === 'http:') {
    if (strictHttps) {
      parsed.protocol = 'https:';
      upgraded = true;
    } else {
      return {
        ok: false,
        reason: 'Plain HTTP connections are disabled while Strict HTTPS-Only is enabled.',
      };
    }
  } else if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only HTTPS websites are allowed inside Eva Secure Browser.' };
  }

  if (isPrivateHost(parsed.hostname)) {
    return {
      ok: false,
      reason: 'Private and loopback addresses are blocked inside the sandboxed browser.',
    };
  }

  return { ok: true, url: parsed.toString(), upgraded };
}

function getTitleFromUrl(url: string): string {
  if (!url) return 'New Tab';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Tab';
  }
}

function makeHomeTab(idx = 1): BrowserTab {
  return {
    id: `tab-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    title: 'New Tab',
    url: '',
    input: '',
    history: [''],
    historyIndex: 0,
    loading: false,
    error: null,
    report: null,
    iframeKey: 0,
  };
}

export function BrowserView({ connectivity, onSetConnectivity }: BrowserViewProps) {
  const [tabs, setTabs] = useState<BrowserTab[]>(() => [makeHomeTab(1)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);

  // Persisted security & ad-blocking privacy settings
  const [privacy, setPrivacy] = useState<BrowserPrivacySettings>(() =>
    typeof window === 'undefined'
      ? {
          strictHttps: true,
          trackerShield: true,
          adBlocker: true,
          stripTrackingParams: true,
          blockPopups: true,
          blockScripts: false,
          customBlockedDomains: [],
          blockedCount: 0,
          strippedParamsCount: 0,
        }
      : loadPrivacySettings()
  );
  const {
    strictHttps,
    trackerShield,
    adBlocker,
    stripTrackingParams,
    blockPopups,
    blockScripts,
    customBlockedDomains,
    blockedCount,
    strippedParamsCount,
  } = privacy;
  const [newBlockedDomain, setNewBlockedDomain] = useState('');
  const [blockRuleError, setBlockRuleError] = useState<string | null>(null);
  const [showInspector, setShowInspector] = useState(true);
  const [shredNotice, setShredNotice] = useState<string | null>(null);

  const updatePrivacy = useCallback((patch: Partial<BrowserPrivacySettings> | ((cur: BrowserPrivacySettings) => BrowserPrivacySettings)) => {
    setPrivacy((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      try {
        window.localStorage.setItem(PRIVACY_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  }, []);

  // Favorites / Bookmarks
  const [favorites, setFavorites] = useState<FavoriteSite[]>(() =>
    typeof window === 'undefined' ? DEFAULT_BOOKMARKS : loadBookmarks()
  );
  const [showFavBar, setShowFavBar] = useState(true);
  const [newFavLabel, setNewFavLabel] = useState('');
  const [newFavUrl, setNewFavUrl] = useState('');
  const [favError, setFavError] = useState<string | null>(null);

  // Real in-memory header report cache & cleaning options
  const [reportCache, setReportCache] = useState<Record<string, BrowserSecurityReport>>({});
  const [cleanHeadersCache, setCleanHeadersCache] = useState(true);
  const [cleanHistory, setCleanHistory] = useState(true);
  const [cleanBrowserStorage, setCleanBrowserStorage] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [lastCleanedSummary, setLastCleanedSummary] = useState<string | null>(null);

  const saveFavorites = useCallback((next: FavoriteSite[]) => {
    setFavorites(next);
    try {
      window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }, []);

  const flashNotice = useCallback((msg: string) => {
    setShredNotice(msg);
    window.setTimeout(() => setShredNotice((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const updateTab = useCallback((id: string, patch: Partial<BrowserTab>) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const isCurrentBookmarked = Boolean(
    activeTab.url && favorites.some((f) => f.url === activeTab.url)
  );

  const handleToggleBookmarkCurrent = () => {
    if (!activeTab.url) return;
    if (isCurrentBookmarked) {
      saveFavorites(favorites.filter((f) => f.url !== activeTab.url));
      flashNotice(`Removed ${activeTab.title} from Favorites.`);
    } else {
      const next: FavoriteSite = {
        id: `bm-${Date.now()}`,
        label: activeTab.title || getTitleFromUrl(activeTab.url),
        url: activeTab.url,
        desc: getTitleFromUrl(activeTab.url),
      };
      saveFavorites([next, ...favorites]);
      flashNotice(`Saved ${next.label} to Favorites.`);
    }
  };

  const handleAddCustomFavorite = () => {
    setFavError(null);
    const checked = normalizeAndValidateUrl(newFavUrl, strictHttps);
    if (!checked.ok || !checked.url) {
      setFavError(checked.ok ? 'Enter a valid HTTPS website address.' : checked.reason);
      return;
    }
    if (favorites.some((f) => f.url === checked.url)) {
      setFavError('That site is already in your Favorites.');
      return;
    }
    const label = newFavLabel.trim() || getTitleFromUrl(checked.url);
    saveFavorites([
      {
        id: `bm-${Date.now()}`,
        label,
        url: checked.url,
        desc: getTitleFromUrl(checked.url),
      },
      ...favorites,
    ]);
    setNewFavLabel('');
    setNewFavUrl('');
    flashNotice(`Added "${label}" to Favorites.`);
  };

  const handleRemoveFavorite = (id: string) => {
    saveFavorites(favorites.filter((f) => f.id !== id));
  };

  const handleRestoreDefaultFavorites = () => {
    saveFavorites(DEFAULT_BOOKMARKS);
    flashNotice('Restored default trusted Favorites.');
  };

  const inspectUrl = useCallback(async (tabId: string, targetUrl: string, skipCache = false) => {
    if (connectivity === 'offline') {
      updateTab(tabId, {
        loading: false,
        report: {
          url: targetUrl,
          hostname: getTitleFromUrl(targetUrl),
          isHttps: targetUrl.startsWith('https://'),
          reachable: false,
          statusCode: null,
          grade: 'Offline',
          embeddable: false,
          embedReason: 'Device is offline. Switch to Internet or Metered mode to browse.',
          checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          headers: {
            hsts: false,
            csp: false,
            xContentTypeOptions: false,
            referrerPolicy: null,
            permissionsPolicy: false,
            xFrameOptions: null,
          },
        },
      });
      return;
    }

    if (!skipCache && reportCache[targetUrl]) {
      updateTab(tabId, { loading: false, report: reportCache[targetUrl] });
      return;
    }

    updateTab(tabId, { loading: true, error: null });
    try {
      const resp = await fetch('/api/browser/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        updateTab(tabId, {
          loading: false,
          error: data?.error || 'Could not verify site security headers.',
        });
        return;
      }
      const report = data.report as BrowserSecurityReport;
      setReportCache((prev) => ({ ...prev, [targetUrl]: report }));
      updateTab(tabId, { loading: false, report });
    } catch {
      updateTab(tabId, {
        loading: false,
        error: 'Security check service unavailable. Page stays sandboxed.',
      });
    }
  }, [connectivity, reportCache, updateTab]);

  const navigateTab = useCallback(
    (rawUrl: string, pushHistory = true) => {
      const checked = normalizeAndValidateUrl(rawUrl, strictHttps);
      if (!checked.ok) {
        updateTab(activeTab.id, { error: checked.reason, loading: false });
        return;
      }

      let target = checked.url;
      if (!target) {
        const nextHistory = pushHistory
          ? [...activeTab.history.slice(0, activeTab.historyIndex + 1), '']
          : activeTab.history;
        updateTab(activeTab.id, {
          title: 'New Tab',
          url: '',
          input: '',
          history: nextHistory,
          historyIndex: pushHistory ? nextHistory.length - 1 : activeTab.historyIndex,
          loading: false,
          error: null,
          report: null,
        });
        return;
      }

      // Ad & tracker domain block check before making any request
      if (adBlocker) {
        try {
          const host = new URL(target).hostname;
          const matchedRule = matchBlockedDomain(host, customBlockedDomains);
          if (matchedRule) {
            updatePrivacy((cur) => ({ ...cur, blockedCount: cur.blockedCount + 1 }));
            updateTab(activeTab.id, {
              loading: false,
              error: `Blocked ad/tracker domain "${host}" (matched filter: ${matchedRule}).`,
            });
            flashNotice(`Ad blocker stopped navigation to ${host}.`);
            return;
          }
        } catch {
          // Ignore URL parse error
        }
      }

      // Tracking query parameter stripping (utm_*, fbclid, gclid, etc.)
      let strippedMsg: string | null = null;
      if (stripTrackingParams) {
        const stripped = stripTrackingQueryParams(target);
        if (stripped.removed.length > 0) {
          target = stripped.cleanUrl;
          updatePrivacy((cur) => ({
            ...cur,
            strippedParamsCount: cur.strippedParamsCount + stripped.removed.length,
          }));
          strippedMsg = `Removed ${stripped.removed.length} tracking parameter${stripped.removed.length === 1 ? '' : 's'} (${stripped.removed.slice(0, 3).join(', ')}).`;
        }
      }

      const nextHistory = pushHistory
        ? [...activeTab.history.slice(0, activeTab.historyIndex + 1), target]
        : activeTab.history;

      updateTab(activeTab.id, {
        title: getTitleFromUrl(target),
        url: target,
        input: target,
        history: nextHistory,
        historyIndex: pushHistory ? nextHistory.length - 1 : activeTab.historyIndex,
        error: strippedMsg || (checked.upgraded ? 'Upgraded plain HTTP request to HTTPS automatically.' : null),
        report: null,
        iframeKey: activeTab.iframeKey + 1,
      });

      void inspectUrl(activeTab.id, target);
    },
    [activeTab, strictHttps, adBlocker, customBlockedDomains, stripTrackingParams, updatePrivacy, updateTab, inspectUrl, flashNotice]
  );

  const handleAddBlockedDomain = () => {
    setBlockRuleError(null);
    const cleaned = newBlockedDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .replace(/^www\./, '');
    if (!cleaned || !cleaned.includes('.') || /\s/.test(cleaned)) {
      setBlockRuleError('Enter a valid domain such as ads.example.com.');
      return;
    }
    if (customBlockedDomains.includes(cleaned)) {
      setBlockRuleError('Domain is already in your custom blocklist.');
      return;
    }
    updatePrivacy((cur) => ({
      ...cur,
      customBlockedDomains: [cleaned, ...cur.customBlockedDomains].slice(0, 100),
    }));
    setNewBlockedDomain('');
    flashNotice(`Added "${cleaned}" to ad & tracker blocklist.`);
  };

  const handleRemoveBlockedDomain = (domain: string) => {
    updatePrivacy((cur) => ({
      ...cur,
      customBlockedDomains: cur.customBlockedDomains.filter((d) => d !== domain),
    }));
  };

  const handleBack = () => {
    if (activeTab.historyIndex <= 0) return;
    const nextIdx = activeTab.historyIndex - 1;
    const prevUrl = activeTab.history[nextIdx];
    updateTab(activeTab.id, {
      historyIndex: nextIdx,
      url: prevUrl,
      input: prevUrl,
      title: getTitleFromUrl(prevUrl),
      error: null,
      iframeKey: activeTab.iframeKey + 1,
    });
    if (prevUrl) void inspectUrl(activeTab.id, prevUrl);
    else updateTab(activeTab.id, { report: null });
  };

  const handleForward = () => {
    if (activeTab.historyIndex >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIndex + 1;
    const nextUrl = activeTab.history[nextIdx];
    updateTab(activeTab.id, {
      historyIndex: nextIdx,
      url: nextUrl,
      input: nextUrl,
      title: getTitleFromUrl(nextUrl),
      error: null,
      iframeKey: activeTab.iframeKey + 1,
    });
    if (nextUrl) void inspectUrl(activeTab.id, nextUrl);
    else updateTab(activeTab.id, { report: null });
  };

  const handleReload = () => {
    if (!activeTab.url) return;
    updateTab(activeTab.id, { iframeKey: activeTab.iframeKey + 1, error: null });
    void inspectUrl(activeTab.id, activeTab.url, true);
  };

  const handleAddTab = () => {
    const newTab = makeHomeTab(tabs.length + 1);
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  };

  const handleCloseTab = (id: string) => {
    if (tabs.length === 1) {
      const fresh = makeHomeTab(1);
      setTabs([fresh]);
      setActiveTabId(fresh.id);
      return;
    }
    const idx = tabs.findIndex((t) => t.id === id);
    const next = tabs.filter((t) => t.id !== id);
    setTabs(next);
    if (activeTabId === id) {
      setActiveTabId(next[Math.max(0, idx - 1)].id);
    }
  };

  const handleCleanCache = async () => {
    setCleaning(true);
    const parts: string[] = [];
    try {
      if (cleanHeadersCache) {
        const count = Object.keys(reportCache).length;
        const bytes = JSON.stringify(reportCache).length;
        setReportCache({});
        setTabs((prev) => prev.map((t) => ({ ...t, iframeKey: t.iframeKey + 1 })));
        parts.push(`${count} cached header report${count === 1 ? '' : 's'} (${(bytes / 1024).toFixed(1)} KB)`);
      }

      if (cleanHistory) {
        const histCount = tabs.reduce((sum, t) => sum + Math.max(0, t.history.length - 1), 0);
        setTabs((prev) =>
          prev.map((t) => ({
            ...t,
            history: [t.url],
            historyIndex: 0,
          }))
        );
        parts.push(`${histCount} history entr${histCount === 1 ? 'y' : 'ies'}`);
      }

      if (cleanBrowserStorage) {
        let deletedCaches = 0;
        if (typeof window !== 'undefined' && 'caches' in window) {
          try {
            const keys = await window.caches.keys();
            await Promise.all(keys.map((k) => window.caches.delete(k)));
            deletedCaches = keys.length;
          } catch {
            // Cache Storage may be restricted in sandboxed contexts
          }
        }
        let sessionKeys = 0;
        try {
          sessionKeys = window.sessionStorage.length;
          window.sessionStorage.clear();
        } catch {
          // Ignore storage errors
        }
        parts.push(`${deletedCaches} cache bucket${deletedCaches === 1 ? '' : 's'} & ${sessionKeys} session key${sessionKeys === 1 ? '' : 's'}`);
      }

      const summary = parts.length > 0 ? `Cleaned ${parts.join(', ')}. Favorites kept intact.` : 'Select at least one cache type to clean.';
      setLastCleanedSummary(summary);
      flashNotice(summary);
    } finally {
      setCleaning(false);
    }
  };

  const handleShredSession = () => {
    const fresh = makeHomeTab(1);
    setTabs([fresh]);
    setActiveTabId(fresh.id);
    setReportCache({});
    flashNotice('Cleared all tabs, address history, and cached reports. Favorites kept.');
  };

  const cacheEntryCount = Object.keys(reportCache).length;
  const cacheSizeKB = (JSON.stringify(reportCache).length / 1024).toFixed(1);
  const historyEntryCount = tabs.reduce((sum, t) => sum + Math.max(0, t.history.length - 1), 0);

  const sandboxFlags = [
    'allow-forms',
    ...(!blockPopups ? ['allow-popups'] : []),
    ...(!blockScripts ? ['allow-scripts'] : []),
  ].join(' ');

  const totalFilterRules = BUILTIN_AD_TRACKER_DOMAINS.length + customBlockedDomains.length;
  const shieldCount =
    (strictHttps ? 1 : 0) +
    (trackerShield ? 1 : 0) +
    (adBlocker ? 1 : 0) +
    (stripTrackingParams ? 1 : 0) +
    (blockPopups ? 1 : 0) +
    (blockScripts ? 1 : 0) +
    1;

  const gradeStyle = (grade: BrowserSecurityReport['grade']) => {
    if (grade === 'A') return 'text-emerald-700 dark:text-emerald-400';
    if (grade === 'B') return 'text-sky-700 dark:text-sky-400';
    if (grade === 'C') return 'text-amber-700 dark:text-amber-400';
    return 'text-rose-700 dark:text-rose-400';
  };

  return (
    <div className="h-full flex flex-col bg-slate-50/70 dark:bg-[#0D131D]/80 text-slate-900 dark:text-slate-100">
      {/* Tab Bar */}
      <div className="flex items-center gap-1 px-2.5 pt-2 pb-1 bg-slate-200/60 dark:bg-[#0A0F17]/90 border-b border-slate-200/90 dark:border-slate-800/80 overflow-x-auto shrink-0">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setActiveTabId(tab.id);
              }}
              className={`group flex items-center gap-2 min-w-[130px] max-w-[210px] px-3 py-1.5 rounded-t-lg text-xs cursor-pointer transition-colors border border-b-0 ${
                isActive
                  ? 'bg-white dark:bg-[#141C27] text-slate-900 dark:text-slate-100 border-slate-300/80 dark:border-slate-700/80'
                  : 'bg-transparent border-transparent text-slate-600 dark:text-slate-400 hover:bg-white/50 dark:hover:bg-slate-800/50'
              }`}
            >
              {tab.url ? (
                <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Shield className="w-3 h-3 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
              )}
              <span className="truncate flex-1 font-medium">{tab.title}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCloseTab(tab.id);
                }}
                aria-label={`Close ${tab.title}`}
                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white opacity-70 group-hover:opacity-100"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={handleAddTab}
          aria-label="New tab"
          title="New private tab"
          className="p-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Navigation & Security Address Bar */}
      <div className="flex items-center gap-2 px-3 py-2 bg-white/95 dark:bg-[#141C27] border-b border-slate-200/90 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            disabled={activeTab.historyIndex <= 0}
            aria-label="Back"
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleForward}
            disabled={activeTab.historyIndex >= activeTab.history.length - 1}
            aria-label="Forward"
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReload}
            disabled={!activeTab.url}
            aria-label="Reload"
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${activeTab.loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigateTab(activeTab.input, true);
          }}
          className="flex-1 min-w-0 flex items-center gap-2 h-8 px-3 rounded-full bg-slate-100 dark:bg-[#0D131D] border border-slate-300/70 dark:border-slate-700/80 focus-within:ring-2 focus-within:ring-[#0067C0]/35"
        >
          {activeTab.url ? (
            <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
          <input
            type="text"
            value={activeTab.input}
            onChange={(e) => updateTab(activeTab.id, { input: e.target.value })}
            placeholder="Enter HTTPS address (e.g., wikipedia.org, kernel.org)"
            aria-label="Browser address bar"
            className="w-full bg-transparent text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 placeholder:font-sans focus:outline-none"
          />
          {activeTab.url && (
            <button
              type="button"
              onClick={handleToggleBookmarkCurrent}
              title={isCurrentBookmarked ? 'Remove from Favorites' : 'Bookmark this site'}
              aria-label={isCurrentBookmarked ? 'Remove from Favorites' : 'Bookmark this site'}
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 shrink-0"
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  isCurrentBookmarked
                    ? 'text-amber-500 fill-amber-500'
                    : 'text-slate-400 hover:text-amber-500'
                }`}
              />
            </button>
          )}
        </form>

        <button
          type="button"
          onClick={() => setShowFavBar((v) => !v)}
          title={showFavBar ? 'Hide Favorites bar' : 'Show Favorites bar'}
          aria-label={showFavBar ? 'Hide Favorites bar' : 'Show Favorites bar'}
          className={`p-1.5 rounded-lg border transition-colors shrink-0 ${
            showFavBar
              ? 'border-amber-300/70 dark:border-amber-700/60 text-amber-600 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Star className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => void handleCleanCache()}
          disabled={cleaning}
          title="Clean browser cache & history (keeps Favorites)"
          aria-label="Clean browser cache"
          className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 shrink-0"
        >
          <Eraser className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Clean cache</span>
        </button>

        <button
          type="button"
          onClick={() => setShowInspector((v) => !v)}
          title="Toggle privacy & security shield panel"
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
            showInspector
              ? 'bg-[#0067C0]/10 dark:bg-[#3B82F6]/15 border-[#0067C0]/40 dark:border-[#60A5FA]/40 text-[#0067C0] dark:text-[#60A5FA]'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span className="hidden sm:inline font-mono tabular-nums">{shieldCount} shields</span>
        </button>

        {activeTab.url && (
          <a
            href={activeTab.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Open safely in a separate browser tab"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}

        <button
          type="button"
          onClick={handleShredSession}
          title="Shred ephemeral session (clear tabs & history)"
          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Favorites / Bookmarks Bar */}
      {showFavBar && (
        <div className="px-3 py-1.5 bg-slate-100/90 dark:bg-[#0E1520] border-b border-slate-200/80 dark:border-slate-800/80 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {favorites.length === 0 ? (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              No favorites saved yet — click the star in the address bar on any site.
            </span>
          ) : (
            favorites.map((bm) => (
              <div
                key={bm.id}
                className="group inline-flex items-center rounded-md bg-white/80 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 hover:border-[#0067C0]/60 dark:hover:border-[#60A5FA]/60 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => navigateTab(bm.url, true)}
                  title={bm.url}
                  className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 max-w-[150px]"
                >
                  <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0" />
                  <span className="truncate">{bm.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveFavorite(bm.id)}
                  aria-label={`Remove ${bm.label} from favorites`}
                  className="pr-1.5 pl-0.5 text-slate-400 hover:text-rose-500 hidden group-hover:inline-flex"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {shredNotice && (
        <div className="px-4 py-1.5 text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200/80 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 shrink-0">
          {shredNotice}
        </div>
      )}

      {activeTab.error && (
        <div className="px-4 py-2 flex items-center justify-between gap-2 text-xs bg-amber-50 dark:bg-amber-950/35 border-b border-amber-200/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{activeTab.error}</span>
          </div>
          <button
            type="button"
            onClick={() => updateTab(activeTab.id, { error: null })}
            className="text-amber-700 dark:text-amber-300 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content Split: Sandboxed Viewport + Shield Inspector */}
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 relative overflow-auto">
          {!activeTab.url ? (
            <div className="p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[#0067C0] dark:text-[#60A5FA]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Eva Secure Browser · Sandboxed & Private</span>
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  Private browsing built directly into Eva OS.
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                  Every tab enforces HTTPS-only navigation, strips referrer metadata, isolates third-party pages inside a restricted sandbox, and inspects security headers live before rendering.
                </p>
              </div>

              {/* Favorites / Bookmarks */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    Favorites &amp; bookmarks ({favorites.length})
                  </h2>
                  <button
                    type="button"
                    onClick={handleRestoreDefaultFavorites}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-[#0067C0] dark:hover:text-[#60A5FA]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore defaults
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddCustomFavorite();
                  }}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={newFavLabel}
                    onChange={(e) => setNewFavLabel(e.target.value)}
                    placeholder="Site name (e.g., Docs)"
                    className="w-full sm:w-44 h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-[#0E141E] border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  <input
                    type="text"
                    value={newFavUrl}
                    onChange={(e) => setNewFavUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="flex-1 min-w-[180px] h-8 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-[#0E141E] border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 placeholder:font-sans"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add favorite
                  </button>
                </form>
                {favError && (
                  <div className="text-[11px] text-rose-600 dark:text-rose-400">{favError}</div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {favorites.map((bm) => (
                    <div
                      key={bm.id}
                      className="group relative p-3 rounded-xl bg-white/80 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/70 hover:border-[#0067C0] dark:hover:border-[#60A5FA] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => navigateTab(bm.url, true)}
                        className="w-full text-left pr-5"
                      >
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                          <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                          <span className="truncate">{bm.label}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                          {bm.desc}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveFavorite(bm.id)}
                        aria-label={`Delete favorite ${bm.label}`}
                        title="Remove favorite"
                        className="absolute top-2.5 right-2 p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Protection Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                <div className="p-3.5 rounded-xl bg-white/65 dark:bg-slate-800/35 border border-slate-200/80 dark:border-slate-700/60">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Strict iframe isolation
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Pages cannot access Eva OS storage, cookies, or parent navigation. Toggle script isolation anytime for untrusted links.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white/65 dark:bg-slate-800/35 border border-slate-200/80 dark:border-slate-700/60">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Live security header scan
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Checks HSTS, Content Security Policy, referrer policy, and frame rules from the server without exposing your browsing history.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white/65 dark:bg-slate-800/35 border border-slate-200/80 dark:border-slate-700/60">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Zero persistent tracking
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Tab history stays strictly in memory. Click the trash button at any time to wipe your active session immediately.
                  </p>
                </div>
              </div>
            </div>
          ) : connectivity === 'offline' ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3">
              <WifiOff className="w-8 h-8 text-slate-400" />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Offline shield active
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                Eva Secure Browser blocked outbound requests while offline mode is active.
              </p>
              <button
                type="button"
                onClick={() => onSetConnectivity('online')}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] text-white"
              >
                Reconnect to internet
              </button>
            </div>
          ) : activeTab.report && !activeTab.report.embeddable ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3 max-w-lg mx-auto">
              <Info className="w-8 h-8 text-[#0067C0] dark:text-[#60A5FA]" />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeTab.report.hostname} blocks embedded viewing
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeTab.report.embedReason ||
                  'This site sets strict frame-protection headers (a good security practice). Use the link below to open it in a dedicated top-level browser tab.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <a
                  href={activeTab.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] text-white"
                >
                  Open {activeTab.report.hostname} safely
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => navigateTab('', true)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                >
                  Back to Privacy Home
                </button>
              </div>
            </div>
          ) : (
            <iframe
              key={`${activeTab.id}-${activeTab.iframeKey}-${blockScripts ? 'nojs' : 'js'}`}
              src={activeTab.url}
              title={`Eva Secure Browser — ${activeTab.title}`}
              sandbox={sandboxFlags}
              referrerPolicy={trackerShield ? 'no-referrer' : 'strict-origin-when-cross-origin'}
              className="w-full h-full bg-white border-0"
            />
          )}
        </div>

        {/* Right Security & Privacy Inspector Panel */}
        {showInspector && (
          <aside className="w-[268px] shrink-0 border-l border-slate-200/90 dark:border-slate-800 bg-white/85 dark:bg-[#111824] p-4 space-y-5 overflow-auto hidden md:block">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Privacy &amp; ad blocker
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400">
                  {shieldCount}/7 active
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Real isolation, filter blocking, and URL privacy controls.
              </p>
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
                <div className="p-2 rounded-lg bg-slate-100/80 dark:bg-slate-800/60">
                  <div className="text-slate-500 dark:text-slate-400">Blocked</div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {blockedCount}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-100/80 dark:bg-slate-800/60">
                  <div className="text-slate-500 dark:text-slate-400">Trackers stripped</div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {strippedParamsCount}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => updatePrivacy((c) => ({ ...c, adBlocker: !c.adBlocker }))}
                className="w-full flex items-center justify-between p-2 rounded-lg border border-slate-200/80 dark:border-slate-700/80 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-xs font-medium">Ad &amp; tracker blocker</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {totalFilterRules} domain rules
                  </div>
                </div>
                <span className={`text-[11px] font-semibold ${adBlocker ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                  {adBlocker ? 'On' : 'Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => updatePrivacy((c) => ({ ...c, stripTrackingParams: !c.stripTrackingParams }))}
                className="w-full flex items-center justify-between p-2 rounded-lg border border-slate-200/80 dark:border-slate-700/80 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-xs font-medium">Strip URL trackers</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">utm_*, fbclid, gclid</div>
                </div>
                <span className={`text-[11px] font-semibold ${stripTrackingParams ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                  {stripTrackingParams ? 'On' : 'Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => updatePrivacy((c) => ({ ...c, blockPopups: !c.blockPopups }))}
                className="w-full flex items-center justify-between p-2 rounded-lg border border-slate-200/80 dark:border-slate-700/80 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-xs font-medium">Pop-up blocker</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Disable sandbox popups</div>
                </div>
                <span className={`text-[11px] font-semibold ${blockPopups ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                  {blockPopups ? 'On' : 'Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => updatePrivacy((c) => ({ ...c, strictHttps: !c.strictHttps }))}
                className="w-full flex items-center justify-between p-2 rounded-lg border border-slate-200/80 dark:border-slate-700/80 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-xs font-medium">HTTPS-Only mode</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Upgrade or block HTTP</div>
                </div>
                <span className={`text-[11px] font-semibold ${strictHttps ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                  {strictHttps ? 'On' : 'Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => updatePrivacy((c) => ({ ...c, trackerShield: !c.trackerShield }))}
                className="w-full flex items-center justify-between p-2 rounded-lg border border-slate-200/80 dark:border-slate-700/80 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-xs font-medium">Referrer shield</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Send no-referrer header</div>
                </div>
                <span className={`text-[11px] font-semibold ${trackerShield ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                  {trackerShield ? 'On' : 'Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => updatePrivacy((c) => ({ ...c, blockScripts: !c.blockScripts }))}
                className="w-full flex items-center justify-between p-2 rounded-lg border border-slate-200/80 dark:border-slate-700/80 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-xs font-medium">Strict script block</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Disable JS in sandbox</div>
                </div>
                <span className={`text-[11px] font-semibold ${blockScripts ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                  {blockScripts ? 'On' : 'Off'}
                </span>
              </button>
            </div>

            {/* Custom Domain Blocklist */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Custom blocklist
                </h3>
                <span className="font-mono text-[10px] tabular-nums text-slate-500">
                  +{customBlockedDomains.length}
                </span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddBlockedDomain();
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={newBlockedDomain}
                  onChange={(e) => setNewBlockedDomain(e.target.value)}
                  placeholder="ads.example.com"
                  className="flex-1 min-w-0 h-7 px-2 rounded-md text-[11px] font-mono bg-white dark:bg-[#0D131D] border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  className="h-7 px-2.5 rounded-md text-[11px] font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white shrink-0"
                >
                  Block
                </button>
              </form>
              {blockRuleError && (
                <div className="text-[10px] text-rose-600 dark:text-rose-400">{blockRuleError}</div>
              )}
              {customBlockedDomains.length > 0 && (
                <div className="max-h-24 overflow-y-auto space-y-1">
                  {customBlockedDomains.map((dom) => (
                    <div
                      key={dom}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-100/80 dark:bg-slate-800/60 text-[10px] font-mono"
                    >
                      <span className="truncate text-slate-800 dark:text-slate-200">{dom}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBlockedDomain(dom)}
                        aria-label={`Unblock ${dom}`}
                        className="text-slate-400 hover:text-rose-500 shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                Blocks matching navigations, strips trackers, and locks iframe permissions. On bare-metal Eva OS, full sub-resource ad filtering uses EasyList DNS sinkhole rules.
              </p>
            </div>

            {/* Live Header Report */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Header inspection
                </h3>
                {activeTab.report && (
                  <span className={`font-mono text-xs font-bold ${gradeStyle(activeTab.report.grade)}`}>
                    Grade {activeTab.report.grade}
                  </span>
                )}
              </div>

              {!activeTab.url ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Visit any HTTPS site to inspect live HSTS, CSP, referrer, and frame-isolation headers.
                </p>
              ) : activeTab.loading ? (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Inspecting security headers…
                </div>
              ) : activeTab.report ? (
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400">TLS / HTTPS</span>
                    <span className={activeTab.report.isHttps ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-rose-600'}>
                      {activeTab.report.isHttps ? 'Verified' : 'Missing'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400">HSTS</span>
                    <span className={activeTab.report.headers.hsts ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400'}>
                      {activeTab.report.headers.hsts ? 'Enabled' : 'Not set'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400">CSP Policy</span>
                    <span className={activeTab.report.headers.csp ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400'}>
                      {activeTab.report.headers.csp ? 'Present' : 'Not set'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400">No-Sniff</span>
                    <span className={activeTab.report.headers.xContentTypeOptions ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400'}>
                      {activeTab.report.headers.xContentTypeOptions ? 'Enabled' : 'Not set'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400">Permissions Policy</span>
                    <span className={activeTab.report.headers.permissionsPolicy ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400'}>
                      {activeTab.report.headers.permissionsPolicy ? 'Restricted' : 'Default'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-slate-600 dark:text-slate-400">HTTP Status</span>
                    <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {activeTab.report.statusCode ?? '—'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>Header report unavailable; sandbox isolation remains enforced.</span>
                </div>
              )}
            </div>
            {/* Cache & Data Cleaning */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Cache cleaner
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {cacheSizeKB} KB
                </span>
              </div>

              <div className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cleanHeadersCache}
                      onChange={(e) => setCleanHeadersCache(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600"
                    />
                    Header report cache
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">{cacheEntryCount}</span>
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cleanHistory}
                      onChange={(e) => setCleanHistory(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600"
                    />
                    Tab navigation history
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">{historyEntryCount}</span>
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cleanBrowserStorage}
                      onChange={(e) => setCleanBrowserStorage(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600"
                    />
                    Cache API &amp; session storage
                  </span>
                </label>
              </div>

              <button
                type="button"
                disabled={cleaning || (!cleanHeadersCache && !cleanHistory && !cleanBrowserStorage)}
                onClick={() => void handleCleanCache()}
                className="w-full h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white disabled:opacity-45 transition-colors"
              >
                <Eraser className="w-3.5 h-3.5" />
                {cleaning ? 'Cleaning...' : 'Clean selected cache'}
              </button>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                Saved Favorites, Eva settings, and learned memories are never deleted when cleaning cache.
              </p>
              {lastCleanedSummary && (
                <div className="text-[10px] text-emerald-700 dark:text-emerald-400 leading-snug">
                  {lastCleanedSummary}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
