import type { Answer, DiagramBlock } from '@shared/answers';
import { isObjective, type Question } from '@shared/paper';
import { emptyScene } from '@shared/scene';
import { explain } from '../interpreter/commands';
import { commandKey, normaliseContent, removeFillers } from '../interpreter/normalise';
import type { Mode } from '../interpreter/types';
import { earcon } from '../speech/earcons';
import type { Utterance } from '../speech/types';
import { examLang, stringsFor } from '../ui/i18n';
import { emptyAnswer, newId } from './editor';
import { isTabName } from './exam-parts';
import { confirmPrompt, currentQuestion, log, paperQuestion, paused, session, setAnswer, showChip, spelling } from './exam';

// Rough work is a rough sheet: words, lines of maths and as many diagrams as the student needs, in
// the order they were made. These few steps move between them. Everything else said there goes
// through the interpreter as anywhere else: a diagram command draws on the newest diagram, and
// every change is logged and saved the same way as on an answer.

export type RoughStep = 'diagram' | 'next_diagram' | 'writing' | 'maths';

/**
 * The three switches above rough work, and what each tap says. Diagram goes back to the newest
 * drawing ("diagram mode"); "add a diagram" and "next diagram" are said for another grid.
 */
export const ROUGH_MODES: { mode: Mode; say: string }[] = [
  { mode: 'text', say: 'back to writing' },
  { mode: 'maths', say: 'maths' },
  { mode: 'diagram', say: 'diagram mode' },
];

const PHRASES: Record<RoughStep, string[]> = {
  diagram: ['add a diagram', 'add diagram', 'add a drawing', 'add a figure', 'add a graph', 'draw a diagram', 'make a diagram', 'new diagram', 'new drawing', 'diagram', 'a diagram', 'diagram banao', 'chitra banao', 'चित्र बनाओ', 'डायग्राम बनाओ'],
  next_diagram: ['next diagram', 'another diagram', 'one more diagram', 'next drawing', 'another drawing', 'next figure', 'next graph', 'agla diagram', 'agla chitra', 'अगला चित्र', 'अगला डायग्राम'],
  writing: ['back to writing', 'back to text', 'go back to writing', 'back to words', 'continue writing', 'done drawing', 'stop drawing', 'writing', 'next', 'wapas likho', 'वापस लिखो'],
  maths: ['maths', 'math', 'mathematics', 'maths working', 'math working', 'do maths', 'ganit', 'गणित'],
};
const STEP = new Map(Object.entries(PHRASES).flatMap(([step, phrases]) => phrases.map((p) => [commandKey(p), step as RoughStep])));

// The names on the three switches, said on their own in the exam's language ("say what you see").
const NAMES: Record<'writing' | 'maths' | 'diagram', string[]> = {
  writing: ['लेखन', 'రాత', 'લેખન', 'ಬರಹ'],
  maths: ['గణితం', 'ગણિત', 'ಗಣಿತ'],
  diagram: ['चित्र', 'आकृती', 'బొమ్మ', 'આકૃતિ', 'ಚಿತ್ರ'],
};
for (const [step, names] of Object.entries(NAMES)) for (const n of names) STEP.set(commandKey(n), step as RoughStep);

/** One word that is a step only when it changes something: "next" while writing is a word to write. */
const LOOSE = new Set(['writing', 'next', 'diagram', 'a diagram', ...[...NAMES.writing, ...NAMES.diagram].map((n) => commandKey(n))]);

/**
 * What a whole utterance asks of rough work, or null when it is something to write or another
 * command. Pure. A lone "next" or "writing" means "back to writing" only from maths or a diagram,
 * and a lone "diagram" starts one only when not already drawing.
 */
export function roughStep(transcript: string, mode: Mode): RoughStep | null {
  const key = commandKey(removeFillers(normaliseContent(transcript))).replace(/\s+please$/, '');
  const step = STEP.get(key) ?? null;
  if (LOOSE.has(key) && ((step === 'writing' && mode === 'text') || (step === 'diagram' && mode === 'diagram'))) return null;
  return step;
}

/** The area being written is rough work: a question's rough work, or the space under a multiple-choice or numerical question. */
export function inRoughWork(): boolean {
  const s = session.value;
  const q = paperQuestion.value;
  return !!s && !!q && s.header.kind !== 'notebook' && (!!s.ui.rough || isObjective(q.mode));
}

/** A new, empty grid after everything else in the rough work. Pure. */
export function addDiagram(a: Answer, outline?: string): Answer {
  const d: DiagramBlock = { kind: 'diagram', id: newId('d'), scene: emptyScene(outline), steps: [] };
  return { ...a, blocks: [...a.blocks, d] };
}

/** The last diagram in the rough work is a grid with nothing drawn on it yet, and nothing comes after it. */
function emptyAtEnd(a: Answer): boolean {
  const last = a.blocks[a.blocks.length - 1];
  return last?.kind === 'diagram' && !last.scene.items.length;
}

const diagramCount = (a: Answer) => a.blocks.filter((b) => b.kind === 'diagram').length;

/** Answers made by "add a diagram", so leaving the grid before drawing on it takes it back. */
const added = new WeakSet<Answer>();

/**
 * Leaving a grid nothing was drawn on takes it back, as if it was never added: it is not kept in
 * the rough work, and "undo" does not have to step over it.
 */
export function takeBackEmptyDiagram(qid: string) {
  const s = session.value;
  const a = s?.answers[qid];
  if (!s || !a || !added.has(a) || !emptyAtEnd(a)) return;
  const stack = s.undo[qid] ?? [];
  s.answers = { ...s.answers, [qid]: stack[stack.length - 1] ?? emptyAnswer(qid) };
  s.undo = { ...s.undo, [qid]: stack.slice(0, -1) };
  s.redo = { ...s.redo, [qid]: [] };
  session.value = { ...s };
}

function setMode(q: Question, mode: Mode) {
  const s = session.value!;
  s.ui = { ...s.ui, mode, modeByQuestion: { ...s.ui.modeByQuestion, [q.id]: mode } };
  session.value = { ...s };
}

async function newDiagram(q: Question, u: Utterance, step: RoughStep) {
  const s = session.value!;
  const a = s.answers[q.id] ?? emptyAnswer(q.id);
  const fresh = emptyAtEnd(a);
  const n = diagramCount(a) + (fresh ? 0 : 1);
  if (fresh && s.ui.mode === 'diagram') {
    earcon('error');
    return showChip(explain(u.transcript, `diagram ${n} has nothing on it yet. Say "point A at C3" to draw on it.`), 'hint');
  }
  if (!fresh) {
    const next = addDiagram(a, q.outline);
    added.add(next);
    setAnswer(q.id, next);
  }
  setMode(q, 'diagram');
  await log({ type: 'mode_switch', questionId: q.id, utteranceId: u.id, data: { mode: 'diagram', diagram: n, step } });
  earcon('recognised');
  showChip(explain(u.transcript, `diagram ${n}, on a new grid. Say "point A at C3" to draw, "next diagram" for another, or "back to writing".`), 'info');
}

async function leaveFor(mode: 'text' | 'maths', q: Question, u: Utterance) {
  const s = session.value!;
  if (s.ui.mode === mode) return showChip(mode === 'text' ? 'You are already writing words.' : 'You are already writing maths.', 'hint');
  if (s.ui.mode === 'diagram') takeBackEmptyDiagram(q.id);
  setMode(q, mode);
  await log({ type: 'mode_switch', questionId: q.id, utteranceId: u.id, data: { mode } });
  earcon('recognised');
  showChip(explain(u.transcript, mode === 'text' ? 'back to writing' : 'maths for your working. Say "back to writing" for words.'), 'info');
}

/** Handles "add a diagram", "next diagram", "back to writing" and "maths" in rough work. False when the utterance is not one of them. */
export async function handleRoughStep(u: Utterance): Promise<boolean> {
  const s = session.value;
  const q = currentQuestion.value;
  if (!s || !q || !inRoughWork()) return false;
  // Not while listening is paused, a question waits for "yes", or letters are being spelled.
  if ((paused.value && u.via !== 'tap') || confirmPrompt.value || spelling.value !== null) return false;
  const step = roughStep(u.transcript, s.ui.mode);
  if (!step) return false;
  // On a choice or number question of a paper with a Mathematics part, the part and this switch
  // share a word. Each has the name printed on it: "maths" is the switch, "mathematics" the tab.
  const onSwitch = commandKey(stringsFor(examLang(s.paper)).modeName.maths) === commandKey(removeFillers(normaliseContent(u.transcript)));
  if (step === 'maths' && !onSwitch && !s.ui.rough && isObjective(q.mode) && isTabName(u.transcript, s.paper)) return false;
  if (step === 'diagram' || step === 'next_diagram') await newDiagram(q, u, step);
  else await leaveFor(step === 'maths' ? 'maths' : 'text', q, u);
  return true;
}
