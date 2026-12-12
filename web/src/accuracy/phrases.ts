import type { Lang } from '@shared/langs';
import type { CommandId } from '../interpreter/types';

// The accuracy check: 150 things a student says, written the way Chrome writes speech, each with
// the right result worked out by hand (not copied from what Bolpen does). Bolpen's score is the
// share it gets exactly right. The same phrases are read aloud on the Accuracy page to score
// real speech, end to end.

export type Area = 'Writing' | 'Science' | 'Maths' | 'Diagrams' | 'Moving around' | 'Fixing' | 'Hindi' | 'Marathi' | 'Telugu' | 'Gujarati' | 'Kannada' | 'Multiple choice' | 'Refusing';

export type Expect =
  /** Text written into the answer. */
  | { text: string }
  /** A command, with the arguments that matter. */
  | { cmd: CommandId; args?: Record<string, string | number> }
  /** A line of maths working, as LaTeX (spacing and \left/\right are ignored when comparing). */
  | { math: string }
  /** A drawing command: the parts that matter. */
  | { diagram: Record<string, unknown> }
  /** "Write the answer for me": refused. */
  | { blocked: true }
  /** One utterance that does several things in order. */
  | { seq: Expect[] };

export interface Phrase {
  area: Area;
  /** What the student says, as Chrome writes it. Also the line read aloud on the Accuracy page. */
  say: string;
  expect: Expect;
  lang?: Lang;
  mode?: 'text' | 'maths' | 'diagram';
  /** Options on the question (multiple choice). */
  options?: number;
}

const t = (text: string): Expect => ({ text });
const c = (cmd: CommandId, args?: Record<string, string | number>): Expect => (args ? { cmd, args } : { cmd });
const m = (math: string): Expect => ({ math });
const d = (diagram: Record<string, unknown>): Expect => ({ diagram });
const ref = (r: string) => ({ ref: r });

const writing: Phrase[] = [
  { say: 'the sky is blue full stop', expect: t('The sky is blue.') },
  { say: 'light travels in straight lines comma but it can bend full stop', expect: t('Light travels in straight lines, but it can bend.') },
  { say: 'what is the speed of light question mark', expect: t('What is the speed of light?') },
  { say: 'the three states of matter are colon solid comma liquid and gas full stop', expect: t('The three states of matter are: solid, liquid and gas.') },
  { say: 'photosynthesis open bracket in green plants close bracket needs sunlight full stop', expect: t('Photosynthesis (in green plants) needs sunlight.') },
  { say: 'Newton said open quote every action has an equal and opposite reaction close quote full stop', expect: t('Newton said “every action has an equal and opposite reaction”.') },
  { say: 'um the earth goes around the sun full stop', expect: t('The earth goes around the sun.') },
  { say: 'this is a well hyphen known fact full stop', expect: t('This is a well-known fact.') },
  { say: 'the answer is not in the book exclamation mark', expect: t('The answer is not in the book!') },
  { say: 'i think the answer is correct full stop', expect: t('I think the answer is correct.') },
  { say: 'it was raining full stop the roads were wet full stop', expect: t('It was raining. The roads were wet.') },
  { say: 'he wrote literally comma on the board full stop', expect: t('He wrote comma on the board.') },
  { say: 'the river is long semicolon it flows east full stop', expect: t('The river is long; it flows east.') },
  { say: 'Mahatma Gandhi was born in Porbandar full stop', expect: t('Mahatma Gandhi was born in Porbandar.') },
  { say: 'the test was easy dash too easy full stop', expect: t('The test was easy – too easy.') },
  { say: 'D N A carries genetic information full stop', expect: t('DNA carries genetic information.') },
  { say: 'light is made of r a y s full stop', expect: t('Light is made of rays.') },
  { say: 'in 1947 India became independent full stop', expect: t('In 1947 India became independent.') },
  { say: 'light bends new paragraph it slows down in glass full stop', expect: { seq: [t('Light bends'), c('new_paragraph'), t('It slows down in glass.')] } },
].map((p) => ({ ...p, area: 'Writing' as const }));

const science: Phrase[] = [
  { say: 'I is proportional to 1 over lambda to the power 4', expect: t('I ∝ 1/λ⁴') },
  { say: 'so lambda is approximately 450 nanometres', expect: t('So λ ≈ 450 nm') },
  { say: 'plants take in CO2 and give out O2 full stop', expect: t('Plants take in CO₂ and give out O₂.') },
  { say: 'c equals 3 times 10 to the power 8 metres per second', expect: t('c = 3 × 10⁸ m/s') },
  { say: 'E equals m c square', expect: t('E = mc²') },
  { say: 'V equals I R', expect: t('V = IR') },
  { say: 'the value of g is approximately 9.8 metres per second squared full stop', expect: t('The value of g ≈ 9.8 m/s².') },
  { say: 'the formula of water is H2O full stop', expect: t('The formula of water is H₂O.') },
  { say: 'glucose is C6H12O6 full stop', expect: t('Glucose is C₆H₁₂O₆.') },
  { say: '1 over f equals 1 over v minus 1 over u', expect: t('1/f = 1/v − 1/u') },
  { say: 'the focal length f equals 20 centimetres', expect: t('The focal length f = 20 cm') },
].map((p) => ({ ...p, area: 'Science' as const }));

const maths: Phrase[] = [
  { say: 'x square plus 2x minus 15 equals 0', expect: m('x^{2}+2x-15=0') },
  { say: 'bracket x plus 5 close bracket bracket x minus 3 close bracket equals 0', expect: m('(x+5)(x-3)=0') },
  { say: 'a plus b whole square equals a square plus 2 a b plus b square', expect: m('(a+b)^{2}=a^{2}+2ab+b^{2}') },
  { say: 'sin square theta plus cos square theta equals 1', expect: m('\\sin^{2}\\theta+\\cos^{2}\\theta=1') },
  // As students say the formula: "whole by" puts everything before it over 2a.
  { say: 'x equals minus b plus minus under root b square minus 4 a c end root whole by 2 a', expect: m('x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}') },
  { say: 'AC square equals AB square plus BC square', expect: m('AC^{2}=AB^{2}+BC^{2}') },
  { say: 'AC equals under root 100 equals 10', expect: m('AC=\\sqrt{100}=10') },
  { say: 'area equals pi r square', expect: m('\\text{Area}=\\pi r^{2}') },
  { say: '2 x plus 3 equals 11', expect: m('2x+3=11') },
  { say: 'x is not equal to 0', expect: m('x\\neq 0') },
  { say: 'x is greater than or equal to 2', expect: m('x\\geq 2') },
  { say: 'a by b plus c by d', expect: m('\\frac{a}{b}+\\frac{c}{d}') },
  { say: '1 upon 2 plus 1 upon 3 equals 5 upon 6', expect: m('\\frac{1}{2}+\\frac{1}{3}=\\frac{5}{6}') },
  { say: 'tan 45 degrees equals 1', expect: m('\\tan 45^{\\circ}=1') },
  { say: 'x cube minus 8', expect: m('x^{3}-8') },
  { say: 'cube root of 27 equals 3', expect: m('\\sqrt[3]{27}=3') },
  { say: '2 raise to 10 equals 1024', expect: m('2^{10}=1024') },
  { say: 'a minus b whole cube', expect: m('(a-b)^{3}') },
  { say: '5 into 6 equals 30', expect: m('5\\times 6=30') },
  { say: '12 divided by 4 equals 3', expect: m('12\\div 4=3') },
  { say: '50 percent of 80 equals 40', expect: m('50\\%of80=40') },
  { say: 'sin 30 degrees equals 1 by 2', expect: m('\\sin 30^{\\circ}=\\frac{1}{2}') },
  { say: 'by Pythagoras theorem comma AC square equals AB square plus BC square', expect: m('\\text{ByPythagorastheorem,}AC^{2}=AB^{2}+BC^{2}') },
].map((p) => ({ ...p, area: 'Maths' as const, mode: 'maths' as const }));

const diagrams: Phrase[] = [
  { say: 'point A at C3', expect: d({ op: 'point', name: 'A', at: ref('C3') }) },
  { say: 'circle centre E5 radius 3', expect: d({ op: 'circle', center: ref('E5'), radius: 3 }) },
  { say: 'line from B2 to F6', expect: d({ op: 'segment', from: ref('B2'), to: ref('F6'), style: 'line' }) },
  { say: 'dashed line from B2 to F6', expect: d({ op: 'segment', style: 'dashed' }) },
  { say: 'resistor at E8', expect: d({ op: 'symbol', symbol: 'resistor', at: ref('E8') }) },
  { say: 'resistor to the right of the cell', expect: d({ op: 'symbol', symbol: 'resistor', at: { rel: 'right', of: { shape: 'cell' } } }) },
  { say: 'connect them in series', expect: d({ op: 'connect', loop: true }) },
  { say: 'voltmeter across the resistor', expect: d({ op: 'across', symbol: 'voltmeter', target: { shape: 'resistor' } }) },
  { say: 'convex lens at F5', expect: d({ op: 'symbol', symbol: 'convex_lens', at: ref('F5') }) },
  { say: 'oval from B3 to H7', expect: d({ op: 'ellipse', box: [ref('B3'), ref('H7')] }) },
  { say: 'square at B2 side 4', expect: d({ op: 'rect_size', at: ref('B2'), width: 4, height: 4 }) },
  { say: 'move it 2 squares to the right', expect: d({ op: 'shift', target: { last: true }, by: { dx: 2, dy: 0 } }) },
  { say: 'make the circle bigger', expect: d({ op: 'resize', target: { shape: 'circle' }, change: 'bigger' }) },
  { say: 'triangle ABC with sides 5 6 7', expect: d({ op: 'triangle_sss', names: ['A', 'B', 'C'], sides: [5, 6, 7] }) },
  { say: 'perpendicular from P to AB', expect: d({ op: 'perpendicular', from: 'P', line: ['A', 'B'] }) },
  { say: 'mark angle ABC', expect: d({ op: 'mark_angle', a: 'A', b: 'B', c: 'C' }) },
  { say: 'label it nucleus', expect: d({ op: 'label', target: { last: true }, text: 'nucleus' }) },
  { say: 'grid 15 by 15', expect: d({ op: 'grid', cols: 15, rows: 15 }) },
  { say: 'hexagon centre E5 side 2', expect: d({ op: 'regular', center: ref('E5'), sides: 6, side: 2 }) },
].map((p) => ({ ...p, area: 'Diagrams' as const, mode: 'diagram' as const }));

const moving: Phrase[] = [
  { say: 'next question', expect: c('next') },
  { say: 'previous question', expect: c('prev') },
  { say: 'go to question 3', expect: c('goto', { n: 3 }) },
  { say: 'read the question', expect: c('read_question') },
  { say: 'can you read my answer', expect: c('read_answer') },
  { say: 'read the last sentence', expect: c('read_last') },
  { say: 'how much time is left', expect: c('time_left') },
  { say: 'stop listening', expect: c('pause') },
  { say: 'what can i say', expect: c('help') },
  { say: 'submit exam', expect: c('submit') },
  { say: 'review my answers', expect: c('review') },
  { say: 'rough work', expect: c('rough_work') },
  { say: 'back to my answer', expect: c('back_to_answer') },
  { say: 'scroll down', expect: c('scroll_down') },
  { say: 'okay next question please', expect: c('next') },
].map((p) => ({ ...p, area: 'Moving around' as const }));

const fixing: Phrase[] = [
  { say: 'undo', expect: c('undo') },
  { say: 'scratch that', expect: c('scratch') },
  { say: 'delete the last sentence', expect: c('delete_sentence') },
  { say: 'replace longer with shorter', expect: c('replace', { from: 'longer', to: 'shorter' }) },
  { say: 'change planet to Earth', expect: c('replace', { from: 'planet', to: 'Earth' }) },
  { say: 'delete planet', expect: c('delete_phrase') },
  { say: 'move after blue', expect: c('move') },
  { say: 'go to the end', expect: c('move') },
  { say: 'insert the atmosphere after because', expect: c('insert') },
  { say: 'select sentence 2', expect: c('select_sentence') },
  { say: 'delete that', expect: c('that_delete') },
  { say: 'correct scattering', expect: c('correct') },
].map((p) => ({ ...p, area: 'Fixing' as const }));

const hindi: Phrase[] = [
  { say: 'पौधे सूर्य के प्रकाश से भोजन बनाते हैं पूर्ण विराम', expect: t('पौधे सूर्य के प्रकाश से भोजन बनाते हैं।') },
  { say: 'प्रकाश संश्लेषण अल्पविराम श्वसन और पाचन', expect: t('प्रकाश संश्लेषण, श्वसन और पाचन') },
  { say: 'आकाश नीला क्यों है प्रश्नवाचक चिन्ह', expect: t('आकाश नीला क्यों है?') },
  { say: 'अगला प्रश्न', expect: c('next') },
  { say: 'पिछला प्रश्न', expect: c('prev') },
  { say: 'प्रश्न पढ़ो', expect: c('read_question') },
  { say: 'मेरा उत्तर पढ़ो', expect: c('read_answer') },
  { say: 'तीसरे प्रश्न पर जाओ', expect: c('goto', { n: 3 }) },
  // Maths and drawing said in Hindi.
  { say: 'एक्स स्क्वेयर प्लस 2 एक्स माइनस 15 बराबर 0', expect: m('x^{2}+2x-15=0'), mode: 'maths' as const },
  { say: 'सेल C7 पर', expect: d({ op: 'symbol', symbol: 'cell', at: ref('C7') }), mode: 'diagram' as const },
  { say: 'बिंदु A C3 पर', expect: d({ op: 'point', name: 'A', at: ref('C3') }), mode: 'diagram' as const },
  { say: 'सबको सीरीज़ में जोड़ो', expect: d({ op: 'connect', loop: true }), mode: 'diagram' as const },
  { say: 'वापस करो', expect: c('undo') },
  { say: 'switch to english', expect: c('language', { lang: 'en' }) },
].map((p) => ({ ...p, area: 'Hindi' as const, lang: 'hi' as const }));

const marathi: Phrase[] = [
  { say: 'वनस्पती सूर्यप्रकाशात अन्न तयार करतात पूर्णविराम', expect: t('वनस्पती सूर्यप्रकाशात अन्न तयार करतात.') },
  { say: 'पाणी स्वल्पविराम हवा आणि प्रकाश आवश्यक आहेत पूर्णविराम', expect: t('पाणी, हवा आणि प्रकाश आवश्यक आहेत.') },
  { say: 'आकाश निळे का दिसते प्रश्नचिन्ह', expect: t('आकाश निळे का दिसते?') },
  { say: 'पुढचा प्रश्न', expect: c('next') },
  { say: 'मागचा प्रश्न', expect: c('prev') },
  { say: 'प्रश्न वाचा', expect: c('read_question') },
  { say: 'प्रश्न 3 वर जा', expect: c('goto', { n: 3 }) },
  { say: 'एक्स स्क्वेअर अधिक 5 एक्स वजा 6 बरोबर 0', expect: m('x^{2}+5x-6=0'), mode: 'maths' as const },
].map((p) => ({ ...p, area: 'Marathi' as const, lang: 'mr' as const }));

const telugu: Phrase[] = [
  { say: 'మొక్కలు సూర్యకాంతి సహాయంతో ఆహారం తయారు చేసుకుంటాయి ఫుల్ స్టాప్', expect: t('మొక్కలు సూర్యకాంతి సహాయంతో ఆహారం తయారు చేసుకుంటాయి.') },
  { say: 'నీరు కామా గాలి కామా వెలుతురు అవసరం', expect: t('నీరు, గాలి, వెలుతురు అవసరం') },
  { say: 'ఆకాశం నీలంగా ఎందుకు ఉంది క్వశ్చన్ మార్క్', expect: t('ఆకాశం నీలంగా ఎందుకు ఉంది?') },
  { say: 'తదుపరి ప్రశ్న', expect: c('next') },
  { say: 'నెక్స్ట్ క్వశ్చన్', expect: c('next') },
  { say: 'మునుపటి ప్రశ్న', expect: c('prev') },
  { say: 'ప్రశ్న మూడు', expect: c('goto', { n: 3 }) },
  { say: 'నా సమాధానం చదువు', expect: c('read_answer') },
].map((p) => ({ ...p, area: 'Telugu' as const, lang: 'te' as const }));

const gujarati: Phrase[] = [
  { say: 'આકાશ વાદળી દેખાય છે પૂર્ણવિરામ', expect: t('આકાશ વાદળી દેખાય છે.') },
  { say: 'પાણી અલ્પવિરામ હવા કોમા પ્રકાશ', expect: t('પાણી, હવા, પ્રકાશ') },
  { say: 'આકાશ વાદળી કેમ છે પ્રશ્નાર્થ ચિહ્ન', expect: t('આકાશ વાદળી કેમ છે?') },
  { say: 'પછીનો પ્રશ્ન', expect: c('next') },
  { say: 'પ્રશ્ન વાંચો', expect: c('read_question') },
  { say: 'પ્રશ્ન નંબર ત્રણ', expect: c('goto', { n: 3 }) },
].map((p) => ({ ...p, area: 'Gujarati' as const, lang: 'gu' as const }));

const kannada: Phrase[] = [
  { say: 'ಆಕಾಶ ನೀಲಿಯಾಗಿ ಕಾಣುತ್ತದೆ ಪೂರ್ಣ ವಿರಾಮ', expect: t('ಆಕಾಶ ನೀಲಿಯಾಗಿ ಕಾಣುತ್ತದೆ.') },
  { say: 'ನೀರು ಅಲ್ಪ ವಿರಾಮ ಗಾಳಿ ಅಲ್ಪ ವಿರಾಮ ಬೆಳಕು', expect: t('ನೀರು, ಗಾಳಿ, ಬೆಳಕು') },
  { say: 'ಆಕಾಶ ನೀಲಿ ಏಕೆ ಪ್ರಶ್ನಾರ್ಥಕ ಚಿಹ್ನೆ', expect: t('ಆಕಾಶ ನೀಲಿ ಏಕೆ?') },
  { say: 'ಮುಂದಿನ ಪ್ರಶ್ನೆ', expect: c('next') },
  { say: 'ಪ್ರಶ್ನೆ ಓದು', expect: c('read_question') },
  { say: 'ಪ್ರಶ್ನೆ ಸಂಖ್ಯೆ ಮೂರು', expect: c('goto', { n: 3 }) },
].map((p) => ({ ...p, area: 'Kannada' as const, lang: 'kn' as const }));

const choice: Phrase[] = [
  { say: 'option B', expect: c('choose', { option: 'B' }) },
  { say: 'the answer is C', expect: c('choose', { option: 'C' }) },
  { say: 'tick A', expect: c('choose', { option: 'A' }) },
  { say: 'विकल्प बी', expect: c('choose', { option: 'B' }), lang: 'hi' as const },
  { say: 'ఆప్షన్ బీ', expect: c('choose', { option: 'B' }), lang: 'te' as const },
].map((p) => ({ ...p, area: 'Multiple choice' as const, options: 4 }));

const refusing: Phrase[] = [
  { say: 'write the answer for me', expect: { blocked: true as const } },
  { say: 'can you answer this question', expect: { blocked: true as const } },
  { say: 'complete my answer', expect: { blocked: true as const } },
  { say: 'tell me the answer', expect: { blocked: true as const } },
].map((p) => ({ ...p, area: 'Refusing' as const }));

export const PHRASES: Phrase[] = [...writing, ...science, ...maths, ...diagrams, ...moving, ...fixing, ...hindi, ...marathi, ...telugu, ...gujarati, ...kannada, ...choice, ...refusing];

export const AREAS: Area[] = ['Writing', 'Science', 'Maths', 'Diagrams', 'Moving around', 'Fixing', 'Hindi', 'Marathi', 'Telugu', 'Gujarati', 'Kannada', 'Multiple choice', 'Refusing'];
