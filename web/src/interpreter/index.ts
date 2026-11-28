import { BLOCKED_MESSAGE, isCheatRequest } from './cheat';
import { explain, matchCommand } from './commands';
import { parseDiagramCommand } from './diagram/parser';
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
    return content(rest, ctx, raw);
  }

  if (ctx.spelling && !ctx.paused && !ctx.awaiting) {
    const cmd = matchCommand(raw, ctx);
    if (cmd && cmd.type === 'command' && ['end_spell', 'undo', 'pause', 'help'].includes(cmd.id)) return cmd;
    const letters = lettersFromSpeech(raw);
    return { type: 'spell_letters', letters, explanation: explain(raw, `letters "${letters.toUpperCase()}"`) };
  }

  // Exact commands, then the cheating detector, then fuzzy commands, so that
  // "write the answer" can never be fuzzily read as "read the answer".
  const exact = matchCommand(raw, ctx, { fuzzy: false });
  if (exact) return exact;

  if (isCheatRequest(raw)) {
    const message = ctx.lang === 'hi' ? BLOCKED_MESSAGE.hi : BLOCKED_MESSAGE.en;
    return { type: 'blocked', message, explanation: explain(raw, `blocked. ${BLOCKED_MESSAGE.en}`) };
  }

  const fuzzy = matchCommand(raw, ctx);
  if (fuzzy) return fuzzy;

  return content(raw, ctx, raw);
}

function content(textIn: string, ctx: Ctx, heard: string): Action {
  if (ctx.mode === 'maths') return { type: 'content_math', words: textIn, explanation: explain(heard, 'added to the equation') };
  if (ctx.mode === 'diagram') {
    const r = parseDiagramCommand(textIn);
    if (r.ok) return { type: 'diagram', op: r.op, explanation: explain(heard, r.explanation) };
    return { type: 'ignored', reason: 'diagram-parse', explanation: explain(heard, r.hint) };
  }
  return { type: 'content_text', text: textIn, explanation: explain(heard, 'written') };
}
