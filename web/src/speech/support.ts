// Feature detection for the Web Speech API. Chrome and Edge on desktop support recognition.
export function getRecognitionCtor(): (new () => any) | null {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/** A phone or tablet (Android, iPhone, iPad). */
export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const uad = (navigator as any).userAgentData;
  if (uad?.mobile || uad?.platform === 'Android') return true;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  // iPadOS asks for desktop pages but has a touch screen.
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
}

/**
 * Phones give the microphone to one listener at a time: while the page holds its own
 * microphone stream, speech recognition hears silence. There, recognition gets the
 * microphone to itself (no level meter and no voice clips on the answer sheet).
 */
export const recognitionSharesMic = () => !isMobileBrowser();

export const hasRecognition = typeof window !== 'undefined' && !!getRecognitionCtor();
export const hasSynthesis = typeof window !== 'undefined' && 'speechSynthesis' in window;

export const UNSUPPORTED_MESSAGE = "Voice input isn't supported in this browser. Use Chrome or Edge, or try 'Type instead'.";
