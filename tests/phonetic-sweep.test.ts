import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import type { Action, Ctx } from '../web/src/interpreter/types';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';

// The false-positive sweep: commands are matched by sound in an Indian script, so a student
// reading the question aloud or dictating its words must never trigger one. Every run of 2 to 4
// words of the Hindi, Marathi, Telugu and Gujarati sample papers goes through interpret(), as a
// written answer and as maths working, and none may become a command or a break.

/** The words of a paper as a student would say them: no "Q1 [2 marks]" markup, no punctuation. */
function paperWords(text: string): string[][] {
  return text.split('\n').map((line) =>
    line
      .replace(/^(?:title|vocab|options):/, '')
      .replace(/^Q\d+(?:\s*\[[^\]]*\])*:/, '')
      .replace(/\b[A-D]\)/g, ' ')
      .split(/\s+/)
      .map((w) => w.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, ''))
      .filter(Boolean),
  );
}

/** The commands in an action, as their ids. */
function commandsIn(a: Action): string[] {
  if (a.type === 'command') return [a.id];
  if (a.type === 'sequence') return a.actions.flatMap(commandsIn);
  return [];
}

const ctx = (lang: string, mode: Ctx['mode']): Ctx => ({ mode, lang, paused: false, awaiting: null, spelling: false }) as Ctx;

describe('no window of the Indian-language sample papers is a command', () => {
  it('the sweep would see a command or a break', () => {
    expect(commandsIn(interpret('स्क्रॉल डाउन', ctx('hi', 'text')))).toEqual(['scroll_down']);
    expect(commandsIn(interpret('पानी चाहिए न्यू लाइन हवा भी', ctx('hi', 'text')))).toEqual(['new_line']);
  });

  for (const id of ['hi', 'mr', 'te', 'gu']) {
    const paper = SAMPLE_PAPERS.find((p) => p.id === id);
    it(`${id}: every 2–4 word window stays words`, () => {
      expect(paper).toBeDefined();
      const hits: string[] = [];
      let tried = 0;
      for (const words of paperWords(paper!.text)) {
        for (let n = 2; n <= 4; n++) {
          for (let i = 0; i + n <= words.length; i++) {
            const text = words.slice(i, i + n).join(' ');
            for (const mode of ['text', 'maths'] as const) {
              tried++;
              const found = commandsIn(interpret(text, ctx(id, mode)));
              if (found.length) hits.push(`${mode}: "${text}" → ${found.join(', ')}`);
            }
          }
        }
      }
      expect(tried).toBeGreaterThan(100);
      expect(hits).toEqual([]);
      // About half a second alone, but several times that while other work shares the computer.
    }, 30_000);
  }
});
