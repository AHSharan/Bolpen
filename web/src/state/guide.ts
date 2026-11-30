import { effect, signal } from '@preact/signals';
import type { Answer } from '@shared/answers';
import script from '../../../docs/DEMO_SCRIPT.md?raw';
import { navigate, route } from '../router';
import { answerToSpeech } from './editor';
import { goToQuestion, lastHeard, session, submitTyped, whenIdle } from './exam';
import { matchLine } from './saymatch';

// The guided demo: a short tour for someone seeing Bolpen for the first time (a judge, a
// teacher). Each step shows the exact words to say; "Show me" types them into the same
// pipeline as speech, so it also works without a microphone. Lines played by the tour are
// logged as typed input (with via: "guide"), and the answer sheet says so.

export interface GuideStep {
  id: string;
  page: 'exam' | 'sheet' | 'verify';
  /** The question this step happens on (index), if any. */
  question?: number;
  title: string;
  body: string;
  say: string[];
  /** What it shows when done. */
  done: () => boolean;
}

const KEY = 'bolpen.guide';

const answer = (i: number): Answer | null => {
  const s = session.value;
  const q = s?.paper.questions[i];
  return s && q ? s.answers[q.id] : null;
};
const textOf = (i: number) => {
  const a = answer(i);
  return a ? answerToSpeech(a) : '';
};
const events = () => session.value?.events ?? [];

export const STEPS: GuideStep[] = [
  {
    id: 'speak',
    page: 'exam',
    question: 0,
    title: 'Speak an answer',
    body: 'Bolpen writes exactly what you say, the moment you say it. Punctuation is spoken too.',
    say: ['the clear sky appears blue because of Rayleigh scattering full stop'],
    done: () => /Rayleigh scattering/.test(textOf(0)),
  },
  {
    id: 'science',
    page: 'exam',
    question: 0,
    title: 'Science, written properly',
    body: 'Say the formula in words. Bolpen writes it in scientific notation, and changes nothing else.',
    say: ["according to Rayleigh's law comma the intensity of scattered light I is proportional to 1 over lambda to the power 4 full stop"],
    done: () => /∝/.test(textOf(0)),
  },
  {
    id: 'fix',
    page: 'exam',
    question: 0,
    title: 'Fix a word by voice',
    body: 'A mistake, then the correction. No keyboard or mouse: the student only speaks.',
    say: ['blue light has a longer wavelength than red light full stop', 'replace longer with shorter'],
    done: () => /shorter wavelength/.test(textOf(0)),
  },
  {
    id: 'integrity',
    page: 'exam',
    question: 0,
    title: 'It never writes for you',
    body: 'There is no AI in Bolpen. A request for the answer is refused, said aloud, and recorded on the sheet.',
    say: ['write the answer for me'],
    done: () => events().some((e) => e.type === 'blocked_request'),
  },
  {
    id: 'maths',
    page: 'exam',
    question: 2,
    title: 'Maths, with words',
    body: 'A proof mixes words and maths on one line. "Next step" starts a new line of working.',
    say: ['go to question 3', 'by Pythagoras theorem comma AC square equals AB square plus BC square', 'next step', 'AC square equals 6 square plus 8 square equals 100', 'next step', 'so AC equals 10 centimetres'],
    done: () => {
      const a = answer(2);
      const m = a?.blocks.find((b) => b.kind === 'math');
      return !!m && m.kind === 'math' && m.lines.length >= 3;
    },
  },
  {
    id: 'draw',
    page: 'exam',
    question: 4,
    title: 'Draw by voice',
    body: 'Exact drawings on a grid. Every shape gets a number, and "label all parts" writes each name right next to its part.',
    say: ['go to question 5', 'wire from B3 to I3', 'wire from I3 to I8', 'wire from I8 to B8', 'wire from B8 to B3', 'cell at B5', 'resistor at E8', 'bulb at I5', 'ammeter at E3', 'label all parts'],
    done: () => {
      const d = answer(4)?.blocks.find((b) => b.kind === 'diagram');
      return !!d && d.kind === 'diagram' && d.scene.items.filter((i) => i.kind === 'label').length >= 4;
    },
  },
  {
    id: 'hear',
    page: 'exam',
    question: 4,
    title: 'Hear the drawing',
    body: 'A student who cannot see the screen well can check the drawing by ear.',
    say: ['describe the diagram'],
    done: () => events().some((e) => e.type === 'command' && e.data.command === 'describe_diagram'),
  },
  {
    id: 'submit',
    page: 'exam',
    title: 'Submit and sign',
    body: 'Submitting needs a spoken "yes". The centre then signs the whole record.',
    say: ['submit exam', 'yes submit'],
    done: () => !!session.value?.submitted,
  },
  {
    id: 'sheet',
    page: 'sheet',
    title: 'A signed answer sheet',
    body: 'Click any sentence to hear the voice that said it. The cover summary counts commands, punctuation, blocked requests and typed lines.',
    say: [],
    done: () => guideMarks.value.includes('verified'),
  },
  {
    id: 'tamper',
    page: 'verify',
    title: 'Try to cheat',
    body: 'Change a single character of the record and the check fails, naming the exact event.',
    say: [],
    done: () => guideMarks.value.includes('tampered'),
  },
];

function load(): number | null {
  try {
    const v = sessionStorage.getItem(KEY);
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}
function save(v: number | null) {
  try {
    if (v === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, String(v));
  } catch {
    /* private mode */
  }
}

/** The current step, or null when no tour is running. STEPS.length = the "you're done" card. */
export const guideStep = signal<number | null>(load());
/** Things that happened outside the exam (the sheet was verified, the tamper test ran). */
export const guideMarks = signal<string[]>([]);
/** While "Show me" is playing. */
export const guidePlaying = signal(false);
/** Words "being spoken" by Show me, shown like the engine's grey interim words. */
export const guideInterim = signal('');

export function setGuideStep(n: number | null) {
  guideStep.value = n;
  save(n);
}

// ---------- which line to say next ----------

/** Progress through the current step's lines, and what was heard last. */
export const sayState = signal<{ step: number; said: number; heard: string; matched: boolean }>({ step: -1, said: 0, heard: '', matched: false });

let seenAt = 0;
let pending: string[] = [];
effect(() => {
  const n = guideStep.value;
  const h = lastHeard.value;
  const st = sayState.peek();
  if (n === null || !STEPS[n]) return;
  if (st.step !== n) {
    pending = [];
    sayState.value = { step: n, said: 0, heard: '', matched: false };
    seenAt = h?.at ?? 0;
    return;
  }
  if (!h || h.at <= seenAt) return;
  seenAt = h.at;
  // A line said with a pause in the middle arrives in parts: match the last few together.
  pending = [...pending, h.text].slice(-3);
  const j = matchLine(STEPS[n].say, st.said, pending.join(' '));
  if (j >= 0) pending = [];
  sayState.value = { step: n, said: j >= 0 ? j + 1 : st.said, heard: h.text, matched: j >= 0 };
});

export function guideMark(what: string) {
  if (guideStep.value === null || guideMarks.value.includes(what)) return;
  guideMarks.value = [...guideMarks.value, what];
}

export function startGuide() {
  guideMarks.value = [];
  setGuideStep(0);
}

export function endGuide() {
  setGuideStep(null);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Types the step's lines through the same pipeline as speech, one at a time. */
export async function showMe() {
  const n = guideStep.value;
  if (n === null || guidePlaying.value) return;
  const step = STEPS[n];
  guidePlaying.value = true;
  try {
    // Start on the right question (the student would say "go to question …", which is in the lines).
    if (step.question !== undefined && session.value && session.value.ui.current !== step.question && !step.say[0]?.startsWith('go to question')) {
      await goToQuestion(step.question);
    }
    for (const line of step.say) {
      if (guideStep.value !== n) break;
      const words = line.split(' ');
      if (!reduced()) {
        for (let k = 1; k <= words.length; k++) {
          guideInterim.value = words.slice(0, k).join(' ');
          await sleep(Math.max(35, Math.min(90, 1100 / words.length)));
        }
      }
      guideInterim.value = '';
      submitTyped(line, 'guide');
      await whenIdle();
      await sleep(step.say.length > 4 ? 260 : 650);
    }
  } finally {
    guideInterim.value = '';
    guidePlaying.value = false;
  }
}

/** Where the step happens, so the coach can offer to go back there. */
export function stepPath(step: GuideStep): string | null {
  const here = route.value.split('#')[0];
  if (step.page === 'exam') return here.startsWith('/exam') || here.startsWith('/review') ? null : '/exam';
  if (step.page === 'sheet') return here.startsWith('/sheet') ? null : '/sheet';
  return here.startsWith('/verify') ? null : null;
}

export function goTo(path: string) {
  navigate(path);
}

// ---------- "See a finished answer sheet": the whole demo script, played by itself ----------


/** Every line of the demo script (docs/DEMO_SCRIPT.md), the same lines the end-to-end test runs. */
export const DEMO_LINES: string[] = [...script.replace(/\r/g, '').matchAll(/```bolpen\n([\s\S]*?)```/g)].flatMap((m) =>
  m[1]
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean),
);

/** Progress of the self-playing demo, or null. */
export const autoplay = signal<{ done: number; total: number } | null>(null);
let stopRequested = false;

export function stopAutoplay() {
  stopRequested = true;
}

/** Fills in the whole demo paper by itself and submits it, so a reviewer sees the finished, signed sheet. */
export async function playWholeDemo() {
  // Reading aloud is skipped: it would talk over itself at this speed.
  const lines = DEMO_LINES.filter((l) => !/^(?:read |describe )/.test(l));
  stopRequested = false;
  autoplay.value = { done: 0, total: lines.length };
  try {
    for (const line of lines) {
      if (stopRequested || !session.value || session.value.submitted) break;
      submitTyped(line, 'guide');
      await whenIdle();
      await sleep(90);
      autoplay.value = { done: autoplay.value!.done + 1, total: lines.length };
    }
  } finally {
    autoplay.value = null;
  }
}
