// Saved per roll number in localStorage. Its hash goes into the session header.
export interface CalibrationProfile {
  roll: string;
  createdAt: string;
  /** Best recogniser language for English answers and commands, e.g. "en-IN". */
  langEn: string;
  langHi: string;
  /** How long to wait for more words before a sentence is formatted (600 to 2500 ms). */
  pauseMs: number;
  /** Personal corrections, used ONLY in maths mode and for commands. Never applied to answer text. */
  corrections: Record<string, string>;
  scores: { english: number; hindi: number; maths: number; commands: number };
  snrDb: number | null;
  hindiVoice: boolean;
  onDevice: string;
  learnedWords: string[];
  demo?: boolean;
}

const KEY = (roll: string) => `bolpen.calibration.${roll}`;

export function loadCalibration(roll: string): CalibrationProfile | null {
  try {
    const raw = localStorage.getItem(KEY(roll));
    return raw ? (JSON.parse(raw) as CalibrationProfile) : null;
  } catch {
    return null;
  }
}

export function saveCalibration(p: CalibrationProfile) {
  localStorage.setItem(KEY(p.roll), JSON.stringify(p));
}

export function forgetCorrections(roll: string) {
  const p = loadCalibration(roll);
  if (p) saveCalibration({ ...p, corrections: {} });
}

export function demoCalibration(roll: string): CalibrationProfile {
  return {
    roll,
    createdAt: new Date().toISOString(),
    langEn: 'en-IN',
    langHi: 'hi-IN',
    pauseMs: 1000,
    corrections: {},
    scores: { english: 0.9, hindi: 0.85, maths: 0.8, commands: 1 },
    snrDb: null,
    hindiVoice: false,
    onDevice: 'unknown',
    learnedWords: [],
    demo: true,
  };
}
