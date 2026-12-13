import { signal } from '@preact/signals';
import { mergeAccess, type AccessProfile } from '@shared/access';
import type { CentreExam, CentrePaper, Student } from '@shared/centre';
import type { Paper } from '@shared/paper';
import { api, ServerConfig } from '../api';
import { parsePaper } from '../paper/parse';
import { CLASS10_DEMO_TEXT, SAMPLE_DURATION_MIN, SAMPLE_PAPER_TEXT } from '../paper/sample';

// What the invigilator prepared. Stored in this browser (the exam laptop).
export interface SetupConfig {
  paperText: string;
  paper: Paper;
  durationMin: number;
  compensatory: boolean;
  candidateName: string;
  roll: string;
  code: string;
  createdAt: string;
  preferOnDevice: boolean;
  /** Result of the optional on-device speech check (only run when someone asks for it). */
  onDeviceStatus?: string;
  /** Pictures of the printed questions, by question id ("Q1"), from the paper builder. */
  images?: Record<string, string>;
  /** Whether students may do rough work by voice for each question (on unless the invigilator turns it off). */
  roughWork?: boolean;
  /** A pause ends the sentence with a full stop. On unless set false (older setups); not shown as a setting. */
  pauseFullStops?: boolean;
  /** Set when the candidate logged in to an exam set by the exam centre: which exam (its title and start time), and which student. */
  centre?: { examId: string; studentId: string; title?: string; startsAt?: string };
  /** Lock mode: fullscreen, pause on leaving the exam, the invigilator unlocks. */
  lock?: boolean;
  /** Camera proctoring for this exam. */
  camera?: boolean;
  /** The on-screen scientific calculator is allowed in this exam. */
  calculator?: boolean;
  /** The candidate's accessibility profile, applied when the exam opens: from the class list (with the paper's display defaults) or the setup screen. */
  access?: AccessProfile;
}

/** The exam computer's setup for an exam set by the centre, after the candidate logged in. There is no start code: the invigilator starts every computer. */
export function setupFromCentre(exam: CentreExam, paper: CentrePaper, student: Student): SetupConfig {
  const parsed = parsePaper(paper.source).paper;
  return {
    paperText: paper.source,
    paper: withImages(parsed, paper.images),
    images: paper.images,
    durationMin: exam.durationMin,
    // Compensatory time when the exam allows it and the student's record says so.
    compensatory: exam.compensatory && student.compensatory,
    candidateName: student.name,
    roll: student.roll,
    code: '',
    createdAt: new Date().toISOString(),
    preferOnDevice: false,
    pauseFullStops: exam.fullStopsOnPauses,
    centre: { examId: exam.id, studentId: student.id, title: exam.title, startsAt: exam.startsAt },
    lock: exam.locked,
    camera: exam.camera,
    calculator: !!exam.calculator,
    // Everyday settings, then the paper's display defaults, then the student's own profile.
    access: mergeAccess(paper.display, student.access),
  };
}

/** The paper with each question's picture attached. */
export function withImages(paper: Paper, images: Record<string, string> | undefined): Paper {
  if (!images || !Object.keys(images).length) return paper;
  return { ...paper, questions: paper.questions.map((q) => (images[q.id] ? { ...q, image: images[q.id] } : q)) };
}

const KEY = 'bolpen.setup';

export const serverConfig = signal<ServerConfig>({ demoMode: true, centreName: 'Demo Exam Centre', appVersion: '0.1.0' });

const CONFIG_KEY = 'bolpen.serverConfig';

export async function loadServerConfig() {
  // The last config seen, so the app opens straight away with no internet (and keeps the centre's name).
  try {
    const saved = localStorage.getItem(CONFIG_KEY);
    if (saved) serverConfig.value = { ...serverConfig.value, ...JSON.parse(saved) };
  } catch {
    /* nothing saved yet */
  }
  try {
    serverConfig.value = await api.config();
    localStorage.setItem(CONFIG_KEY, JSON.stringify(serverConfig.value));
  } catch {
    /* offline or server down: keep the last known config, or the defaults */
  }
}

export function newStartCode(): string {
  const n = crypto.getRandomValues(new Uint16Array(1))[0] % 9000;
  return String(1000 + n);
}

export function compensatoryMinutes(durationMin: number, on: boolean): number {
  // DEPwD OM 10 Aug 2022: not less than 20 minutes per hour of examination; never less than 5 minutes.
  return on ? Math.max(5, Math.ceil((durationMin * 20) / 60)) : 0;
}

/** The stand-in candidate of a sample exam when nobody is signed in. */
export const DEMO_CANDIDATE = { candidateName: 'Demo Student', roll: 'DEMO-001' };

/** The exam the tests run on, with the first demo paper. The screens use sampleSetup and demoSetup. */
export function defaultSetup(): SetupConfig {
  const { paper } = parsePaper(SAMPLE_PAPER_TEXT);
  return {
    paperText: SAMPLE_PAPER_TEXT,
    paper,
    durationMin: SAMPLE_DURATION_MIN,
    compensatory: true,
    ...DEMO_CANDIDATE,
    code: newStartCode(),
    createdAt: new Date().toISOString(),
    preferOnDevice: false,
  };
}

export function loadSetup(): SetupConfig | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SetupConfig) : null;
  } catch {
    return null;
  }
}

export function saveSetup(s: SetupConfig) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    throw new Error('This browser has no room to save the paper. Use fewer pages, or smaller boxes around each question.');
  }
}

/** The easy Class X paper (writing, maths, a drawing, multiple choice, a number): what "Set up one laptop" starts with. */
export function sampleSetup(): SetupConfig {
  return { ...defaultSetup(), paperText: CLASS10_DEMO_TEXT, paper: parsePaper(CLASS10_DEMO_TEXT).paper };
}

/** The sample exam of the live demo: the easy paper with the calculator, so a judge can try every kind of answer in a few minutes. */
export function demoSetup(): SetupConfig {
  return { ...sampleSetup(), calculator: true };
}

/** An older demo paper saved in this browser, by its title: it is never shown again. A paper someone wrote here is kept. */
export function isOldSample(s: SetupConfig): boolean {
  return s.roll === DEMO_CANDIDATE.roll && /^title: (?:Bolpen Demo Paper|Sample Paper · Class X)/.test(s.paperText);
}

/** In demo mode there is always a ready session so judges can start straight away. */
export function ensureDemoSetup(): SetupConfig | null {
  const existing = loadSetup();
  // An older demo paper is replaced by the current one.
  if ((existing && !isOldSample(existing)) || !serverConfig.value.demoMode) return existing;
  const s = demoSetup();
  saveSetup(s);
  return s;
}
