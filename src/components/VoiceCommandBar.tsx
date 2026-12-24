import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX, X, Send, Sparkles } from 'lucide-react';
import type {
  ConnectivityMode,
  DeploymentMode,
  HardwareProfile,
  InputMode,
  NavSection,
  ShellAction,
} from '../types.ts';
import { useI18n } from '../i18n/index.tsx';
import {
  FREE_FEMALE_VOICE_PACKS,
  getVoicePackById,
  speakWithVoicePack,
} from '../data/voicePacks.ts';

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<{
    isFinal?: boolean;
    0: { transcript: string };
  }>;
}

type SpeechCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export interface VoiceCommandBarProps {
  open: boolean;
  onClose: () => void;
  profiles: HardwareProfile[];
  activeProfile: HardwareProfile;
  connectivity: ConnectivityMode;
  darkMode: boolean;
  learnedContext: string;
  onOpenWindow: (id: NavSection) => void;
  onSelectProfile: (id: string) => void;
  onSetConnectivity: (mode: ConnectivityMode) => void;
  onToggleDark: () => void;
  onOpenExport: (mode?: DeploymentMode) => void;
  onOpenTour: () => void;
  onStartMining: () => void;
  onStopMining: () => void;
  onLearnRule: (rule: string) => void;
  onExecuteShellAction: (action: ShellAction) => void;
  onNotify: (title: string, body: string, tone?: 'info' | 'success' | 'warning') => void;
  activeVoicePackId?: string;
  installedVoicePacks?: string[];
  onSelectVoicePack?: (packId: string) => void;
  onOpenKeypad?: (mode?: 'numpad' | 'qwerty') => void;
  onCloseKeypad?: () => void;
  onSetInputMode?: (mode: InputMode) => void;
  onOpenWallpaper?: () => void;
  onSelectWallpaper?: (presetId: 'next' | 'eva-bloom' | 'aurora-glass' | 'sunrise-pearl' | 'emerald-dusk' | 'nordic-slate' | 'warm-sand') => void;
}

export function VoiceCommandBar({
  open,
  onClose,
  profiles,
  activeProfile,
  connectivity,
  darkMode,
  learnedContext,
  onOpenWindow,
  onSelectProfile,
  onSetConnectivity,
  onToggleDark,
  onOpenExport,
  onOpenTour,
  onStartMining,
  onStopMining,
  onLearnRule,
  onExecuteShellAction,
  onNotify,
  activeVoicePackId = 'eva-amy-en-us',
  installedVoicePacks = [],
  onSelectVoicePack,
  onOpenKeypad,
  onCloseKeypad,
  onSetInputMode,
  onOpenWallpaper,
  onSelectWallpaper,
}: VoiceCommandBarProps) {
  const activeVoicePack = getVoicePackById(activeVoicePackId);
  const { languageMeta } = useI18n();
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [interim, setInterim] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [lastHeard, setLastHeard] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<BrowserSpeechRecognition | null>(null);

  const bcp47Lang = languageMeta.posixLocale.split('.')[0].replace('_', '-');
  const supported = isSpeechSupported();

  const speak = useCallback(
    (text: string) => {
      if (!speakReplies) return;
      speakWithVoicePack(text, activeVoicePack, bcp47Lang);
    },
    [speakReplies, activeVoicePack, bcp47Lang]
  );

  const respond = useCallback(
    (msg: string, spoken?: string) => {
      setReply(msg);
      speak(spoken ?? msg);
    },
    [speak]
  );

  const processTranscript = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      setLastHeard(text);
      setInterim('');
      setError(null);
      const lower = text.toLowerCase();

      // 1. Self-learning teach commands
      const teachMatch = text.match(/^(?:eva\s+)?(?:remember|learn)(?:\s+that)?\s+(.+)$/i);
      if (teachMatch && teachMatch[1]) {
        const rule = teachMatch[1].trim();
        onLearnRule(rule);
        respond(`Saved to Eva memory: "${rule}"`, `Got it. I will remember: ${rule}`);
        onNotify('Eva learned a rule', rule, 'success');
        return;
      }

      // 2. Appearance
      if (/\bdark\s*(mode|theme)\b/.test(lower)) {
        if (!darkMode) onToggleDark();
        respond('Switched to Dark Mica mode.');
        return;
      }
      if (/\blight\s*(mode|theme)\b/.test(lower)) {
        if (darkMode) onToggleDark();
        respond('Switched to Light Mica mode.');
        return;
      }

      // 3. Connectivity
      if (/\b(go\s+offline|offline\s+mode|disable\s+(wi-?fi|ethernet|lan|network)|disconnect)\b/.test(lower)) {
        onSetConnectivity('offline');
        respond('Offline mode enabled. Queuing updates until data returns.');
        return;
      }
      if (/\b(metered|cellular\s+mode|save\s+data)\b/.test(lower)) {
        onSetConnectivity('metered');
        respond('Metered data mode enabled.');
        return;
      }
      if (/\b((enable|use|connect|switch\s+to)\s+(ethernet|wired|lan)|ethernet\s+mode|wired\s+mode)\b/.test(lower)) {
        onSetConnectivity('online');
        respond('Wired Ethernet online mode enabled with DHCP ready.');
        return;
      }
      if (/\b(go\s+online|online\s+mode|enable\s+wi-?fi|connect)\b/.test(lower)) {
        onSetConnectivity('online');
        respond('Online Wi-Fi / Ethernet mode enabled.');
        return;
      }

      // 4. Mining
      if (/\b(start|run|resume)\s+(mining|miners|bitcoin)\b/.test(lower)) {
        onStartMining();
        onOpenWindow('miner');
        respond('Started ESP32 and Bitaxe Bitcoin mining fleet.');
        return;
      }
      if (/\b(stop|pause|halt)\s+(mining|miners|bitcoin)\b/.test(lower)) {
        onStopMining();
        respond('Paused Bitcoin mining fleet.');
        return;
      }

      // 5. Tour, Wallpaper, Keypad & Deploy
      if (/\b(next|cycle|switch|random)\s+(wallpaper|background)\b/.test(lower)) {
        onSelectWallpaper?.('next');
        respond('Switched to the next wallpaper.');
        return;
      }
      if (/\b(wallpaper|background)\b/.test(lower)) {
        if (/\baurora\b/.test(lower)) {
          onSelectWallpaper?.('aurora-glass');
          respond('Wallpaper set to Aurora Glass.');
          return;
        }
        if (/\bsunrise|pearl\b/.test(lower)) {
          onSelectWallpaper?.('sunrise-pearl');
          respond('Wallpaper set to Sunrise Pearl.');
          return;
        }
        if (/\bemerald|forest|green\b/.test(lower)) {
          onSelectWallpaper?.('emerald-dusk');
          respond('Wallpaper set to Emerald Dusk.');
          return;
        }
        if (/\bslate|nordic\b/.test(lower)) {
          onSelectWallpaper?.('nordic-slate');
          respond('Wallpaper set to Nordic Slate.');
          return;
        }
        if (/\bsand|warm\b/.test(lower)) {
          onSelectWallpaper?.('warm-sand');
          respond('Wallpaper set to Warm Sand.');
          return;
        }
        if (/\b(reset|default|bloom)\b/.test(lower)) {
          onSelectWallpaper?.('eva-bloom');
          respond('Wallpaper reset to Eva Bloom.');
          return;
        }
        onOpenWallpaper?.();
        respond('Opening wallpaper picker.');
        return;
      }
      if (/\b(touch\s*mode|touchscreen\s*mode|enable\s+touch)\b/.test(lower)) {
        onSetInputMode?.('touch');
        respond('Touch mode enabled with larger touch targets.');
        return;
      }
      if (/\b(mouse\s*mode|desktop\s*pointer|pointer\s*mode)\b/.test(lower)) {
        onSetInputMode?.('mouse');
        respond('Mouse mode enabled with compact precision targets.');
        return;
      }
      if (/\b(auto\s*input|auto\s*pointer)\b/.test(lower)) {
        onSetInputMode?.('auto');
        respond('Input mode set to auto-detect mouse and touchscreen.');
        return;
      }
      if (/\b(close|hide|dismiss)\s+(keypad|numpad|keyboard)\b/.test(lower)) {
        onCloseKeypad?.();
        respond('Closed the built-in keypad.');
        return;
      }
      if (/\b(open|show|launch|use)\s+(the\s+)?(built-in\s+)?(numpad|number\s+pad|keypad)\b/.test(lower)) {
        onOpenKeypad?.('numpad');
        respond('Opened the built-in numeric keypad.');
        return;
      }
      if (/\b(open|show|launch|use)\s+(the\s+)?(touch|virtual|on-?screen)?\s*keyboard\b/.test(lower)) {
        onOpenKeypad?.('qwerty');
        respond('Opened the built-in touch keyboard.');
        return;
      }
      if (/\b(tour|walkthrough|guide)\b/.test(lower)) {
        onOpenTour();
        respond('Opening the Eva OS guided tour.');
        return;
      }
      if (/\b(deploy|export|build\s+iso|installer)\b/.test(lower)) {
        const mode: DeploymentMode = lower.includes('seedling')
          ? 'seedling'
          : lower.includes('hud')
            ? 'hud'
            : lower.includes('on the go') || lower.includes('portable')
              ? 'on-the-go'
              : lower.includes('standard')
                ? 'standard'
                : 'all-in-one';
        onOpenExport(mode);
        respond(`Opening ${mode} ISO deployment builder.`);
        return;
      }

      // 6. Switch device profile
      if (/\b(switch|select|use|target|change)\b/.test(lower)) {
        const found = profiles.find((p) => {
          const pn = p.name.toLowerCase();
          if (lower.includes(pn)) return true;
          if (p.id === 'rpi-zero-2w' && (lower.includes('pi zero') || lower.includes('zero 2'))) return true;
          if (p.id === 'rpi-5-8gb' && (lower.includes('pi 5') || lower.includes('raspberry pi 5'))) return true;
          if (p.id === 'switch-handheld-arm64' && lower.includes('switch')) return true;
          if (p.id === 'pc-handheld-x64' && (lower.includes('steam deck') || lower.includes('handheld') || lower.includes('ally'))) return true;
          if (p.id === 'smart-tv-box-arm64' && (lower.includes('tv') || lower.includes('living room'))) return true;
          if (p.id === 'esp32-btc-miner' && (lower.includes('esp32') || lower.includes('bitaxe') || lower.includes('miner board'))) return true;
          if (p.id === 'mobile-phone-arm64' && lower.includes('phone')) return true;
          if (p.id === 'tablet-arm64' && lower.includes('tablet')) return true;
          if (p.id === 'gpu-rack-server' && lower.includes('server')) return true;
          if (p.id === 'workstation-tower-x64' && lower.includes('workstation')) return true;
          if (p.id === 'desktop-tower-x64' && lower.includes('desktop')) return true;
          return false;
        });
        if (found) {
          onSelectProfile(found.id);
          respond(`Switched active device to ${found.name}.`);
          return;
        }
      }

      // 7. Open apps
      const appTargets: Array<{ id: NavSection; match: RegExp; label: string }> = [
        { id: 'hardware', match: /\b(device\s*manager|drivers?|hardware)\b/, label: 'Device Manager' },
        { id: 'evolution', match: /\b(open\s+eva|evolution|ai\s+panel|memory)\b/, label: 'Eva' },
        { id: 'browser', match: /\b(browser|web|internet\s+app)\b/, label: 'Eva Secure Browser' },
        { id: 'compat', match: /\b(apps?|compatibility|proton|android|google\s+apps)\b/, label: 'App Support' },
        { id: 'optimizer', match: /\b(updates?|firmware|optimizer|tune)\b/, label: 'Eva Update' },
        { id: 'miner', match: /\b(miner|mining|bitcoin|btc)\b/, label: 'Eva Miner' },
        { id: 'console', match: /\b(terminal|console|shell)\b/, label: 'Terminal' },
        { id: 'overview', match: /\b(system|overview|home|dashboard)\b/, label: 'System' },
      ];
      if (/\b(open|show|go\s+to|launch)\b/.test(lower)) {
        const hit = appTargets.find((t) => t.match.test(lower));
        if (hit) {
          onOpenWindow(hit.id);
          respond(`Opened ${hit.label}.`);
          return;
        }
      }

      // 8. Natural-language query via Eva AI backend
      if (connectivity === 'offline') {
        respond('Offline mode active. Built-in voice controls work locally; reconnect for AI questions.');
        return;
      }

      setBusy(true);
      try {
        const resp = await fetch('/api/os/shell', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command: text,
            learnedContext,
            context: {
              via: 'voice',
              profile: activeProfile.name,
              arch: activeProfile.arch,
              ramGB: activeProfile.ramGB,
              connectivity,
              drivers: activeProfile.drivers.map((d) => ({
                id: d.id,
                subsystem: d.subsystem,
                status: d.status,
              })),
            },
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          setError(data?.error || 'Eva could not answer that voice command.');
          return;
        }
        const out = String(data.output || 'Done.').trim();
        respond(out, out.split('\n').slice(0, 3).join('. '));
        if (Array.isArray(data.actions) && data.actions.length > 0) {
          for (const act of data.actions as ShellAction[]) {
            onExecuteShellAction(act);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to reach Eva AI.');
      } finally {
        setBusy(false);
      }
    },
    [
      activeProfile,
      connectivity,
      darkMode,
      learnedContext,
      onExecuteShellAction,
      onLearnRule,
      onNotify,
      onOpenExport,
      onOpenTour,
      onOpenKeypad,
      onCloseKeypad,
      onSetInputMode,
      onOpenWallpaper,
      onSelectWallpaper,
      onOpenWindow,
      onSelectProfile,
      onSetConnectivity,
      onStartMining,
      onStopMining,
      onToggleDark,
      profiles,
      respond,
    ]
  );

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      // Ignore
    }
    recRef.current = null;
    setListening(false);
    setInterim('');
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError('This browser does not expose SpeechRecognition. Type a command below instead.');
      return;
    }
    stopListening();
    setError(null);
    const rec = new Ctor();
    rec.lang = bcp47Lang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      let live = '';
      let finalText = '';
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        const part = res[0]?.transcript || '';
        if (res.isFinal) finalText += part;
        else live += part;
      }
      setInterim(live);
      if (finalText.trim()) {
        setListening(false);
        void processTranscript(finalText);
      }
    };
    rec.onerror = (ev) => {
      setListening(false);
      setInterim('');
      const code = ev?.error;
      if (code === 'not-allowed') {
        setError('Microphone permission denied. Allow mic access in your browser bar or type below.');
      } else if (code !== 'aborted' && code !== 'no-speech') {
        setError(`Voice capture error: ${code || 'unknown'}.`);
      }
    };
    rec.onend = () => {
      setListening(false);
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setError('Could not start microphone capture.');
      setListening(false);
    }
  }, [bcp47Lang, processTranscript, stopListening]);

  useEffect(() => {
    if (!open) stopListening();
    return () => stopListening();
  }, [open, stopListening]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Eva Voice Commands"
      className="mica-window fixed bottom-[62px] left-1/2 -translate-x-1/2 z-[925] w-[min(520px,calc(100vw-24px))] rounded-2xl border border-slate-300/80 dark:border-slate-700/80 shadow-2xl overflow-hidden"
    >
      <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              Eva Voice Commands ({bcp47Lang})
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Try &ldquo;switch to Pi Zero&rdquo;, &ldquo;open miner&rdquo;, &ldquo;dark mode&rdquo;, or &ldquo;remember keep RAM low&rdquo;
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !speakReplies;
              setSpeakReplies(next);
              if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
            }}
            title={speakReplies ? 'Mute spoken replies' : 'Enable spoken replies'}
            aria-label={speakReplies ? 'Mute spoken replies' : 'Enable spoken replies'}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            {speakReplies ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              stopListening();
              onClose();
            }}
            aria-label="Close voice commands"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        {onSelectVoicePack && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <label htmlFor="eva-voice-select" className="shrink-0">
              Voice pack:
            </label>
            <select
              id="eva-voice-select"
              value={activeVoicePack.id}
              onChange={(e) => {
                onSelectVoicePack(e.target.value);
                const next = getVoicePackById(e.target.value);
                if (speakReplies) speakWithVoicePack(next.samplePhrase, next, bcp47Lang);
              }}
              className="flex-1 min-w-0 h-7 px-2 rounded-lg text-[11px] bg-white/90 dark:bg-[#0D131C] border border-slate-300/80 dark:border-slate-700 text-slate-800 dark:text-slate-100"
            >
              {FREE_FEMALE_VOICE_PACKS.filter(
                (p) => p.engine === 'system' || installedVoicePacks.includes(p.id)
              ).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sizeMB === 0 ? 'built-in' : `${p.sizeMB} MB`})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => speakWithVoicePack(activeVoicePack.samplePhrase, activeVoicePack, bcp47Lang)}
              className="px-2 py-1 rounded-md border border-slate-300/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 shrink-0"
            >
              Test
            </button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={listening ? stopListening : startListening}
            className={`h-10 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-2 transition-colors shrink-0 ${
              listening
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {listening ? 'Stop' : 'Speak'}
          </button>

          <form
            className="flex-1 flex items-center gap-1.5 min-w-0"
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualInput.trim() || busy) return;
              const cmd = manualInput;
              setManualInput('');
              void processTranscript(cmd);
            }}
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder={
                listening
                  ? interim || 'Listening...'
                  : supported
                    ? 'Or type a voice command...'
                    : 'Type command (speech API unavailable in browser)...'
              }
              className="flex-1 h-10 px-3 rounded-xl text-xs bg-white/90 dark:bg-[#0D131C] border border-slate-300/90 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0067C0]/40 min-w-0"
            />
            <button
              type="submit"
              disabled={!manualInput.trim() || busy}
              aria-label="Send command"
              className="h-10 w-10 rounded-xl flex items-center justify-center bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {(error || interim || lastHeard || reply || busy) && (
          <div className="rounded-xl p-3 bg-slate-100/85 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1.5 text-xs">
            {listening && (
              <div className="text-[#0067C0] dark:text-[#60A5FA] font-medium">
                {interim ? `Hearing: "${interim}"` : 'Listening for your command...'}
              </div>
            )}
            {!listening && lastHeard && (
              <div className="text-slate-500 dark:text-slate-400">
                You: <span className="text-slate-800 dark:text-slate-200">&ldquo;{lastHeard}&rdquo;</span>
              </div>
            )}
            {busy && <div className="text-slate-500 dark:text-slate-400">Eva is thinking...</div>}
            {reply && (
              <pre className="whitespace-pre-wrap break-words font-sans text-slate-900 dark:text-slate-100 leading-relaxed max-h-32 overflow-y-auto">
                {reply}
              </pre>
            )}
            {error && <div className="text-rose-600 dark:text-rose-400">{error}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
