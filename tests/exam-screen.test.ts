import { describe, expect, it, vi } from 'vitest';

// The exam screen's fixed parts: the buttons under the answer, in the NTA's order, and what each
// one does when tapped.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/exam', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.scrollTo ??= () => {};
  g.cancelAnimationFrame ??= () => {};
  g.document ??= { documentElement: { dataset: {}, style: { setProperty() {} } } };
  g.window ??= g;
});

import { interpret } from '../web/src/interpreter';
import { BUTTONS } from '../web/src/ui/exam/QuestionPalette';
import { stringsFor } from '../web/src/ui/i18n';

const LANGS = ['en', 'hi', 'mr', 'te', 'gu', 'kn'] as const;

describe("the question's line", () => {
  it('starts with "Q1" in English, and with the word for question in the other languages', () => {
    expect(stringsFor('en').questionShort(1)).toBe('Q1');
    for (const lang of LANGS.slice(1)) expect(stringsFor(lang).questionShort(1), lang).toBe(stringsFor(lang).question(1));
  });
});

describe('the buttons under the answer', () => {
  it('are Back, Clear response, Mark for review and next, Save and next, with only the last one filled in', () => {
    expect(BUTTONS.map((b) => stringsFor('en')[b.label])).toEqual(['Back', 'Clear response', 'Mark for review and next', 'Save and next']);
    expect(BUTTONS.filter((b) => b.primary).map((b) => b.testid)).toEqual(['gate-save-next']);
  });

  it('each tap is the command it names, whatever language the exam is in', () => {
    const read = (say: string, lang: (typeof LANGS)[number]) => interpret(say, { mode: 'text', lang, paused: false, awaiting: null, spelling: false });
    for (const lang of LANGS) {
      const ids = BUTTONS.map((b) => {
        const a = read(b.say, lang);
        return a.type === 'command' ? a.id : a.type;
      });
      expect(ids, lang).toEqual(['prev', 'clear_response', 'mark_next', 'save_next']);
      for (const b of BUTTONS) expect(stringsFor(lang)[b.label], `${lang} ${b.label}`).toBeTruthy();
    }
  });
});
