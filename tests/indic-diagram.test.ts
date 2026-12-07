import { describe, expect, it } from 'vitest';
import { emptyScene } from '../shared/scene';
import { interpret } from '../web/src/interpreter';
import { indicDiagram } from '../web/src/interpreter/diagram/indic';
import { parseDiagramCommand } from '../web/src/interpreter/diagram/parser';
import { applyOp, toFlowArrow } from '../web/src/interpreter/diagram/scene-ops';
import type { Ctx } from '../web/src/interpreter/types';

// Drawing commands said in Hindi and Marathi: the place word after its noun, the verb last, and
// grid letters and digits in Devanagari. Each must give exactly what the English command gives.

const op = (t: string) => {
  const r = parseDiagramCommand(t);
  if (!r.ok) throw new Error(`no parse: ${t}: ${r.hint}`);
  return r.op;
};

describe('diagrams in Hindi and Marathi', () => {
  const CASES: [string, string][] = [
    // points, lines, circles
    ['बिंदु A C3 पर', 'point A at C3'],
    ['बिंदू A C3 वर', 'point A at C3'],
    ['बिंदु ए सी 3 पर', 'point A at C3'],
    ['बिंदु पी सी तीन पर', 'point P at C3'],
    ['C3 पर बिंदु A बनाओ', 'point A at C3'],
    ['बिंदु B जे १० पर', 'point B at J10'],
    ['रेखा A से B तक', 'line from A to B'],
    ['रेषा A पासून B पर्यंत', 'line from A to B'],
    ['रेखा ए से बी तक खींचो', 'line from A to B'],
    ['A से B तक रेखा खींचो', 'line from A to B'],
    ['रेखा AB', 'line AB'],
    ['तीर A से B तक', 'arrow from A to B'],
    ['वृत्त केंद्र E5 त्रिज्या 3', 'circle centre E5 radius 3'],
    ['वर्तुळ केंद्र E5 त्रिज्या 3', 'circle centre E5 radius 3'],
    ['वृत्त केंद्र ई 5 त्रिज्या तीन', 'circle centre E5 radius 3'],
    ['वृत्त केंद्र ओ त्रिज्या 3', 'circle centre O radius 3'],
    ['ग्रिड 15 बाय 15', 'grid 15 by 15'],
    // English words as Chrome writes them in Devanagari
    ['पॉइंट ए एट सी 3', 'point A at C3'],
    ['लाइन फ्रॉम ए टू बी', 'line from A to B'],
    // circuits
    ['सेल C7 पर', 'cell at C7'],
    ['सेल C7 वर', 'cell at C7'],
    ['C7 पर सेल लगाओ', 'cell at C7'],
    ['बैटरी बी 5 पर', 'battery at B5'],
    ['रेज़िस्टर सेल के दाईं ओर', 'resistor to the right of the cell'],
    ['रेजिस्टर सेल के दाएं', 'resistor to the right of the cell'],
    ['रेझिस्टर सेलच्या उजवीकडे', 'resistor to the right of the cell'],
    ['प्रतिरोध सेल के दाईं ओर', 'resistor to the right of the cell'],
    ['बल्ब रेज़िस्टर के दाईं ओर', 'bulb to the right of the resistor'],
    ['एमीटर रेज़िस्टर के नीचे', 'ammeter below the resistor'],
    ['अमीटर रेझिस्टरच्या खाली', 'ammeter below the resistor'],
    ['स्विच सेल के ऊपर', 'switch above the cell'],
    ['स्विच सेलच्या वर', 'switch above the cell'],
    ['कुंजी सेल के बाईं ओर', 'key to the left of the cell'],
    ['बल्ब रेज़िस्टर से 2 खाने नीचे', 'bulb 2 squares below the resistor'],
    ['एमीटर इसके बाईं ओर', 'ammeter to the left of it'],
    ['सबको सीरीज़ में जोड़ो', 'connect them in series'],
    ['सर्व सिरीजमध्ये जोडा', 'connect all in series'],
    ['वोल्टमीटर रेज़िस्टर के पार', 'voltmeter across the resistor'],
    ['वोल्टमीटर को रेज़िस्टर के पार जोड़ो', 'voltmeter across the resistor'],
    ['व्होल्टमीटर रेझिस्टरला समांतर', 'voltmeter across the resistor'],
    ['सभी भागों को लेबल करो', 'label all parts'],
    ['सर्व भागांना लेबल करा', 'label all parts'],
    // moving and changing what is drawn
    ['इसे 2 खाने दाएं ले जाओ', 'move it 2 squares right'],
    ['याला 2 घरे उजवीकडे हलवा', 'move it 2 squares right'],
    ['इसे 3 खाने ऊपर ले जाओ', 'move it 3 squares up'],
    ['बल्ब को सेल के नीचे ले जाओ', 'move the bulb below the cell'],
    ['इसे घुमाओ', 'turn it'],
    ['बल्ब को घुमाओ', 'turn the bulb'],
    ['इसे बड़ा करो', 'make it bigger'],
    ['बल्ब को हटाओ', 'delete the bulb'],
    ['बिंदु Q P से 2 खाने ऊपर', 'point Q 2 squares above P'],
    ['सेल, रेज़िस्टर और बल्ब को सीरीज़ में जोड़ो', 'connect the cell the resistor and the bulb in series'],
    ['त्रिभुज ABC', 'triangle ABC'],
    ['कोण ABC 60 डिग्री', 'angle ABC 60 degrees'],
  ];

  it.each(CASES)('%s → %s', (said, english) => {
    expect(op(indicDiagram(said))).toEqual(op(english));
  });

  it('every one of them draws in diagram mode, never taken for another command', () => {
    const ctx = { mode: 'diagram', lang: 'hi', paused: false, awaiting: null, spelling: false } as Ctx;
    for (const [said, english] of CASES) {
      const a = interpret(said, ctx);
      expect(a.type === 'diagram' && a.op, said).toEqual(op(english));
    }
  });

  it('a label keeps its own words, even ones Bolpen knows', () => {
    expect(op(indicDiagram('A को नाभिक लेबल करो'))).toEqual({ op: 'label', target: { point: 'A' }, text: 'नाभिक' });
    expect(op(indicDiagram('A नाभिक लेबल करो'))).toEqual({ op: 'label', target: { point: 'A' }, text: 'नाभिक' });
    expect(op(indicDiagram('रेखा 1 को दर्पण लेबल करो'))).toEqual({ op: 'label', target: { shape: 'line', n: 1 }, text: 'दर्पण' });
    expect(op(indicDiagram('इसे दर्पण लेबल करो'))).toEqual({ op: 'label', target: { last: true }, text: 'दर्पण' });
    expect(op(indicDiagram('डी 4 पर महाधमनी लिखो'))).toEqual(op('write महाधमनी at D4'));
  });

  it('draws the demo circuit said in Hindi, wires and all', () => {
    let s = emptyScene();
    for (const said of ['सेल C7 पर', 'रेज़िस्टर सेल के दाईं ओर', 'बल्ब रेज़िस्टर के दाईं ओर', 'एमीटर रेज़िस्टर के नीचे', 'सबको सीरीज़ में जोड़ो', 'वोल्टमीटर रेज़िस्टर के पार', 'सभी भागों को लेबल करो']) {
      const r = applyOp(s, toFlowArrow(s, op(indicDiagram(said))));
      if (!r.ok) throw new Error(`${said}: ${r.error}`);
      s = r.scene;
    }
    expect(s.links!.map((l) => l.kind)).toEqual(['series', 'across']);
  });
});

describe('diagram mode routing', () => {
  const ctx = (lang: 'hi' | 'mr' | 'en') => ({ mode: 'diagram', lang, paused: false, awaiting: null, spelling: false }) as Ctx;

  it('a Hindi or Marathi drawing command draws, and the explanation shows what was said', () => {
    const a = interpret('रेज़िस्टर सेल के दाईं ओर', ctx('hi'));
    expect(a.type === 'diagram' && a.op).toEqual(op('resistor to the right of the cell'));
    expect(a.explanation).toContain('रेज़िस्टर सेल के दाईं ओर');
    const m = interpret('रेषा A पासून B पर्यंत', ctx('mr'));
    expect(m.type === 'diagram' && m.op).toEqual(op('line from A to B'));
  });

  it('English drawing is unchanged, and Hindi commands still work', () => {
    expect(interpret('point A at C3', ctx('en'))).toEqual({ type: 'diagram', op: op('point A at C3'), explanation: 'Heard "point A at C3" → placed point A at C3' });
    const u = interpret('अनडू', ctx('hi'));
    expect(u.type === 'command' && u.id).toBe('undo');
  });

  it('something that is not a drawing gets the usual hint', () => {
    const a = interpret('यह एक सुंदर दिन है', ctx('hi'));
    expect(a.type).toBe('ignored');
  });
});
