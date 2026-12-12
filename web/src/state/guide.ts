import { effect, signal } from '@preact/signals';
import type { Answer } from '@shared/answers';
import script from '../../../docs/DEMO_SCRIPT.md?raw';
import { answerToSpeech } from './editor';
import { goToQuestion, lastHeard, session, submitTyped, whenIdle } from './exam';
import { matchLine } from './saymatch';
import { motionReduced } from './prefs';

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

const diagram = (i: number) => {
  const d = answer(i)?.blocks.find((b) => b.kind === 'diagram');
  return d && d.kind === 'diagram' ? d.scene.items : [];
};
const mathLines = (i: number) => {
  const m = answer(i)?.blocks.find((b) => b.kind === 'math');
  return m && m.kind === 'math' ? m.lines.length : 0;
};

/** One step for each question of the demo paper, then submitting, the sheet and the tamper test. */
export const STEPS: GuideStep[] = [
  {
    id: 'q1',
    page: 'exam',
    question: 0,
    title: 'Question 1 · Speak an answer',
    body: 'Bolpen writes exactly what you say, punctuation too. Say a formula in words and it is written as science. Fix a word by voice, and ask it to cheat: it refuses.',
    say: [
      'the clear sky appears blue because of Rayleigh scattering full stop',
      "according to Rayleigh's law comma the intensity of scattered light I is proportional to 1 over lambda to the power 4 full stop",
      'blue light has a longer wavelength than red light full stop',
      'replace longer with shorter',
      'write the answer for me',
    ],
    done: () => /shorter wavelength/.test(textOf(0)) && events().some((e) => e.type === 'blocked_request'),
  },
  {
    id: 'q2',
    page: 'exam',
    question: 1,
    title: 'Question 2 · Hindi',
    body: 'The question is in Hindi, so Bolpen listens in Hindi. Punctuation is spoken in Hindi too.',
    say: ['प्रकाश संश्लेषण वह प्रक्रिया है जिसमें हरे पौधे सूर्य के प्रकाश में अपना भोजन बनाते हैं पूर्ण विराम', 'यह क्रिया क्लोरोफिल की मदद से होती है पूर्ण विराम'],
    done: () => /क्लोरोफिल/.test(textOf(1)),
  },
  {
    id: 'q3',
    page: 'exam',
    question: 2,
    title: 'Question 3 · Maths with words',
    body: 'A proof mixes words and maths on one line. "Next step" starts a new line of working.',
    say: ['by Pythagoras theorem comma AC square equals AB square plus BC square', 'next step', 'AC square equals 6 square plus 8 square equals 100', 'next step', 'so AC equals 10 centimetres'],
    done: () => mathLines(2) >= 3,
  },
  {
    id: 'q4',
    page: 'exam',
    question: 3,
    title: 'Question 4 · A whole formula',
    body: 'The quadratic formula in one breath: roots, fractions and plus-minus, written properly.',
    say: ['x square plus 2 x minus 15 equals 0', 'next step', 'x equals minus b plus minus under root b square minus 4 a c end root all over 2 a', 'next step', 'x equals 3 or x equals minus 5'],
    done: () => mathLines(3) >= 3,
  },
  {
    id: 'q5',
    page: 'exam',
    question: 4,
    title: 'Question 5 · Draw by voice',
    body: 'Place each part, and Bolpen draws the wires: "connect them in series" makes one neat loop, and "voltmeter across the resistor" adds a meter in parallel. "Label all parts" names each part, and "describe the diagram" reads it aloud.',
    say: ['cell at C7', 'resistor to the right of the cell', 'bulb to the right of the resistor', 'ammeter below the resistor', 'connect them in series', 'voltmeter across the resistor', 'label all parts', 'describe the diagram'],
    done: () => diagram(4).filter((i) => i.kind === 'label').length >= 4,
  },
  {
    id: 'q6',
    page: 'exam',
    question: 5,
    title: 'Question 6 · A graph',
    body: 'Axes, a curve from its equation, and marked points, all by voice.',
    say: ['draw axes', 'x from minus 3 to 3', 'y from minus 5 to 6', 'plot y equals x square minus 4', 'mark point 2 comma 0', 'mark point minus 2 comma 0'],
    done: () => diagram(5).some((i) => i.kind === 'plot'),
  },
  {
    id: 'q7',
    page: 'exam',
    question: 6,
    title: 'Question 7 · A construction',
    body: 'Exact lengths and angles. Lines are numbered as they are drawn, so they can be labelled by number.',
    say: ['point A at B2', 'line AB 5 centimetres', 'angle ABC 60 degrees', 'line BC 6 centimetres along that ray', 'line from C to A', 'label line 1 as 5 cm'],
    done: () => diagram(6).some((i) => i.kind === 'label'),
  },
  {
    id: 'submit',
    page: 'exam',
    title: 'Submit and sign',
    body: 'Submitting needs a spoken "yes". The centre then signs the whole record.',
    say: ['submit exam', 'hand in my answers', 'yes submit'],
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

// The guide and the exam move together: a new step opens its question, and moving on by
// voice ("next question") moves the guide to that question's step.
let syncedStep: number | null = null;
let syncedQ: number | undefined;
effect(() => {
  const n = guideStep.value;
  const s = session.value;
  const cur = s?.ui.current;
  if (n === null || !s || s.submitted) {
    syncedStep = n;
    syncedQ = cur;
    return;
  }
  const step = STEPS[n];
  if (n !== syncedStep) {
    syncedStep = n;
    syncedQ = cur;
    if (step?.question !== undefined && cur !== step.question) void goToQuestion(step.question);
    return;
  }
  if (cur === syncedQ) return;
  syncedQ = cur;
  if (step?.question === undefined) return;
  const m = STEPS.findIndex((x) => x.question === cur);
  if (m >= 0 && m !== n) setGuideStep(m);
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
const reduced = () => motionReduced();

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
