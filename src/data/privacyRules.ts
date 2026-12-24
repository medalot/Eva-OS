export const PRIVACY_SETTINGS_KEY = 'eva-browser-privacy-v1';

export interface BrowserPrivacySettings {
  strictHttps: boolean;
  trackerShield: boolean;
  adBlocker: boolean;
  stripTrackingParams: boolean;
  blockPopups: boolean;
  blockScripts: boolean;
  customBlockedDomains: string[];
  blockedCount: number;
  strippedParamsCount: number;
}

export const DEFAULT_PRIVACY_SETTINGS: BrowserPrivacySettings = {
  strictHttps: true,
  trackerShield: true,
  adBlocker: true,
  stripTrackingParams: true,
  blockPopups: true,
  blockScripts: false,
  customBlockedDomains: [],
  blockedCount: 0,
  strippedParamsCount: 0,
};

// Curated subset of EasyList / EasyPrivacy ad, analytics & fingerprinting domains
export const BUILTIN_AD_TRACKER_DOMAINS: string[] = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'google-analytics.com',
  'googletagmanager.com',
  'adservice.google.com',
  'pagead2.googlesyndication.com',
  'adnxs.com',
  'taboola.com',
  'outbrain.com',
  'criteo.com',
  'criteo.net',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'casalemedia.com',
  'advertising.com',
  'amazon-adsystem.com',
  'scorecardresearch.com',
  'quantserve.com',
  'moatads.com',
  'doubleverify.com',
  'adsafeprotected.com',
  'hotjar.com',
  'mixpanel.com',
  'segment.io',
  'segment.com',
  'amplitude.com',
  'clarity.ms',
  'fullstory.com',
  'mouseflow.com',
  'crazyegg.com',
  'connect.facebook.net',
  'pixel.facebook.com',
  'ads-twitter.com',
  'analytics.twitter.com',
  'analytics.tiktok.com',
  'branch.io',
  'appsflyer.com',
  'adjust.com',
  'popads.net',
  'popcash.net',
  'propellerads.com',
  'exoclick.com',
  'mgid.com',
  'revcontent.com',
  'adroll.com',
  'bidswitch.net',
  'smartadserver.com',
  'teads.tv',
];

export const TRACKING_QUERY_PARAMS: string[] = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'gbraid',
  'wbraid',
  'dclid',
  'msclkid',
  'yclid',
  'mc_eid',
  'mc_cid',
  'igshid',
  'spm',
  'ref_src',
  'ref_url',
  'trk',
  '_ga',
  '_gl',
  'oly_anon_id',
  'oly_enc_id',
  'vero_id',
  'wickedid',
  'mkt_tok',
];

export function matchBlockedDomain(hostname: string, customDomains: string[]): string | null {
  const host = hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  const all = [...customDomains, ...BUILTIN_AD_TRACKER_DOMAINS];
  for (const rawRule of all) {
    const rule = rawRule.trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (!rule) continue;
    if (host === rule || host.endsWith(`.${rule}`)) {
      return rule;
    }
  }
  return null;
}

export function stripTrackingQueryParams(rawUrl: string): { cleanUrl: string; removed: string[] } {
  try {
    const parsed = new URL(rawUrl);
    const removed: string[] = [];
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (TRACKING_QUERY_PARAMS.includes(lower) || lower.startsWith('utm_')) {
        removed.push(key);
        parsed.searchParams.delete(key);
      }
    }
    return { cleanUrl: parsed.toString(), removed };
  } catch {
    return { cleanUrl: rawUrl, removed: [] };
  }
}

export function loadPrivacySettings(): BrowserPrivacySettings {
  try {
    const raw = window.localStorage.getItem(PRIVACY_SETTINGS_KEY);
    if (!raw) return DEFAULT_PRIVACY_SETTINGS;
    const p = JSON.parse(raw);
    return {
      strictHttps: typeof p.strictHttps === 'boolean' ? p.strictHttps : true,
      trackerShield: typeof p.trackerShield === 'boolean' ? p.trackerShield : true,
      adBlocker: typeof p.adBlocker === 'boolean' ? p.adBlocker : true,
      stripTrackingParams: typeof p.stripTrackingParams === 'boolean' ? p.stripTrackingParams : true,
      blockPopups: typeof p.blockPopups === 'boolean' ? p.blockPopups : true,
      blockScripts: typeof p.blockScripts === 'boolean' ? p.blockScripts : false,
      customBlockedDomains: Array.isArray(p.customBlockedDomains)
        ? p.customBlockedDomains.filter((d: unknown): d is string => typeof d === 'string' && d.trim().length > 0).slice(0, 100)
        : [],
      blockedCount: typeof p.blockedCount === 'number' && p.blockedCount >= 0 ? p.blockedCount : 0,
      strippedParamsCount: typeof p.strippedParamsCount === 'number' && p.strippedParamsCount >= 0 ? p.strippedParamsCount : 0,
    };
  } catch {
    return DEFAULT_PRIVACY_SETTINGS;
  }
}
