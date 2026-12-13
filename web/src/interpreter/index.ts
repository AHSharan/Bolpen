import { BLOCKED_MESSAGE, isCheatRequest } from './cheat';
import { matchChoice, matchMulti } from './choice';
import { matchNumber } from './nat';
import { hasIndic, romanCommandKey } from './hinglish';
import { splitBreaks, startsWithPoint } from './breaks';
import { explain, matchCommand } from './commands';
import { indicDiagram } from './diagram/indic';
import { parseDiagramCommand } from './diagram/parser';
import { indicMaths } from './math/indic';
import { editAttempt } from './edit-commands';
import { commandKey, normaliseContent, removeFillers } from './normalise';
import { lettersFromSpeech } from './text';
import { partCommand } from './parts';
import type { Action, Ctx } from './types';

export type { Action, Ctx } from './types';

/** "option B", "tick A", "the answer is 15", and the same words in the other languages. */
const NAMES_THE_ANSWER =
  /(?:^|\s)(?:options?|choices?|answers?|tick|untick|selection|vikalp|विकल्प|पर्याय|उत्तर|जवाब|ఎంపికలు?|ఎంపిక|సమాధానం|జవాబు|વિકલ્પો?|જવાબ|ઉત્તર|ಆಯ್ಕೆ(?:ಗಳು)?|ಉತ್ತರ(?:ವು)?)(?=\s|$)/;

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

  // A paper in parts: "go to part B", "chemistry", "next section", "भाग ब".
  const part = ctx.parts && !ctx.paused && !ctx.awaiting ? partCommand(raw, ctx.parts, ctx.lang) : null;
  if (part) return part;

  // A multiple-choice or multiple-select question: "option B" ticks B before anything else can read it.
  if (!ctx.paused && !ctx.awaiting) {
    // In Hindi, Marathi, Telugu or Gujarati, "option B" arrives in that script ("ఆప్షన్ బీ", "ઓપ્શન બી"): read it back as English too.
    // Working in maths or on a diagram, only words that name the option or the answer are one:
    // "plus b" goes on with the line, "15" is a step, "remove A" is about the drawing.
    const working = ctx.mode !== 'text';
    const names = (k: string) => !working || NAMES_THE_ANSWER.test(k);
    const match = (k: string) => (names(k) ? (ctx.multi ? matchMulti : matchChoice)(k, raw, ctx) : null);
    const pick = match(key) ?? (hasIndic(raw) ? match(romanCommandKey(key)) : null);
    if (pick) return pick;
    // A numerical-answer question: a number said on its own is the answer.
    const n = ctx.numeric && names(key) ? matchNumber(key, raw) : null;
    if (n) return n;
    // On a question answered by a tick or a number, a lone "next" or "previous" moves, as the
    // test centre's Next and Back buttons do (on a written answer one word is never a command).
    if ((ctx.options || ctx.numeric) && /^(?:next|previous|back)$/.test(key)) {
      const next = key === 'next';
      return { type: 'command', id: next ? 'next' : 'prev', explanation: explain(raw, next ? 'moved to the next question' : 'moved to the previous question') };
    }
  }

  // "second point plants need water": a numbered point said first is never a near-miss command
  // ("next point" is not "next page").
  if (ctx.mode === 'text' && !ctx.paused && !ctx.awaiting && startsWithPoint(raw)) return inlineBreaks(raw, ctx)!;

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
 * Breaks and numbered points said inside dictation ("light bends new para it also slows down",
 * "second point they need water") take effect there, as in Word and Dragon. Null when there are none.
 */
function inlineBreaks(raw: string, ctx: Ctx): Action | null {
  const pieces = splitBreaks(raw);
  if (!pieces) return null;
  const actions: Action[] = pieces.map((p) =>
    p.t === 'text'
      ? content(p.text, ctx, p.text)
      : p.t === 'point'
        ? { type: 'command', id: 'new_point', args: p.n ? { n: p.n } : {}, explanation: explain(raw, p.n ? `started point ${p.n}` : 'started the next point') }
        : { type: 'command', id: p.line ? 'new_line' : 'new_paragraph', explanation: explain(raw, p.line ? 'new line' : 'new paragraph') },
  );
  if (actions.length === 1) return actions[0];
  return { type: 'sequence', actions, explanation: explain(raw, 'wrote it, with the breaks and points where you said them') };
}

/** Drawing commands said in Hindi or Marathi arrive in Devanagari: read them back as the English grammar. */
const drawingWords = (text: string) => (hasIndic(text) ? indicDiagram(text) : text);

// In maths mode, a line that starts like an instruction ("go to the first equation", "make x
// square into x cube") is a command Bolpen does not know, not working: it is not written.
const MATHS_INSTRUCTION = /^(?:go to|goto|go back|edit|change|replace|select|move|delete|remove|erase|correct|make\b.*\b(?:into|in to|in|as|to)\b)\s/;
export const MATHS_INSTRUCTION_HINT = 'nothing written: that sounds like an instruction. Say "replace 5x with 6x", "delete last term", "scratch that" or "next step". To write these words, start with "literally".';

// In a written answer, an editing command Bolpen did not understand ("change sentence 2") is not written.
export const EDIT_INSTRUCTION_HINT = 'nothing written: that sounds like an editing command. Say "replace X with Y" or "delete sentence 2". To write these words, start with "literally".';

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
  if (!literal && editAttempt(textIn)) return { type: 'ignored', reason: 'edit-instruction', explanation: explain(heard, EDIT_INSTRUCTION_HINT) };
  return { type: 'content_text', text: textIn, explanation: explain(heard, 'written') };
}
