export interface EvaVoicePack {
  id: string;
  name: string;
  languageLabel: string;
  bcp47: string;
  modelId: string;
  engine: 'piper' | 'system';
  sizeMB: number;
  license: string;
  sampleRateHz: number;
  description: string;
  samplePhrase: string;
  pitch: number;
  rate: number;
  voiceHints: string[];
  compact?: boolean;
}

export const VOICE_PACK_STORAGE_KEY = 'eva-voice-packs-v1';

export const FREE_FEMALE_VOICE_PACKS: EvaVoicePack[] = [
  {
    id: 'eva-browser-lite',
    name: 'Eva Lite (Built-in)',
    languageLabel: 'Auto / Host OS',
    bcp47: 'en-US',
    modelId: 'web-speech-female-auto',
    engine: 'system',
    sizeMB: 0,
    license: 'Built-in (Free)',
    sampleRateHz: 24000,
    description: 'Zero-download fallback using your device’s installed female voice. Ideal for Pi Zero and the 12–18 MB seed.',
    samplePhrase: 'Hello, I am Eva. Your lightweight built-in voice is ready.',
    pitch: 1.08,
    rate: 1.0,
    voiceHints: ['samantha', 'aria', 'jenny', 'zira', 'karen', 'moira', 'google us english', 'female'],
    compact: true,
  },
  {
    id: 'eva-amy-en-us',
    name: 'Amy — Warm US',
    languageLabel: 'English (US)',
    bcp47: 'en-US',
    modelId: 'en_US-amy-medium',
    engine: 'piper',
    sizeMB: 63,
    license: 'MIT (Piper)',
    sampleRateHz: 22050,
    description: 'Balanced, natural everyday female voice for desktop, handhelds, and home servers.',
    samplePhrase: 'Hi, I am Eva using the Amy voice pack. Ready to adapt your system.',
    pitch: 1.06,
    rate: 1.01,
    voiceHints: ['samantha', 'aria', 'jenny', 'ava', 'allison', 'susan', 'zira', 'google us english'],
  },
  {
    id: 'eva-lessac-en-us',
    name: 'Lessac — Studio US',
    languageLabel: 'English (US)',
    bcp47: 'en-US',
    modelId: 'en_US-lessac-medium',
    engine: 'piper',
    sizeMB: 63,
    license: 'MIT (Piper)',
    sampleRateHz: 22050,
    description: 'Clear, calm studio narrator voice suited for HUD readouts and long status summaries.',
    samplePhrase: 'Eva online. All adaptive drivers and self-learning rules are active.',
    pitch: 0.99,
    rate: 0.98,
    voiceHints: ['allison', 'victoria', 'ava', 'jenny', 'michelle', 'samantha', 'google us english'],
  },
  {
    id: 'eva-alba-en-gb',
    name: 'Alba — Crisp UK',
    languageLabel: 'English (UK)',
    bcp47: 'en-GB',
    modelId: 'en_GB-alba-medium',
    engine: 'piper',
    sizeMB: 63,
    license: 'MIT (Piper)',
    sampleRateHz: 22050,
    description: 'Crisp British female voice trained on clean speech corpora for low-noise clarity.',
    samplePhrase: 'Hello, Eva speaking with the Alba British voice pack. How can I help?',
    pitch: 1.04,
    rate: 1.0,
    voiceHints: ['google uk english female', 'serena', 'kate', 'libby', 'sonia', 'hazel', 'martha', 'en-gb'],
  },
  {
    id: 'eva-evak-de',
    name: 'Eva K — Compact DE',
    languageLabel: 'Deutsch',
    bcp47: 'de-DE',
    modelId: 'de_DE-eva_k-x_low',
    engine: 'piper',
    sizeMB: 28,
    license: 'Apache-2.0 (Piper)',
    sampleRateHz: 16000,
    description: 'Compact German female model (28 MB) tuned for low-RAM SBCs and Raspberry Pi Zero 2 W.',
    samplePhrase: 'Hallo, ich bin Eva. Dein System ist bereit und optimiert.',
    pitch: 1.03,
    rate: 1.0,
    voiceHints: ['anna', 'petra', 'katja', 'hedda', 'google deutsch', 'de-de'],
    compact: true,
  },
  {
    id: 'eva-siwis-fr',
    name: 'Siwis — Clear FR',
    languageLabel: 'Français',
    bcp47: 'fr-FR',
    modelId: 'fr_FR-siwis-medium',
    engine: 'piper',
    sizeMB: 63,
    license: 'CC0 (Piper)',
    sampleRateHz: 22050,
    description: 'Public-domain French female voice with clean articulation and gentle pacing.',
    samplePhrase: 'Bonjour, je suis Eva. Votre système adaptatif est prêt.',
    pitch: 1.05,
    rate: 0.99,
    voiceHints: ['amelie', 'audrey', 'denise', 'hortense', 'google français', 'fr-fr'],
  },
  {
    id: 'eva-sharvard-es',
    name: 'Sharvard — ES',
    languageLabel: 'Español (ES)',
    bcp47: 'es-ES',
    modelId: 'es_ES-sharvard-medium',
    engine: 'piper',
    sizeMB: 63,
    license: 'Open Dataset (Piper)',
    sampleRateHz: 22050,
    description: 'Official Piper European Spanish female speaker option for bilingual upgrades.',
    samplePhrase: 'Hola, soy Eva. Tu sistema está listo para crecer.',
    pitch: 1.04,
    rate: 1.0,
    voiceHints: ['monica', 'paulina', 'elvira', 'helena', 'google español', 'es-es', 'es-'],
  },
  {
    id: 'eva-huayan-zh',
    name: 'Huayan — ZH',
    languageLabel: '中文 (简体)',
    bcp47: 'zh-CN',
    modelId: 'zh_CN-huayan-medium',
    engine: 'piper',
    sizeMB: 63,
    license: 'MIT (Piper)',
    sampleRateHz: 22050,
    description: 'Natural Mandarin Chinese female voice pack for localized voice commands and alerts.',
    samplePhrase: '你好，我是 Eva，系统已准备就绪。',
    pitch: 1.05,
    rate: 1.0,
    voiceHints: ['ting-ting', 'tingting', 'xiaoxiao', 'huihui', 'google 普通话', 'zh-cn'],
  },
];

export const DEFAULT_INSTALLED_VOICE_PACKS = ['eva-browser-lite', 'eva-amy-en-us'];
export const DEFAULT_ACTIVE_VOICE_PACK = 'eva-amy-en-us';

export function getVoicePackById(id: string): EvaVoicePack {
  return (
    FREE_FEMALE_VOICE_PACKS.find((p) => p.id === id) ?? FREE_FEMALE_VOICE_PACKS[0]
  );
}

const KNOWN_MALE_VOICE_RE = /\b(david|mark|george|daniel|alex|fred|tom|oliver|ryan|guy|james|richard|thomas|faber|kareem|jorge|diego|hans|henrik|reed|rocko|eddy|albert)\b/i;
const KNOWN_FEMALE_VOICE_RE = /\b(female|woman|samantha|aria|jenny|zira|karen|moira|tessa|victoria|ava|allison|susan|hazel|libby|sonia|kate|serena|martha|anna|petra|katja|hedda|amelie|audrey|denise|hortense|monica|paulina|elvira|helena|ting-ting|tingting|xiaoxiao|huihui|kyoko|haruka|luciana|hoda|salma|laila)\b/i;

export function pickBestFemaleBrowserVoice(
  voices: SpeechSynthesisVoice[],
  pack: EvaVoicePack,
  fallbackLang?: string
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const target = (pack.id === 'eva-browser-lite' && fallbackLang ? fallbackLang : pack.bcp47).toLowerCase();
  const targetPrefix = target.split('-')[0];

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -999;

  for (const v of voices) {
    const vLang = (v.lang || '').toLowerCase();
    const vName = (v.name || '').toLowerCase();
    let score = 0;

    if (vLang === target) score += 60;
    else if (vLang.startsWith(targetPrefix)) score += 35;

    for (const hint of pack.voiceHints) {
      if (vName.includes(hint)) score += 28;
    }
    if (KNOWN_FEMALE_VOICE_RE.test(vName)) score += 25;
    if (KNOWN_MALE_VOICE_RE.test(vName)) score -= 45;
    if (vName.includes('natural') || vName.includes('neural') || vName.includes('google')) score += 8;

    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }

  return best;
}

export function speakWithVoicePack(
  text: string,
  pack: EvaVoicePack,
  fallbackBcp47?: string
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 280));
    const voices = window.speechSynthesis.getVoices();
    const matched = pickBestFemaleBrowserVoice(voices, pack, fallbackBcp47);
    if (matched) {
      utter.voice = matched;
      utter.lang = matched.lang || fallbackBcp47 || pack.bcp47;
    } else {
      utter.lang = fallbackBcp47 || pack.bcp47;
    }
    utter.pitch = pack.pitch;
    utter.rate = pack.rate;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors cleanly
  }
}
