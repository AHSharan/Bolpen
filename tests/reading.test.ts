import { describe, expect, it } from 'vitest';
import type { Lang } from '@shared/langs';
import { parsePaper } from '../web/src/paper/parse';
import { pictureToSpeech, questionToSpeech } from '../web/src/paper/speech';
import { sayable } from '../web/src/speech/reading';
import { COMPARE_SENTENCES } from '../web/src/speech/compare-sentences';
import { FIXES } from '../web/src/speech/reading-fixes';
import { forgetMisread, misreadReport, misreads, noteMisread } from '../web/src/state/misread';
import { QUESTION_WORDS, UNIT_ATOMS, WORDS } from '../web/src/speech/reading-words';

// The reading layer: what a voice says for exam text, before any voice reads it. Each case is
// the text as written and the words the voice is given.

const cases = (lang: Lang, list: [string, string][]) => it.each(list)(`${lang}: %s`, (written, said) => expect(sayable(written, lang)).toBe(said));

describe('chemical formulas, letter by letter', () => {
  cases('en', [
    ['H2O', 'H 2 O'],
    ['CO2', 'C O 2'],
    ['H₂O', 'H 2 O'],
    ['CO₂ and O₂', 'C O 2 and O 2'],
    ['C6H12O6', 'C 6 H 12 O 6'],
    ['H₂SO₄', 'H 2 S O 4'],
    ['NaCl', 'N A C L'],
    ['HCl', 'H C L'],
    ['CaCO₃', 'C A C O 3'],
    ['Ca(OH)₂', 'C A (O H) 2'],
    ['2H₂O', '2 H 2 O'],
    ['SO₄²⁻', 'S O 4 2 minus'],
    ['Na⁺ and Cl⁻', 'N A plus and C L minus'],
    ['Fe³⁺', 'F E 3 plus'],
    ['NH4+ ions', 'N H 4 plus ions'],
    ['H1N1', 'H 1 N 1'],
    // Not formulas: words, acronyms, codes.
    ['COVID-19', 'COVID-19'],
    ['In 2019', 'In 2019'],
    ['Q1 and A4 paper', 'Q1 and A4 paper'],
    ['Option C: NaCl.', 'Option C: N A C L.'],
  ]);
});

describe('powers, indices and scientific notation', () => {
  cases('en', [
    ['x²', 'x squared'],
    ['y³', 'y cubed'],
    ['x⁴', 'x to the power 4'],
    ['10⁸', '10 to the power 8'],
    ['10⁻³', '10 to the power minus 3'],
    ['x^2', 'x squared'],
    ['10^8', '10 to the power 8'],
    ['10^-3', '10 to the power minus 3'],
    ['xⁿ', 'x to the power n'],
    ['x^(n+1)', 'x to the power n plus 1'],
    ['(a + b)²', 'A plus b, whole squared'],
    ['(x − 1)³', 'x minus 1, whole cubed'],
    ['a² + 2ab + b²', 'A squared plus 2 A b plus b squared'],
    ['x² + 2x − 15 = 0', 'x squared plus 2 x minus 15 equals 0'],
    ['3 × 10⁸ m/s', '3 times 10 to the power 8 metres per second'],
    ['c = 3 x 10^8 m/s', 'c equals 3 times 10 to the power 8 metres per second'],
    ['6.02 × 10²³', '6.02 times 10 to the power 23'],
    ['Area = πr²', 'Area equals pi r squared'],
    ['s = ut + ½at²', 's equals u t plus 1 by 2 A t squared'],
    ['sin²θ + cos²θ = 1', 'sine squared theta plus cos squared theta equals 1'],
    ['sin θ', 'sine theta'],
  ]);
});

describe('units after a number', () => {
  cases('en', [
    ['6 cm', '6 centimetres'],
    ['1 cm', '1 centimetre'],
    ['8 mm', '8 millimetres'],
    ['5 km', '5 kilometres'],
    ['500 nm', '500 nanometres'],
    ['60 km/h', '60 kilometres per hour'],
    ['20 m/s', '20 metres per second'],
    ['9.8 m/s²', '9.8 metres per second squared'],
    ['9.8 m s⁻²', '9.8 metres per second squared'],
    ['37°C', '37 degrees Celsius'],
    ['1 °C', '1 degree Celsius'],
    ['∠ABC = 60°', 'angle A B C equals 60 degrees'],
    ['10 Ω', '10 ohms'],
    ['2 kΩ', '2 kilo ohms'],
    ['12 V', '12 volts'],
    ['2 A', '2 amperes'],
    ['5 kg', '5 kilograms'],
    ['1 g', '1 gram'],
    ['2 mol', '2 moles'],
    ['50 cm²', '50 square centimetres'],
    ['2 m³', '2 cubic metres'],
    ['1000 kg/m³', '1000 kilograms per cubic metre'],
    ['5m', '5 metres'],
    ['100 W', '100 watts'],
    ['50 Hz', '50 hertz'],
    ['10 N', '10 newtons'],
    ['3 kWh', '3 kilowatt hours'],
    ['20%', '20 percent'],
    // Units on their own.
    ['speed in km/h', 'speed in kilometres per hour'],
    ['area in cm²', 'area in square centimetres'],
    ['The SI unit of resistance is Ω', 'The S I unit of resistance is ohm'],
    // Not units: decades and ordinals.
    ['the 1990s', 'the 1990s'],
    ['the 2nd law', 'the 2nd law'],
  ]);
});

describe('Greek letters, symbols, fractions and ratios', () => {
  cases('en', [
    ['λ = 500 nm', 'lambda equals 500 nanometres'],
    ['θ = 30°', 'theta equals 30 degrees'],
    ['Δx', 'delta x'],
    ['ΔABC', 'triangle A B C'],
    ['In △ABC, AB = 6 cm', 'In triangle A B C, A B equals 6 centimetres'],
    ['I ∝ 1/λ⁴', 'I is proportional to 1 by lambda to the power 4'],
    ['x ≈ 3.14', 'x is approximately 3.14'],
    ['x ≤ 5', 'x is less than or equal to 5'],
    ['y ≥ 2', 'y is greater than or equal to 2'],
    ['a ≠ b', 'A is not equal to b'],
    ['x < 3 and x > 1', 'x is less than 3 and x is greater than 1'],
    ['√2', 'square root of 2'],
    ['√(x + 1)', 'square root of x plus 1'],
    ['x = −b ± √(b² − 4ac)', 'x equals minus b plus or minus square root of b squared minus 4 A c'],
    ['1/2', '1 by 2'],
    ['½ and ¾', '1 by 2 and 3 by 4'],
    ['(x + 1)/2', 'x plus 1, all by 2'],
    ['12/05/2024', '12/05/2024'],
    ['in the ratio 2:3', 'in the ratio 2 is to 3'],
    ['1 : 2 : 3', '1 is to 2 is to 3'],
    ['at 10:30', 'at 10:30'],
    ['∴ x = 2', 'therefore x equals 2'],
    ['AB ⊥ CD', 'A B is perpendicular to C D'],
    ['pages 5–10', 'pages 5 to 10'],
    ['F = ma', 'F equals m A'],
    ['v = u + at', 'v equals u plus A t'],
  ]);
});

describe('LaTeX, lists, money, numbers and pronunciation fixes', () => {
  cases('en', [
    [String.raw`$\frac{1}{2}mv^2$`, '1 by 2 m v squared'],
    [String.raw`$E = mc^{2}$`, 'E equals m c squared'],
    [String.raw`$\frac{x+1}{2}$`, 'x plus 1, all by 2'],
    [String.raw`$\sqrt{2}$`, 'square root of 2'],
    [String.raw`$\lambda = 500\,\mathrm{nm}$`, 'lambda equals 500 nanometres'],
    [String.raw`$\theta = 30^{\circ}$`, 'theta equals 30 degrees'],
    [String.raw`$a \times b$`, 'A times b'],
    ['(a) State the law. (b) Explain it.', 'part A, State the law. part B, Explain it.'],
    ['(i) Name it. (ii) Draw it.', 'part 1, Name it. part 2, Draw it.'],
    ['₹1,50,000', '1 lakh 50 thousand rupees'],
    ['2,00,00,000 people', '2 crore people'],
    ['Rs. 500', '500 rupees'],
    ["State Rayleigh's law.", "State Ray lee's law."],
    ['Use e.g. a prism.', 'Use for example a prism.'],
    ['DNA and the SI unit', 'D N A and the S I unit'],
    ['Do NOT write in Class XII', 'Do NOT write in Class XII'],
    ['Option A: volt.', 'Option A: volt.'],
  ]);
});

describe('Hindi', () => {
  cases('hi', [
    ['पानी का सूत्र H₂O है।', 'पानी का सूत्र एच 2 ओ है।'],
    ['CO₂', 'सी ओ 2'],
    ['x² + 2x = 0', 'एक्स का वर्ग प्लस 2 एक्स बराबर 0'],
    ['AB = 6 cm', 'ए बी बराबर 6 सेंटीमीटर'],
    ['3 × 10⁸ m/s', '3 गुणा 10 की घात 8 मीटर प्रति सेकंड'],
    ['10⁻³', '10 की घात माइनस 3'],
    ['37°C', '37 डिग्री सेल्सियस'],
    ['3.14', '3 दशमलव 1 4'],
    ['1/2', '1 बटा 2'],
    ['λ = 500 nm', 'लैम्ब्डा बराबर 500 नैनोमीटर'],
    ['₹1,50,000', '1 लाख 50 हज़ार रुपये'],
    ['√2', '2 का वर्गमूल'],
    ['2:3', '2 अनुपात 3'],
    ['(a + b)²', 'ए प्लस बी, पूरे का वर्ग'],
    ['5 घंटे में 60 km/h', '5 घंटे में 60 किलोमीटर प्रति घंटा'],
    ['उदा. पानी', 'उदाहरण पानी'],
    ['(क) नियम लिखिए।', 'भाग क, नियम लिखिए।'],
  ]);
});

describe('Marathi', () => {
  cases('mr', [
    ['CO₂', 'सी ओ 2'],
    ['5 km/h', '5 किलोमीटर प्रति तास'],
    ['x² = 4', 'एक्स चा वर्ग बरोबर 4'],
    ['√2', '2 चे वर्गमूळ'],
    ['2.5 kg', '2 पूर्णांक 5 किलोग्रॅम'],
    ['20%', '20 टक्के'],
    ['x − 3', 'एक्स वजा 3'],
    ['60°', '60 अंश'],
  ]);
});

describe('Telugu', () => {
  cases('te', [
    ['H₂O', 'హెచ్ 2 ఓ'],
    ['9.8 m/s²', '9 పాయింట్ 8 మీటర్లు ప్రతి సెకను వర్గం'],
    ['x² + 1', 'ఎక్స్ వర్గం ప్లస్ 1'],
    ['1 kg', '1 కిలోగ్రాము'],
    ['5 kg', '5 కిలోగ్రాములు'],
    ['3 × 10⁸', '3 ఇంటు 10 ఘాతం 8'],
    ['1/2', '1 బై 2'],
    ['θ = 30°', 'థీటా సమానం 30 డిగ్రీలు'],
  ]);
});

describe('Gujarati', () => {
  cases('gu', [
    ['CO₂', 'સી ઓ 2'],
    ['6 cm', '6 સેન્ટીમીટર'],
    ['x³', 'એક્સ નો ઘન'],
    ['60°', '60 ડિગ્રી'],
    ['10⁸', '10 ની ઘાત 8'],
    ['1/2', '1 ભાગ્યા 2'],
    ['37°C', '37 ડિગ્રી સેલ્સિયસ'],
    ['દા.ત. પાણી', 'દાખલા તરીકે પાણી'],
  ]);
});

describe('Kannada', () => {
  cases('kn', [
    ['CO₂', 'ಸಿ ಓ 2'],
    ['6 cm', '6 ಸೆಂಟಿಮೀಟರ್'],
    ['2.5 kg', '2 ಪಾಯಿಂಟ್ 5 ಕಿಲೋಗ್ರಾಂ'],
    ['x³', 'ಎಕ್ಸ್ ಘನ'],
    ['60°', '60 ಡಿಗ್ರಿ'],
    ['10⁸', '10 ಘಾತ 8'],
    ['1/2', '1 ಬೈ 2'],
    ['37°C', '37 ಡಿಗ್ರಿ ಸೆಲ್ಸಿಯಸ್'],
    ['ಉದಾ. ನೀರು', 'ಉದಾಹರಣೆಗೆ ನೀರು'],
  ]);
});

describe('the words themselves', () => {
  it('every language has a word for every unit and every Greek letter', () => {
    for (const w of Object.values(WORDS)) {
      for (const [, base] of Object.values(UNIT_ATOMS)) expect(w.units[base]).toBeTruthy();
      expect(Object.values(w.greek).every(Boolean)).toBe(true);
      if (w.letters) expect(w.letters).toHaveLength(26);
    }
  });

  it('every language has a fix list, written as whole words', () => {
    for (const list of Object.values(FIXES)) for (const [word, say] of Object.entries(list)) expect(word.trim() && say.trim()).toBeTruthy();
  });

  it('a blank to fill in is "blank", in each language', () => {
    expect(sayable('Despite the rain, the match ________ as planned.', 'en')).toBe('Despite the rain, the match blank as planned.');
    expect(sayable('The profit is _____ percent.', 'en')).toBe('The profit is blank percent.');
    expect(sayable('पानी का सूत्र ______ है।', 'hi')).toBe('पानी का सूत्र रिक्त स्थान है।');
    expect(sayable('पाण्याचे सूत्र ______ आहे.', 'mr')).toBe('पाण्याचे सूत्र रिकामी जागा आहे.');
    expect(sayable('నీటి సూత్రం ______.', 'te')).toBe('నీటి సూత్రం ఖాళీ.');
    expect(sayable('પાણીનું સૂત્ર ______ છે.', 'gu')).toBe('પાણીનું સૂત્ર ખાલી જગ્યા છે.');
  });

  it('a matrix size is "by"; anywhere else × is "times"', () => {
    expect(sayable('A is a 3 × 3 real matrix.', 'en')).toBe('A is a 3 by 3 real matrix.');
    expect(sayable('the 2 × 2 matrix', 'en')).toBe('the 2 by 2 matrix');
    expect(sayable('3 × 10⁸ m/s', 'en')).toBe('3 times 10 to the power 8 metres per second');
  });

  it('a root over a number: √3/2 is the square root of 3, by 2', () => {
    expect(sayable('sin 60° = √3/2', 'en')).toBe('sine 60 degrees equals square root of 3 by 2');
    expect(sayable('√3/2', 'hi')).toBe('3 का वर्गमूल बटा 2');
  });

  it('plain sentences are read as they are', () => {
    expect(sayable('State the law of reflection.', 'en')).toBe('State the law of reflection.');
    expect(sayable('प्रकाश संश्लेषण क्या है? समझाइए।', 'hi')).toBe('प्रकाश संश्लेषण क्या है? समझाइए।');
    expect(sayable('కిరణజన్య సంయోగక్రియ అంటే ఏమిటి?', 'te')).toBe('కిరణజన్య సంయోగక్రియ అంటే ఏమిటి?');
  });
});

describe('a question, read aloud in its own language', () => {
  const paper = parsePaper(
    [
      'Q1 [3 marks] [lang: en]: Solve x² + 2x − 15 = 0.',
      'Q2 [1 marks] [lang: hi] [mode: mcq]: पानी का रासायनिक सूत्र क्या है?',
      'options: A) CO₂ | B) H₂O',
      'Q3 [2 marks] [lang: te]: కిరణజన్య సంయోగక్రియ అంటే ఏమిటి?',
      'describe: ఒక ఆకు బొమ్మ',
      'Q4 [2 marks] [lang: gu]: પ્રકાશસંશ્લેષણ એટલે શું?',
      'Q5 [4 marks] [lang: mr]: न्यूटनचा पहिला नियम लिहा.',
    ].join('\n'),
  ).paper.questions;

  it('a question that runs on into its options pauses before them', () => {
    const [q] = parsePaper('Q1 [mode: mcq]: The eigenvalues of the matrix are\noptions: 1 and 3 | 2 and 2').paper.questions;
    expect(questionToSpeech(q)).toBe('Question 1, 1 mark. The eigenvalues of the matrix are… Option A: 1 and 3. Option B: 2 and 2.');
    // One that ends with its own question mark is read as written.
    expect(questionToSpeech(paper[1])).toContain('क्या है? विकल्प A');
  });

  it('its number and marks come first', () => {
    expect(questionToSpeech(paper[0])).toBe('Question 1, 3 marks. Solve x² + 2x − 15 = 0.');
    expect(sayable(questionToSpeech(paper[0]), 'en')).toBe('Question 1, 3 marks. Solve x squared plus 2 x minus 15 equals 0.');
    expect(questionToSpeech(paper[4])).toBe('प्रश्न 5, 4 गुण. न्यूटनचा पहिला नियम लिहा.');
    expect(questionToSpeech(paper[3])).toBe('પ્રશ્ન 4, 2 ગુણ. પ્રકાશસંશ્લેષણ એટલે શું?');
  });

  it('a Hindi question with its options, as the Hindi voice says it', () => {
    expect(questionToSpeech(paper[1])).toBe('प्रश्न 2, 1 अंक। पानी का रासायनिक सूत्र क्या है? विकल्प A: CO₂. विकल्प B: H₂O.');
    expect(sayable(questionToSpeech(paper[1]), 'hi')).toBe('प्रश्न 2, 1 अंक। पानी का रासायनिक सूत्र क्या है? विकल्प ए: सी ओ 2. विकल्प बी: एच 2 ओ.');
  });

  it('a Telugu picture is introduced in Telugu', () => {
    expect(questionToSpeech(paper[2], 'short')).toBe('ప్రశ్న 3, 2 మార్కులు. కిరణజన్య సంయోగక్రియ అంటే ఏమిటి? చిత్రం: ఒక ఆకు బొమ్మ.');
    expect(pictureToSpeech({ ...paper[2], describe: undefined, image: 'data:image/jpeg;base64,AA' }, 'short')).toBe(QUESTION_WORDS.te.noDescription);
  });
});

describe('the Compare voices sentences', () => {
  it('every symbol, power and subscript becomes words', () => {
    for (const [lang, list] of Object.entries(COMPARE_SENTENCES) as [Lang, string[]][])
      for (const text of list) expect(sayable(text, lang), `${lang}: ${text}`).not.toMatch(/[²³⁰-⁹₀-₉×÷=≈∝≤≥≠±√→λθπΔΩμ△∠°%₹]/u);
  });

  it('in the Indian languages, no Latin letter is left for the voice to guess', () => {
    for (const lang of ['hi', 'mr', 'te', 'gu', 'kn'] as Lang[])
      for (const text of COMPARE_SENTENCES[lang]) expect(sayable(text, lang), text).not.toMatch(/[A-Za-z]/);
  });

  it('a sentence read wrongly is noted once per voice, and can be copied or removed', () => {
    const m = { lang: 'en' as Lang, text: 'Name the gas CO₂.', said: 'Name the gas C O 2.', voice: 'piper:en_GB-cori-medium', voiceName: 'Cori' };
    noteMisread(m);
    noteMisread(m);
    noteMisread({ ...m, voice: 'Fake', voiceName: 'Fake' });
    expect(misreads.value).toHaveLength(2);
    expect(misreadReport(misreads.value).split('\n')).toEqual([
      '[en] Cori: "Name the gas CO₂." (said as "Name the gas C O 2.")',
      '[en] Fake: "Name the gas CO₂." (said as "Name the gas C O 2.")',
    ]);
    forgetMisread(misreads.value[0]);
    expect(misreads.value.map((x) => x.voiceName)).toEqual(['Fake']);
  });
});
