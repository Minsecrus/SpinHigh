import type { TtsProviderPlugin } from '../../core/types';

let cachedZhVoice: SpeechSynthesisVoice | null = null;

function pickChineseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return cachedZhVoice;
  cachedZhVoice =
    voices.find(
      (v) =>
        /zh[-_]CN/i.test(v.lang) &&
        /Xiaoxiao|Xiaoyi|Tingting|Mei-Jia|Google|Microsoft/i.test(v.name)
    ) ||
    voices.find((v) => /zh[-_]CN/i.test(v.lang)) ||
    voices.find((v) => /^zh/i.test(v.lang)) ||
    null;
  return cachedZhVoice;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    pickChineseVoice();
  };
}

export const webSpeechTtsPlugin: TtsProviderPlugin = {
  id: 'web-speech',
  name: '浏览器中文 TTS',
  speak(text, { rate, volume }) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return Promise.resolve();
    }
    const clean = text.trim();
    if (!clean) return Promise.resolve();

    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve();
        }
      };
      const maxWait = Math.min(4500, Math.max(1200, clean.length * 360));
      const timer = window.setTimeout(done, maxWait);

      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = 'zh-CN';
        utter.rate = Math.max(0.6, Math.min(2.0, rate));
        utter.volume = Math.max(0, Math.min(1, volume));
        const voice = pickChineseVoice();
        if (voice) utter.voice = voice;
        utter.onend = done;
        utter.onerror = done;
        window.speechSynthesis.speak(utter);
      } catch {
        done();
      }
    });
  },
  stop() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  },
};
