import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter';
import type { Ctx } from '../web/src/interpreter/types';

const ctx = { mode: 'text', lang: 'hi' } as unknown as Ctx;
const run = (said: string) => interpret(said, ctx);

describe('English commands on a Hindi question, and Hindi ordinals', () => {
  it.each([
    ['नेक्स्ट क्वेश्चन', 'next'],
    ['गो टू नेक्स्ट क्वेश्चन', 'next'],
    ['प्रीवियस क्वेश्चन', 'prev'],
    ['अनडू', 'undo'],
    ['सबमिट एग्जाम', 'submit'],
  ])('%s → %s', (said, id) => {
    const a = run(said);
    expect(a.type).toBe('command');
    expect(a.type === 'command' && a.id).toBe(id);
  });

  it.each([
    ['पहला प्रश्न', 1],
    ['pehla prashn', 1],
    ['phala prasun', 1],
    ['go to the first question', 1],
    ['दूसरा प्रश्न', 2],
    ['तीसरे प्रश्न पर जाओ', 3],
    ['क्वेश्चन 3', 3],
    ['क्वेश्चन नंबर ५', 5],
    ['प्रश्न तीन', 3],
  ])('%s → question %i', (said, n) => {
    const a = run(said);
    expect(a.type === 'command' && a.id).toBe('goto');
    expect(a.type === 'command' && a.args).toEqual({ n });
  });

  it('Hindi dictation is still written down', () => {
    expect(run('यह क्रिया क्लोरोफिल की मदद से होती है').type).not.toBe('command');
    expect(run('पौधे सूर्य के प्रकाश में भोजन बनाते हैं').type).not.toBe('command');
  });
});
