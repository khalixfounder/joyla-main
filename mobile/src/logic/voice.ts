import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

/**
 * Navigator ovozi. O'zbekcha ovoz bo'lsa — o'sha; bo'lmasa turkcha (lotin o'zbekchani yaxshi o'qiydi), so'ng standart.
 */
let webVoice: SpeechSynthesisVoice | null | undefined;
let nativeLang: string | undefined;

function pickWeb() {
  if (webVoice !== undefined || typeof window === 'undefined' || !window.speechSynthesis) return;
  const vs = window.speechSynthesis.getVoices();
  if (!vs.length) return;
  webVoice = vs.find((v) => v.lang.toLowerCase().startsWith('uz')) ?? vs.find((v) => v.lang.toLowerCase().startsWith('tr')) ?? null;
}
if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => { webVoice = undefined; pickWeb(); };
} else if (Platform.OS !== 'web') {
  Speech.getAvailableVoicesAsync()
    .then((vs) => { nativeLang = (vs.find((v) => v.language.startsWith('uz')) ?? vs.find((v) => v.language.startsWith('tr')))?.language; })
    .catch(() => {});
}

export function say(text: string) {
  try {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !window.speechSynthesis) return;
      pickWeb();
      const u = new SpeechSynthesisUtterance(text);
      if (webVoice) { u.voice = webVoice; u.lang = webVoice.lang; }
      u.rate = 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      return;
    }
    Speech.stop();
    Speech.speak(text, { language: nativeLang, rate: 1 });
  } catch {
    /* ovoz bo'lmasa — jim */
  }
}
export function hush() {
  try {
    if (Platform.OS === 'web') window.speechSynthesis?.cancel();
    else Speech.stop();
  } catch {}
}
