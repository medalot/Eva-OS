import { useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Upload,
  Link2,
  Check,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  BUILTIN_WALLPAPERS,
  DEFAULT_WALLPAPER_CONFIG,
  isValidImageUrl,
  type WallpaperConfig,
  type WallpaperFit,
} from '../data/wallpapers.ts';

interface WallpaperPickerModalProps {
  open: boolean;
  config: WallpaperConfig;
  darkMode: boolean;
  onChange: (next: WallpaperConfig) => boolean;
  onClose: () => void;
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      // Keep small images or SVGs untouched
      if (file.type === 'image/svg+xml' || result.length < 1_400_000) {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const maxDim = 1920;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function WallpaperPickerModal({
  open,
  config,
  darkMode,
  onChange,
  onClose,
}: WallpaperPickerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState(
    config.id === 'custom' && config.customUrl?.startsWith('http') ? config.customUrl : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, WebP, GIF, or SVG image file.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const dataUrl = await compressImageFile(file);
      const saved = onChange({
        ...config,
        id: 'custom',
        customUrl: dataUrl,
        customName: file.name.slice(0, 60),
      });
      if (!saved) {
        setError('Image is too large for browser storage. Try a smaller wallpaper or image URL.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wallpaper.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!isValidImageUrl(trimmed)) {
      setError('Enter a valid https:// or http:// image URL.');
      return;
    }
    setError(null);
    const saved = onChange({
      ...config,
      id: 'custom',
      customUrl: trimmed,
      customName: trimmed.replace(/^https?:\/\//i, '').slice(0, 48),
    });
    if (!saved) {
      setError('Unable to save wallpaper URL to browser storage.');
    }
  };

  const fitOptions: Array<{ id: WallpaperFit; label: string }> = [
    { id: 'cover', label: 'Fill' },
    { id: 'contain', label: 'Fit' },
    { id: 'center', label: 'Center' },
  ];

  return (
    <div
      className="fixed inset-0 z-[950] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eva-wallpaper-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] rounded-xl bg-white dark:bg-[#121923] border border-slate-300/85 dark:border-slate-700/85 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ImageIcon className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2
                id="eva-wallpaper-title"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Wallpaper &amp; background
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Choose a built-in Eva OS wallpaper, upload your own image, or paste a URL.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallpaper picker"
            className="w-8 h-8 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Built-in gallery */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Built-in wallpapers
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {BUILTIN_WALLPAPERS.map((wp) => {
                const active = config.id === wp.id;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => {
                      setError(null);
                      onChange({ ...config, id: wp.id });
                    }}
                    className={`group text-left rounded-lg overflow-hidden border transition-all ${
                      active
                        ? 'border-[#0067C0] dark:border-[#3B82F6] ring-2 ring-[#0067C0]/30 dark:ring-[#3B82F6]/35'
                        : 'border-slate-200 dark:border-slate-700/80 hover:border-slate-400 dark:hover:border-slate-500'
                    }`}
                  >
                    <div className="relative h-20 w-full overflow-hidden">
                      {wp.kind === 'image' && wp.imageUrl ? (
                        <img
                          src={wp.imageUrl}
                          alt={wp.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : wp.kind === 'gradient' ? (
                        <div
                          className="w-full h-full"
                          style={{ backgroundImage: darkMode ? wp.gradientDark : wp.gradientLight }}
                        />
                      ) : (
                        <div className="win11-wallpaper w-full h-full relative">
                          <div
                            className="win11-bloom-petal w-20 h-20 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-12 opacity-70"
                            style={{
                              background:
                                'linear-gradient(135deg, rgba(255,255,255,0.6) 0%, rgba(56,149,246,0.5) 55%, rgba(29,78,216,0.3) 100%)',
                            }}
                          />
                        </div>
                      )}
                      {active && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#0067C0] dark:bg-[#2563EB] text-white flex items-center justify-center shadow-xs">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="px-2.5 py-2 bg-slate-50/90 dark:bg-slate-800/70">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {wp.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {wp.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Image Upload & URL */}
          <div className="space-y-2.5 pt-3 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Custom wallpaper (saved locally)
              </div>
              {config.id === 'custom' && config.customName && (
                <span className="text-[11px] text-[#0067C0] dark:text-[#60A5FA] truncate max-w-[240px]">
                  Active: {config.customName}
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                {busy ? 'Loading image…' : 'Upload image'}
              </button>

              <form onSubmit={handleApplyUrl} className="flex flex-1 gap-2 min-w-0">
                <div className="relative flex-1 min-w-0">
                  <Link2 className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://example.com/wallpaper.jpg"
                    className="w-full h-9 pl-8 pr-3 rounded-lg text-xs bg-slate-50 dark:bg-[#0D131C] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  Apply URL
                </button>
              </form>
            </div>

            {error && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
            )}
          </div>

          {/* Display Adjustments */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-200/80 dark:border-slate-800">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">Fit mode</div>
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800/80">
                {fitOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...config, fit: opt.id })}
                    className={`py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                      config.fit === opt.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Dim scrim</span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {config.dim}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={65}
                step={5}
                value={config.dim}
                onChange={(e) => onChange({ ...config, dim: Number(e.target.value) })}
                className="w-full accent-[#0067C0]"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Background blur</span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {config.blur}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={config.blur}
                onChange={(e) => onChange({ ...config, blur: Number(e.target.value) })}
                className="w-full accent-[#0067C0]"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/85 dark:bg-[#0D131C]/80 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setUrlInput('');
              onChange(DEFAULT_WALLPAPER_CONFIG);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Eva Bloom
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
