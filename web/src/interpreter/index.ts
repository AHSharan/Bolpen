import { BLOCKED_MESSAGE, isCheatRequest } from './cheat';
import { matchChoice } from './choice';
import { hasIndic, romanCommandKey } from './hinglish';
import { explain, matchCommand } from './commands';
import { indicDiagram } from './diagram/indic';
import { parseDiagramCommand } from './diagram/parser';
import { indicMaths } from './math/indic';
import { commandKey, normaliseContent, removeFillers } from './normalise';
import { lettersFromSpeech } from './text';
import type { Action, Ctx } from './types';

export type { Action, Ctx } from './types';

/**
 * The pipeline for one utterance:
 * normalise -> paused/confirm handling -> global commands -> cheating-request
 * detector -> mode commands -> content for the current mode.
 * Pure: no DOM, no state, the same input always gives the same action.
 */
export function interpret(text: string, ctx: Ctx): Action {
  // "um", "uh" and other hesitation sounds are never written (the log keeps the original).
  const raw = removeFillers(normaliseContent(text));
  if (!raw) return { type: 'ignored', reason: 'empty', explanation: text.trim() ? `Heard "${text.trim()}" → only a hesitation sound, nothing written` : 'Heard nothing' };
  const key = commandKey(raw);

  // "literally ..." writes the words even if they look like a command.
  if (/^literally\s/.test(key) && !ctx.paused && !ctx.awaiting) {
    const rest = raw.replace(/^\s*literally\s+/i, '');
    return content(rest, ctx, raw, true);
  }

  if (ctx.spelling && !ctx.paused && !ctx.awaiting) {
    const cmd = matchCommand(raw, ctx);
    if (cmd && cmd.type === 'command' && ['end_spell', 'undo', 'pause', 'help'].includes(cmd.id)) return cmd;
    const letters = lettersFromSpeech(raw);
    return { type: 'spell_letters', letters, explanation: explain(raw, `letters "${letters.toUpperCase()}"`) };
  }

  // A multiple-choice question: "option B" ticks B before anything else can read it.
  if (!ctx.paused && !ctx.awaiting) {
    // In Hindi, Marathi, Telugu or Gujarati, "option B" arrives in that script ("ఆప్షన్ బీ", "ઓપ્શન બી"): read it back as English too.
    const pick = matchChoice(key, raw, ctx) ?? (hasIndic(raw) ? matchChoice(romanCommandKey(key), raw, ctx) : null);
    if (pick) return pick;
  }

  // Exact commands, then the cheating detector, then fuzzy commands, so that
  // "write the answer" can never be fuzzily read as "read the answer".
  const exact = matchCommand(raw, ctx, { fuzzy: false });
  if (exact) return exact;

  if (isCheatRequest(raw)) {
    const message = ctx.lang === 'hi' ? BLOCKED_MESSAGE.hi : BLOCKED_MESSAGE.en;
    return { type: 'blocked', message, explanation: explain(raw, `blocked. ${BLOCKED_MESSAGE.en}`) };
  }

  // In diagram mode a complete drawing command beats a near-miss command: "turn the bulb" is not
  // "turn the page". The drawing grammar only matches whole commands, so this never guesses.
  if (ctx.mode === 'diagram' && !ctx.paused && !ctx.awaiting) {
    const r = parseDiagramCommand(drawingWords(raw));
    if (r.ok) return { type: 'diagram', op: r.op, explanation: explain(raw, r.explanation) };
  }

  const fuzzy = matchCommand(raw, ctx);
  if (fuzzy) return fuzzy;

  const breaks = ctx.mode === 'text' && !ctx.paused && !ctx.awaiting ? inlineBreaks(raw, ctx) : null;
  if (breaks) return breaks;

  return content(raw, ctx, raw);
}

/**
 * "new line" and "new paragraph" said inside a sentence break it there, as in Word and Dragon
 * dictation: "light bends new paragraph it also slows down" is two paragraphs. "next line" counts
 * only at the end ("the next line of the poem" stays words). Null when there is no break.
 */
function inlineBreaks(raw: string, ctx: Ctx): Action | null {
  const parts = raw.split(/\s*\b(new paragraph|new line|next line\s*$)\b\s*/i);
  if (parts.length < 3) return null;
  const actions: Action[] = [];
  for (let k = 0; k < parts.length; k++) {
    const piece = parts[k].trim();
    if (!piece) continue;
    if (k % 2 === 1) {
      const id = /paragraph/i.test(piece) ? 'new_paragraph' : 'new_line';
      actions.push({ type: 'command', id, explanation: explain(piece, id === 'new_paragraph' ? 'new paragraph' : 'new line') });
    } else actions.push(content(piece, ctx, piece));
  }
  if (!actions.some((a) => a.type === 'command')) return null;
  return { type: 'sequence', actions, explanation: explain(raw, 'wrote it, with the breaks where you said them') };
}

/** Drawing commands said in Hindi or Marathi arrive in Devanagari: read them back as the English grammar. */
const drawingWords = (text: string) => (hasIndic(text) ? indicDiagram(text) : text);

// In maths mode, a line that starts like an instruction ("go to the first equation", "make x
// square into x cube") is a command Bolpen does not know, not working: it is not written.
const MATHS_INSTRUCTION = /^(?:go to|goto|go back|edit|change|replace|select|move|delete|remove|erase|correct|make\b.*\b(?:into|in to|in|as|to)\b)\s/;
export const MATHS_INSTRUCTION_HINT = 'nothing written: that sounds like an instruction. Say "replace 5x with 6x", "delete last term", "scratch that" or "next step". To write these words, start with "literally".';

function content(textIn: string, ctx: Ctx, heard: string, literal = false): Action {
  if (ctx.mode === 'maths') {
    if (!literal && MATHS_INSTRUCTION.test(commandKey(textIn) + ' ')) return { type: 'ignored', reason: 'maths-instruction', explanation: explain(heard, MATHS_INSTRUCTION_HINT) };
    // Hindi and Marathi maths arrives in Devanagari: read it back as the English maths words.
    if (!literal && hasIndic(textIn)) {
      const m = indicMaths(textIn, ctx.alternatives);
      const said = { type: 'content_math' as const, words: m.words, heard: textIn };
      return m.xOrOne ? { ...said, xOrOne: m.xOrOne, explanation: explain(heard, 'added to the equation. x or one?') } : { ...said, explanation: explain(heard, 'added to the equation') };
    }
    return { type: 'content_math', words: textIn, explanation: explain(heard, 'added to the equation') };
  }
  if (ctx.mode === 'diagram') {
    const r = parseDiagramCommand(drawingWords(textIn));
    if (r.ok) return { type: 'diagram', op: r.op, explanation: explain(heard, r.explanation) };
    return { type: 'ignored', reason: 'diagram-parse', explanation: explain(heard, r.hint) };
  }
  return { type: 'content_text', text: textIn, explanation: explain(heard, 'written') };
}
