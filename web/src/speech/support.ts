// Feature detection for the Web Speech API. Chrome and Edge on desktop support recognition.
export function getRecognitionCtor(): (new () => any) | null {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const hasRecognition = typeof window !== 'undefined' && !!getRecognitionCtor();
export const hasSynthesis = typeof window !== 'undefined' && 'speechSynthesis' in window;

export const UNSUPPORTED_MESSAGE = "Voice input isn't supported in this browser. Use Chrome or Edge, or try 'Type instead'.";
