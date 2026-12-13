import { describe, expect, it } from 'vitest';
import { interpret } from '../web/src/interpreter/index';

// "next line" said in Hindi with the English word ("अगला line") starts a line, as all-Hindi does.
const run = (t: string) => interpret(t, { mode: 'text', lang: 'hi', paused: false, awaiting: null as any, spelling: false }) as any;
const ids = (a: any): string[] => (a.type === 'sequence' ? a.actions : [a]).map((x: any) => (x.type === 'command' ? x.id : x.type));

describe('mixed Hindi and English line breaks', () => {
  it('breaks the line', () => {
    expect(ids(run('क्या इस सवाल का जवाब आपको पता है। अगला line'))).toEqual(['content_text', 'new_line']);
    expect(ids(run('agla line'))).toContain('new_line');
    expect(ids(run('नया para पौधे भोजन बनाते हैं'))).toEqual(['new_paragraph', 'content_text']);
  });
});
