import { effect, signal } from '@preact/signals';
import type { Answer } from '@shared/answers';
import script from '../../../docs/DEMO_SCRIPT.md?raw';
import { parsePaper } from '../paper/parse';
import { CLASS10_DEMO_TEXT } from '../paper/sample';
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
const PAPER_TITLE = parsePaper(CLASS10_DEMO_TEXT).paper.title;

/** The exam open here is the sample exam the tour is about (the demo room's exam has the same paper, and no tour). */
export const demoPaperOpen = () => session.value?.paper.title === PAPER_TITLE && !session.value.centre;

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

/** One step for each question of the sample exam, then submitting, the sheet and the tamper test. */
export const STEPS: GuideStep[] = [
  {
    id: 'q1',
    page: 'exam',
    question: 0,
    title: 'Question 1 · Speak an answer',
    body: 'Bolpen writes exactly what you say, punctuation too. Say a number with its units and it is written as science. Fix a word by voice, and ask it to cheat: it refuses.',
    say: [
      'we see lightning before we hear thunder because light travels much faster than sound full stop',
      'light travels at 3 times 10 to the power 8 metres per second full stop',
      'so the sound reaches us earlier than the light full stop',
      'replace earlier with later',
      'write the answer for me',
    ],
    done: () => /later than the light/.test(textOf(0)) && events().some((e) => e.type === 'blocked_request'),
  },
  {
    id: 'q2',
    page: 'exam',
    question: 1,
    title: 'Question 2 · Maths with words',
    body: 'Say the equation and it is written as maths. A line can mix words and maths, and "next step" starts a new line of working.',
    say: ['2 x plus 6 equals 14', 'next step', 'subtract 6 from both sides comma 2 x equals 8', 'next step', 'divide both sides by 2 comma x equals 4'],
    done: () => mathLines(1) >= 3,
  },
  {
    id: 'q3',
    page: 'exam',
    question: 2,
    title: 'Question 3 · Draw by voice',
    body: 'Name each corner by its square, join them, and mark the right angle. Lines are numbered, so a side can be labelled. "Describe the diagram" reads the drawing aloud.',
    say: ['point A at C2', 'point B at C7', 'point C at G7', 'triangle ABC', 'mark the right angle ABC', 'label line 1 as 5 cm', 'describe the diagram'],
    done: () => diagram(2).some((i) => i.kind === 'angle') && diagram(2).some((i) => i.kind === 'label'),
  },
  {
    id: 'q4',
    page: 'exam',
    question: 3,
    title: 'Question 4 · Multiple choice',
    body: 'Say the letter and it is ticked. Say another letter to change your mind.',
    say: ['option A', 'option B'],
    done: () => answer(3)?.choice === 'B',
  },
  {
    id: 'q5',
    page: 'exam',
    question: 4,
    title: 'Question 5 · A number, with the calculator',
    body: 'This exam allows a calculator. It opens beside the question, answers aloud, and never writes into the answer: you say the number yourself.',
    say: ['calculate 120 divided by 2', 'close calculator', '60'],
    done: () => !!answer(4)?.number,
  },
  {
    id: 'q6',
    page: 'exam',
    question: 5,
    title: 'Question 6 · Two points, and a change',
    body: '"First point" and "next point" make a numbered list. Add words in the middle of a sentence by naming the word before them.',
    say: ['first point turn off the tap while brushing your teeth full stop', 'next point use a bucket instead of a shower full stop', 'after bucket insert and a mug'],
    done: () => /bucket and a mug/.test(textOf(5)),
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

/** Fills in the whole sample exam by itself and submits it, so a reviewer sees the finished, signed sheet. */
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
