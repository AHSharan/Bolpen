import { OPTION_LETTERS } from '@shared/paper';
import { explain } from './commands';
import type { Action, Ctx } from './types';

// Multiple choice: "option B", "the answer is C", "tick A", "B", "option 2", "vikalp B".
// Speech engines write a spoken letter in many ways ("bee", "see", "sea"), so those are mapped.

const SOUNDS: Record<string, string> = {
  a: 'A', ay: 'A', eh: 'A', hey: 'A',
  b: 'B', be: 'B', bee: 'B', bi: 'B',
  c: 'C', see: 'C', sea: 'C', si: 'C', she: 'C',
  d: 'D', dee: 'D', de: 'D', di: 'D',
  e: 'E', ee: 'E',
  f: 'F', ef: 'F', eff: 'F',
  g: 'G', gee: 'G', ji: 'G',
  h: 'H', aitch: 'H', edge: 'H',
  '1': 'A', one: 'A', first: 'A',
  '2': 'B', two: 'B', second: 'B',
  '3': 'C', three: 'C', third: 'C',
  '4': 'D', four: 'D', fourth: 'D',
};

// વિકલ્પ is "option" in Gujarati; "વિકલ્પ બી છે" ends with છે ("is").
const LEAD = '(?:(?:my |the )?(?:answer|correct answer|right answer|option|choice|vikalp|विकल्प|पर्याय|ఎంపిక|વિકલ્પ)(?: is| will be| hai| है| आहे)?|tick|mark|choose|pick|i choose|i pick|i think|i think it is|it is|its)';
const PICK = new RegExp(`^(?:${LEAD} )+(?:option |choice |letter )?([^ ]+)(?: hai| है| છે)?$`);
const NUMBERED = /^(?:[1-8]|one|two|three|four|first|second|third|fourth)$/;
const ALONE = /^([a-h])$/;
const CLEAR = /^(?:clear|remove|undo|untick|cancel)(?: (?:my|the))? (?:choice|answer choice|tick|option)$|^untick$|^no option$/;

/** A choice for a multiple-choice question, or null if this is not one. */
export function matchChoice(key: string, heard: string, ctx: Ctx): Action | null {
  const n = ctx.options ?? 0;
  if (!n) return null;
  if (CLEAR.test(key)) return { type: 'command', id: 'clear_choice', explanation: explain(heard, 'cleared the ticked option') };
  const m = PICK.exec(key) ?? ALONE.exec(key);
  if (!m) return null;
  // "the answer is 4" is working ("2 + 2 is 4"), not option D: numbers count only after "option".
  if (NUMBERED.test(m[1]) && !/(?:^|\s)(?:option|choice|vikalp|विकल्प|पर्याय|ఎంపిక|વિકલ્પ)(?:\s|$)/.test(key)) return null;
  const letter = SOUNDS[m[1]] ?? (/^[a-h]$/.test(m[1]) ? m[1].toUpperCase() : null);
  if (!letter) return null;
  const last = OPTION_LETTERS[n - 1];
  if (OPTION_LETTERS.indexOf(letter) >= n) return { type: 'ignored', reason: 'no-such-option', explanation: explain(heard, `there are only options A to ${last}. Nothing was ticked.`) };
  return { type: 'command', id: 'choose', args: { option: letter }, explanation: explain(heard, `ticked option ${letter}`) };
}
