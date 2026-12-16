/** Text-to-speech using the device's built-in voices (Web Speech API). */

export const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Common languages offered in the collection settings. */
export const TTS_LANGS: { code: string; label: string }[] = [
  { code: 'fr-FR', label: 'Français' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'es-ES', label: 'Español' },
  { code: 'de-DE', label: 'Deutsch' },
  { code: 'it-IT', label: 'Italiano' },
  { code: 'pt-PT', label: 'Português' },
  { code: 'pt-BR', label: 'Português (Brasil)' },
  { code: 'nl-NL', label: 'Nederlands' },
  { code: 'sv-SE', label: 'Svenska' },
  { code: 'pl-PL', label: 'Polski' },
  { code: 'ru-RU', label: 'Русский' },
  { code: 'el-GR', label: 'Ελληνικά' },
  { code: 'ar-SA', label: 'العربية' },
  { code: 'he-IL', label: 'עברית' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'zh-CN', label: '中文 (普通话)' },
  { code: 'ja-JP', label: '日本語' },
  { code: 'ko-KR', label: '한국어' },
  { code: 'la', label: 'Latina' },
];

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices();
  const l = lang.toLowerCase();
  const base = l.split('-')[0];
  return (
    voices.find((v) => v.lang.toLowerCase() === l) ??
    voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(base))
  );
}

export function speak(text: string, lang: string | null) {
  if (!ttsSupported || !text.trim()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (lang) {
    u.lang = lang;
    const v = pickVoice(lang);
    if (v) u.voice = v;
  }
  speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (ttsSupported) speechSynthesis.cancel();
}

if (ttsSupported) {
  // Some browsers load voices asynchronously.
  speechSynthesis.getVoices();
}
