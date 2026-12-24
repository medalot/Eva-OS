import auroraImg from '../assets/images/wp_aurora.webp';
import sunriseImg from '../assets/images/wp_sunrise.webp';
import forestImg from '../assets/images/wp_forest.webp';

export const WALLPAPER_STORAGE_KEY = 'eva-wallpaper-v1';

export type WallpaperFit = 'cover' | 'contain' | 'center';

export type WallpaperPresetId =
  | 'eva-bloom'
  | 'aurora-glass'
  | 'sunrise-pearl'
  | 'emerald-dusk'
  | 'nordic-slate'
  | 'warm-sand'
  | 'custom';

export interface WallpaperPreset {
  id: Exclude<WallpaperPresetId, 'custom'>;
  name: string;
  subtitle: string;
  kind: 'bloom' | 'image' | 'gradient';
  imageUrl?: string;
  gradientLight?: string;
  gradientDark?: string;
  preferredTheme: 'auto' | 'light' | 'dark';
}

export interface WallpaperConfig {
  id: WallpaperPresetId;
  customUrl?: string;
  customName?: string;
  fit: WallpaperFit;
  dim: number; // 0..65
  blur: number; // 0..16
}

export const DEFAULT_WALLPAPER_CONFIG: WallpaperConfig = {
  id: 'eva-bloom',
  fit: 'cover',
  dim: 0,
  blur: 0,
};

export const BUILTIN_WALLPAPERS: WallpaperPreset[] = [
  {
    id: 'eva-bloom',
    name: 'Eva Bloom',
    subtitle: 'Adaptive Mica default',
    kind: 'bloom',
    preferredTheme: 'auto',
  },
  {
    id: 'aurora-glass',
    name: 'Aurora Glass',
    subtitle: 'Sapphire ribbons',
    kind: 'image',
    imageUrl: auroraImg,
    preferredTheme: 'dark',
  },
  {
    id: 'sunrise-pearl',
    name: 'Sunrise Pearl',
    subtitle: 'Ivory & sky folds',
    kind: 'image',
    imageUrl: sunriseImg,
    preferredTheme: 'light',
  },
  {
    id: 'emerald-dusk',
    name: 'Emerald Dusk',
    subtitle: 'Slate teal waves',
    kind: 'image',
    imageUrl: forestImg,
    preferredTheme: 'dark',
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    subtitle: 'Minimal blue-grey mesh',
    kind: 'gradient',
    gradientLight:
      'radial-gradient(ellipse 70% 60% at 20% 25%, #dbeafe 0%, transparent 65%), radial-gradient(ellipse 60% 60% at 85% 75%, #cbd5e1 0%, transparent 60%), linear-gradient(145deg, #f1f5f9 0%, #e2e8f0 100%)',
    gradientDark:
      'radial-gradient(ellipse 70% 60% at 25% 20%, rgba(30, 64, 175, 0.35) 0%, transparent 65%), radial-gradient(ellipse 60% 60% at 80% 80%, rgba(15, 118, 110, 0.25) 0%, transparent 60%), linear-gradient(155deg, #0b1120 0%, #111827 55%, #090d16 100%)',
    preferredTheme: 'auto',
  },
  {
    id: 'warm-sand',
    name: 'Warm Sand',
    subtitle: 'Quiet daylight gradient',
    kind: 'gradient',
    gradientLight:
      'radial-gradient(ellipse 65% 55% at 75% 20%, #fde68a 0%, transparent 60%), radial-gradient(ellipse 60% 60% at 20% 80%, #fed7aa 0%, transparent 60%), linear-gradient(150deg, #faf7f2 0%, #f1e9dc 100%)',
    gradientDark:
      'radial-gradient(ellipse 65% 55% at 75% 20%, rgba(180, 83, 9, 0.28) 0%, transparent 60%), radial-gradient(ellipse 60% 60% at 20% 80%, rgba(120, 53, 15, 0.25) 0%, transparent 60%), linear-gradient(155deg, #181310 0%, #1c1917 55%, #0f0d0c 100%)',
    preferredTheme: 'auto',
  },
];

export function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) {
    return /^data:image\/(png|jpe?g|webp|gif|bmp|avif|svg\+xml);base64,/i.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function loadWallpaperConfig(): WallpaperConfig {
  try {
    const raw = localStorage.getItem(WALLPAPER_STORAGE_KEY);
    if (!raw) return DEFAULT_WALLPAPER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<WallpaperConfig>;
    const validIds = new Set<WallpaperPresetId>([
      'eva-bloom',
      'aurora-glass',
      'sunrise-pearl',
      'emerald-dusk',
      'nordic-slate',
      'warm-sand',
      'custom',
    ]);
    const id: WallpaperPresetId =
      parsed.id && validIds.has(parsed.id) ? parsed.id : 'eva-bloom';
    const fit: WallpaperFit =
      parsed.fit === 'cover' || parsed.fit === 'contain' || parsed.fit === 'center'
        ? parsed.fit
        : 'cover';
    const customUrl =
      typeof parsed.customUrl === 'string' && isValidImageUrl(parsed.customUrl)
        ? parsed.customUrl
        : undefined;
    const dim = typeof parsed.dim === 'number' ? Math.max(0, Math.min(65, Math.round(parsed.dim))) : 0;
    const blur = typeof parsed.blur === 'number' ? Math.max(0, Math.min(16, Math.round(parsed.blur))) : 0;
    if (id === 'custom' && !customUrl) {
      return { ...DEFAULT_WALLPAPER_CONFIG, fit, dim, blur };
    }
    return {
      id,
      customUrl,
      customName: typeof parsed.customName === 'string' ? parsed.customName.slice(0, 60) : undefined,
      fit,
      dim,
      blur,
    };
  } catch {
    return DEFAULT_WALLPAPER_CONFIG;
  }
}

export function saveWallpaperConfig(config: WallpaperConfig): boolean {
  try {
    localStorage.setItem(WALLPAPER_STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}
