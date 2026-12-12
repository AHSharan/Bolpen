import type { Lang } from '@shared/langs';

// The words the reading layer (reading.ts) says, per language, the way students in India hear
// them in class: formulas letter by letter, "x squared", "10 to the power 8", "1 by 2". The
// Indian-language words have not yet been checked by native speakers.

export interface Words {
  plus: string;
  minus: string;
  plusMinus: string;
  times: string;
  divided: string;
  equals: string;
  approx: string;
  propto: string;
  le: string;
  ge: string;
  ne: string;
  lt: string;
  gt: string;
  therefore: string;
  because: string;
  perpendicular: string;
  parallel: string;
  infinity: string;
  gives: string;
  angle: string;
  triangle: string;
  /** A fraction: "1 by 2". */
  by: string;
  /** A fraction with a longer top: "x plus 1, all by 2". */
  allBy: string;
  ratio: string;
  /** A range with an en dash: "5 to 10". */
  to: string;
  percent: string;
  degree: [string, string];
  celsius: string;
  fahrenheit: string;
  /** The decimal point, said in Indian languages ("3 दशमलव 5"); English voices read "3.5" themselves. */
  point: string | null;
  sq: (b: string) => string;
  cube: (b: string) => string;
  pow: (b: string, e: string) => string;
  wholeSq: (g: string) => string;
  wholeCube: (g: string) => string;
  wholePow: (g: string, e: string) => string;
  sqrt: (x: string) => string;
  cbrt: (x: string) => string;
  part: string;
  /** A blank to fill in ("________" in a question). */
  blank: string;
  rupees: string;
  lakh: string;
  crore: string;
  thousand: string;
  per: string;
  /** cm² → "square centimetres"; s² in m/s² → "second squared". */
  square: string;
  cubic: string;
  squared: string;
  /** sin³ -> "sine cubed". */
  cubed: string;
  fn: Record<string, string>;
  greek: Record<string, string>;
  /** Names of the Latin letters A to Z, for the Indian languages (null: English keeps the letters). */
  letters: string[] | null;
  units: Record<UnitBase, string | [string, string]>;
  prefixes: Record<UnitPrefix, string>;
}

export type UnitPrefix = 'n' | 'μ' | 'm' | 'c' | 'k' | 'M';
export type UnitBase =
  'm' | 'g' | 's' | 'min' | 'h' | 'L' | 'V' | 'A' | 'Ω' | 'W' | 'Wh' | 'J' | 'cal' | 'C' | 'F' | 'Hz' | 'N' | 'Pa' | 'atm' | 'mol' | 'eV' | 'K';

/** Every unit Bolpen reads after a number: its symbol, its prefix and its base. */
export const UNIT_ATOMS: Record<string, [UnitPrefix | '', UnitBase]> = {
  nm: ['n', 'm'],
  μm: ['μ', 'm'],
  mm: ['m', 'm'],
  cm: ['c', 'm'],
  m: ['', 'm'],
  km: ['k', 'm'],
  mg: ['m', 'g'],
  g: ['', 'g'],
  kg: ['k', 'g'],
  ms: ['m', 's'],
  s: ['', 's'],
  min: ['', 'min'],
  h: ['', 'h'],
  hr: ['', 'h'],
  mL: ['m', 'L'],
  ml: ['m', 'L'],
  L: ['', 'L'],
  V: ['', 'V'],
  mV: ['m', 'V'],
  kV: ['k', 'V'],
  A: ['', 'A'],
  mA: ['m', 'A'],
  μA: ['μ', 'A'],
  Ω: ['', 'Ω'],
  kΩ: ['k', 'Ω'],
  MΩ: ['M', 'Ω'],
  W: ['', 'W'],
  kW: ['k', 'W'],
  MW: ['M', 'W'],
  kWh: ['k', 'Wh'],
  J: ['', 'J'],
  kJ: ['k', 'J'],
  cal: ['', 'cal'],
  kcal: ['k', 'cal'],
  C: ['', 'C'],
  μC: ['μ', 'C'],
  F: ['', 'F'],
  μF: ['μ', 'F'],
  Hz: ['', 'Hz'],
  kHz: ['k', 'Hz'],
  MHz: ['M', 'Hz'],
  N: ['', 'N'],
  Pa: ['', 'Pa'],
  kPa: ['k', 'Pa'],
  atm: ['', 'atm'],
  mol: ['', 'mol'],
  eV: ['', 'eV'],
  K: ['', 'K'],
};

const GREEK_EN = {
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  Δ: 'delta',
  ε: 'epsilon',
  θ: 'theta',
  λ: 'lambda',
  μ: 'mu',
  π: 'pi',
  ρ: 'rho',
  σ: 'sigma',
  Σ: 'sigma',
  τ: 'tau',
  φ: 'phi',
  ω: 'omega',
  Ω: 'omega',
};

const greek = (names: string[]): Record<string, string> => Object.fromEntries(Object.keys(GREEK_EN).map((k, i) => [k, names[i]]));

const en: Words = {
  plus: 'plus',
  minus: 'minus',
  plusMinus: 'plus or minus',
  times: 'times',
  divided: 'divided by',
  equals: 'equals',
  approx: 'is approximately',
  propto: 'is proportional to',
  le: 'is less than or equal to',
  ge: 'is greater than or equal to',
  ne: 'is not equal to',
  lt: 'is less than',
  gt: 'is greater than',
  therefore: 'therefore',
  because: 'because',
  perpendicular: 'is perpendicular to',
  parallel: 'is parallel to',
  infinity: 'infinity',
  gives: 'gives',
  angle: 'angle',
  triangle: 'triangle',
  by: 'by',
  allBy: 'all by',
  ratio: 'is to',
  to: 'to',
  percent: 'percent',
  degree: ['degree', 'degrees'],
  celsius: 'Celsius',
  fahrenheit: 'Fahrenheit',
  point: null,
  sq: (b) => `${b} squared`,
  cube: (b) => `${b} cubed`,
  pow: (b, e) => `${b} to the power ${e}`,
  wholeSq: (g) => `${g}, whole squared`,
  wholeCube: (g) => `${g}, whole cubed`,
  wholePow: (g, e) => `${g}, whole to the power ${e}`,
  sqrt: (x) => `square root of ${x}`,
  cbrt: (x) => `cube root of ${x}`,
  part: 'part',
  blank: 'blank',
  rupees: 'rupees',
  lakh: 'lakh',
  crore: 'crore',
  thousand: 'thousand',
  per: 'per',
  square: 'square',
  cubic: 'cubic',
  squared: 'squared',
  cubed: 'cubed',
  fn: { sin: 'sine', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', cosec: 'cosec', log: 'log', ln: 'natural log' },
  greek: GREEK_EN,
  letters: null,
  units: {
    m: ['metre', 'metres'],
    g: ['gram', 'grams'],
    s: ['second', 'seconds'],
    min: ['minute', 'minutes'],
    h: ['hour', 'hours'],
    L: ['litre', 'litres'],
    V: ['volt', 'volts'],
    A: ['ampere', 'amperes'],
    Ω: ['ohm', 'ohms'],
    W: ['watt', 'watts'],
    Wh: ['watt hour', 'watt hours'],
    J: ['joule', 'joules'],
    cal: ['calorie', 'calories'],
    C: ['coulomb', 'coulombs'],
    F: ['farad', 'farads'],
    Hz: 'hertz',
    N: ['newton', 'newtons'],
    Pa: ['pascal', 'pascals'],
    atm: ['atmosphere', 'atmospheres'],
    mol: ['mole', 'moles'],
    eV: ['electron volt', 'electron volts'],
    K: 'kelvin',
  },
  prefixes: { n: 'nano', μ: 'micro', m: 'milli', c: 'centi', k: 'kilo', M: 'mega' },
};

const DEVANAGARI_HI = 'ए बी सी डी ई एफ़ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई ज़ेड'.split(' ');
const DEVANAGARI_MR = 'ए बी सी डी ई एफ जी एच आय जे के एल एम एन ओ पी क्यू आर एस टी यू व्ही डब्ल्यू एक्स वाय झेड'.split(' ');

const hi: Words = {
  plus: 'प्लस',
  minus: 'माइनस',
  plusMinus: 'प्लस माइनस',
  times: 'गुणा',
  divided: 'भाग',
  equals: 'बराबर',
  approx: 'लगभग बराबर',
  propto: 'समानुपाती',
  le: 'से कम या बराबर',
  ge: 'से अधिक या बराबर',
  ne: 'बराबर नहीं',
  lt: 'से कम',
  gt: 'से अधिक',
  therefore: 'अतः',
  because: 'क्योंकि',
  perpendicular: 'लंब',
  parallel: 'समांतर',
  infinity: 'अनंत',
  gives: 'देता है',
  angle: 'कोण',
  triangle: 'त्रिभुज',
  by: 'बटा',
  allBy: 'पूरा बटा',
  ratio: 'अनुपात',
  to: 'से',
  percent: 'प्रतिशत',
  degree: ['डिग्री', 'डिग्री'],
  celsius: 'सेल्सियस',
  fahrenheit: 'फ़ारेनहाइट',
  point: 'दशमलव',
  sq: (b) => `${b} का वर्ग`,
  cube: (b) => `${b} का घन`,
  pow: (b, e) => `${b} की घात ${e}`,
  wholeSq: (g) => `${g}, पूरे का वर्ग`,
  wholeCube: (g) => `${g}, पूरे का घन`,
  wholePow: (g, e) => `${g}, पूरे की घात ${e}`,
  sqrt: (x) => `${x} का वर्गमूल`,
  cbrt: (x) => `${x} का घनमूल`,
  part: 'भाग',
  blank: 'रिक्त स्थान',
  rupees: 'रुपये',
  lakh: 'लाख',
  crore: 'करोड़',
  thousand: 'हज़ार',
  per: 'प्रति',
  square: 'वर्ग',
  cubic: 'घन',
  squared: 'वर्ग',
  cubed: 'घन',
  fn: { sin: 'साइन', cos: 'कॉस', tan: 'टैन', cot: 'कॉट', sec: 'सेक', cosec: 'कोसेक', log: 'लॉग', ln: 'लॉग ई' },
  greek: greek(['अल्फ़ा', 'बीटा', 'गामा', 'डेल्टा', 'डेल्टा', 'एप्सिलॉन', 'थीटा', 'लैम्ब्डा', 'म्यू', 'पाई', 'रो', 'सिग्मा', 'सिग्मा', 'टाउ', 'फ़ाई', 'ओमेगा', 'ओमेगा']),
  letters: DEVANAGARI_HI,
  units: {
    m: 'मीटर',
    g: 'ग्राम',
    s: 'सेकंड',
    min: 'मिनट',
    h: ['घंटा', 'घंटे'],
    L: 'लीटर',
    V: 'वोल्ट',
    A: 'एम्पियर',
    Ω: 'ओम',
    W: 'वॉट',
    Wh: 'वॉट घंटा',
    J: 'जूल',
    cal: 'कैलोरी',
    C: 'कूलॉम',
    F: 'फैरड',
    Hz: 'हर्ट्ज़',
    N: 'न्यूटन',
    Pa: 'पास्कल',
    atm: 'वायुमंडल',
    mol: 'मोल',
    eV: 'इलेक्ट्रॉन वोल्ट',
    K: 'केल्विन',
  },
  prefixes: { n: 'नैनो', μ: 'माइक्रो', m: 'मिली', c: 'सेंटी', k: 'किलो', M: 'मेगा' },
};

const mr: Words = {
  ...hi,
  blank: 'रिकामी जागा',
  plus: 'अधिक',
  minus: 'वजा',
  plusMinus: 'अधिक-वजा',
  times: 'गुणिले',
  divided: 'भागिले',
  equals: 'बरोबर',
  approx: 'सुमारे बरोबर',
  propto: 'समप्रमाणात',
  le: 'पेक्षा कमी किंवा बरोबर',
  ge: 'पेक्षा जास्त किंवा बरोबर',
  ne: 'बरोबर नाही',
  lt: 'पेक्षा कमी',
  gt: 'पेक्षा जास्त',
  therefore: 'म्हणून',
  because: 'कारण',
  perpendicular: 'लंब',
  gives: 'देते',
  angle: 'कोन',
  triangle: 'त्रिकोण',
  by: 'भागिले',
  allBy: 'संपूर्ण भागिले',
  ratio: 'गुणोत्तर',
  to: 'ते',
  percent: 'टक्के',
  degree: ['अंश', 'अंश'],
  celsius: 'सेल्सिअस',
  fahrenheit: 'फॅरनहाइट',
  point: 'पूर्णांक',
  sq: (b) => `${b} चा वर्ग`,
  cube: (b) => `${b} चा घन`,
  pow: (b, e) => `${b} चा घात ${e}`,
  wholeSq: (g) => `${g}, संपूर्ण वर्ग`,
  wholeCube: (g) => `${g}, संपूर्ण घन`,
  wholePow: (g, e) => `${g}, संपूर्ण घात ${e}`,
  sqrt: (x) => `${x} चे वर्गमूळ`,
  cbrt: (x) => `${x} चे घनमूळ`,
  rupees: 'रुपये',
  crore: 'कोटी',
  thousand: 'हजार',
  square: 'चौरस',
  fn: { sin: 'साइन', cos: 'कॉस', tan: 'टॅन', cot: 'कॉट', sec: 'सेक', cosec: 'कोसेक', log: 'लॉग', ln: 'लॉग ई' },
  greek: greek(['अल्फा', 'बीटा', 'गॅमा', 'डेल्टा', 'डेल्टा', 'एप्सिलॉन', 'थीटा', 'लॅम्डा', 'म्यू', 'पाय', 'रो', 'सिग्मा', 'सिग्मा', 'टाऊ', 'फाय', 'ओमेगा', 'ओमेगा']),
  letters: DEVANAGARI_MR,
  units: {
    m: 'मीटर',
    g: 'ग्रॅम',
    s: 'सेकंद',
    min: 'मिनिट',
    h: 'तास',
    L: 'लीटर',
    V: 'व्होल्ट',
    A: 'अँपिअर',
    Ω: 'ओहम',
    W: 'वॅट',
    Wh: 'वॅट तास',
    J: 'ज्यूल',
    cal: 'कॅलरी',
    C: 'कूलॉम',
    F: 'फॅरड',
    Hz: 'हर्ट्झ',
    N: 'न्यूटन',
    Pa: 'पास्कल',
    atm: 'वातावरण',
    mol: 'मोल',
    eV: 'इलेक्ट्रॉन व्होल्ट',
    K: 'केल्व्हिन',
  },
  prefixes: { n: 'नॅनो', μ: 'मायक्रो', m: 'मिली', c: 'सेंटी', k: 'किलो', M: 'मेगा' },
};

const te: Words = {
  plus: 'ప్లస్',
  minus: 'మైనస్',
  plusMinus: 'ప్లస్ ఆర్ మైనస్',
  times: 'ఇంటు',
  divided: 'భాగించు',
  equals: 'సమానం',
  approx: 'సుమారుగా సమానం',
  propto: 'అనులోమానుపాతం',
  le: 'కంటే తక్కువ లేదా సమానం',
  ge: 'కంటే ఎక్కువ లేదా సమానం',
  ne: 'సమానం కాదు',
  lt: 'కంటే తక్కువ',
  gt: 'కంటే ఎక్కువ',
  therefore: 'కాబట్టి',
  because: 'ఎందుకంటే',
  perpendicular: 'లంబం',
  parallel: 'సమాంతరం',
  infinity: 'అనంతం',
  gives: 'ఇస్తుంది',
  angle: 'కోణం',
  triangle: 'త్రిభుజం',
  by: 'బై',
  allBy: 'మొత్తం బై',
  ratio: 'నిష్పత్తి',
  to: 'నుండి',
  percent: 'శాతం',
  degree: ['డిగ్రీ', 'డిగ్రీలు'],
  celsius: 'సెల్సియస్',
  fahrenheit: 'ఫారెన్‌హీట్',
  point: 'పాయింట్',
  sq: (b) => `${b} వర్గం`,
  cube: (b) => `${b} ఘనం`,
  pow: (b, e) => `${b} ఘాతం ${e}`,
  wholeSq: (g) => `${g}, మొత్తం వర్గం`,
  wholeCube: (g) => `${g}, మొత్తం ఘనం`,
  wholePow: (g, e) => `${g}, మొత్తం ఘాతం ${e}`,
  sqrt: (x) => `${x} వర్గమూలం`,
  cbrt: (x) => `${x} ఘనమూలం`,
  part: 'భాగం',
  blank: 'ఖాళీ',
  rupees: 'రూపాయలు',
  lakh: 'లక్షల',
  crore: 'కోట్ల',
  thousand: 'వేల',
  per: 'ప్రతి',
  square: 'చదరపు',
  cubic: 'ఘన',
  squared: 'వర్గం',
  cubed: 'ఘనం',
  fn: { sin: 'సైన్', cos: 'కాస్', tan: 'టాన్', cot: 'కాట్', sec: 'సెక్', cosec: 'కోసెక్', log: 'లాగ్', ln: 'లాగ్ ఈ' },
  greek: greek(['ఆల్ఫా', 'బీటా', 'గామా', 'డెల్టా', 'డెల్టా', 'ఎప్సిలాన్', 'థీటా', 'లాంబ్డా', 'మ్యూ', 'పై', 'రో', 'సిగ్మా', 'సిగ్మా', 'టావ్', 'ఫై', 'ఒమేగా', 'ఒమేగా']),
  letters: 'ఏ బీ సీ డీ ఈ ఎఫ్ జీ హెచ్ ఐ జే కే ఎల్ ఎమ్ ఎన్ ఓ పీ క్యూ ఆర్ ఎస్ టీ యూ వీ డబ్ల్యూ ఎక్స్ వై జెడ్'.split(' '),
  units: {
    m: ['మీటరు', 'మీటర్లు'],
    g: ['గ్రాము', 'గ్రాములు'],
    s: ['సెకను', 'సెకన్లు'],
    min: ['నిమిషం', 'నిమిషాలు'],
    h: ['గంట', 'గంటలు'],
    L: ['లీటరు', 'లీటర్లు'],
    V: ['వోల్టు', 'వోల్టులు'],
    A: ['ఆంపియర్', 'ఆంపియర్లు'],
    Ω: ['ఓమ్', 'ఓమ్‌లు'],
    W: ['వాట్', 'వాట్లు'],
    Wh: 'వాట్ గంట',
    J: ['జౌల్', 'జౌల్స్'],
    cal: ['కేలరీ', 'కేలరీలు'],
    C: ['కూలుంబ్', 'కూలుంబ్‌లు'],
    F: 'ఫారడ్',
    Hz: 'హెర్ట్జ్',
    N: ['న్యూటన్', 'న్యూటన్లు'],
    Pa: 'పాస్కల్',
    atm: 'వాతావరణం',
    mol: ['మోల్', 'మోల్‌లు'],
    eV: 'ఎలక్ట్రాన్ వోల్ట్',
    K: 'కెల్విన్',
  },
  prefixes: { n: 'నానో', μ: 'మైక్రో', m: 'మిల్లీ', c: 'సెంటీ', k: 'కిలో', M: 'మెగా' },
};

const gu: Words = {
  plus: 'વત્તા',
  minus: 'ઓછા',
  plusMinus: 'વત્તા-ઓછા',
  times: 'ગુણ્યા',
  divided: 'ભાગ્યા',
  equals: 'બરાબર',
  approx: 'આશરે બરાબર',
  propto: 'સમપ્રમાણ',
  le: 'થી ઓછું અથવા બરાબર',
  ge: 'થી વધુ અથવા બરાબર',
  ne: 'બરાબર નથી',
  lt: 'થી ઓછું',
  gt: 'થી વધુ',
  therefore: 'તેથી',
  because: 'કારણ કે',
  perpendicular: 'લંબ',
  parallel: 'સમાંતર',
  infinity: 'અનંત',
  gives: 'આપે છે',
  angle: 'ખૂણો',
  triangle: 'ત્રિકોણ',
  by: 'ભાગ્યા',
  allBy: 'આખું ભાગ્યા',
  ratio: 'ગુણોત્તર',
  to: 'થી',
  percent: 'ટકા',
  degree: ['ડિગ્રી', 'ડિગ્રી'],
  celsius: 'સેલ્સિયસ',
  fahrenheit: 'ફેરનહીટ',
  point: 'દશાંશ',
  sq: (b) => `${b} નો વર્ગ`,
  cube: (b) => `${b} નો ઘન`,
  pow: (b, e) => `${b} ની ઘાત ${e}`,
  wholeSq: (g) => `${g}, આખાનો વર્ગ`,
  wholeCube: (g) => `${g}, આખાનો ઘન`,
  wholePow: (g, e) => `${g}, આખાની ઘાત ${e}`,
  sqrt: (x) => `${x} નું વર્ગમૂળ`,
  cbrt: (x) => `${x} નું ઘનમૂળ`,
  part: 'ભાગ',
  blank: 'ખાલી જગ્યા',
  rupees: 'રૂપિયા',
  lakh: 'લાખ',
  crore: 'કરોડ',
  thousand: 'હજાર',
  per: 'પ્રતિ',
  square: 'ચોરસ',
  cubic: 'ઘન',
  squared: 'વર્ગ',
  cubed: 'ઘન',
  fn: { sin: 'સાઇન', cos: 'કોસ', tan: 'ટેન', cot: 'કોટ', sec: 'સેક', cosec: 'કોસેક', log: 'લોગ', ln: 'લોગ ઈ' },
  greek: greek(['આલ્ફા', 'બીટા', 'ગામા', 'ડેલ્ટા', 'ડેલ્ટા', 'એપ્સિલોન', 'થીટા', 'લેમ્બડા', 'મ્યૂ', 'પાઈ', 'રો', 'સિગ્મા', 'સિગ્મા', 'ટાઉ', 'ફાઈ', 'ઓમેગા', 'ઓમેગા']),
  letters: 'એ બી સી ડી ઈ એફ જી એચ આઈ જે કે એલ એમ એન ઓ પી ક્યૂ આર એસ ટી યૂ વી ડબલ્યૂ એક્સ વાય ઝેડ'.split(' '),
  units: {
    m: 'મીટર',
    g: 'ગ્રામ',
    s: 'સેકન્ડ',
    min: 'મિનિટ',
    h: 'કલાક',
    L: 'લિટર',
    V: 'વોલ્ટ',
    A: 'એમ્પિયર',
    Ω: 'ઓહ્મ',
    W: 'વોટ',
    Wh: 'વોટ કલાક',
    J: 'જૂલ',
    cal: 'કૅલરી',
    C: 'કુલંબ',
    F: 'ફેરાડ',
    Hz: 'હર્ટ્ઝ',
    N: 'ન્યૂટન',
    Pa: 'પાસ્કલ',
    atm: 'વાતાવરણ',
    mol: 'મોલ',
    eV: 'ઇલેક્ટ્રોન વોલ્ટ',
    K: 'કેલ્વિન',
  },
  prefixes: { n: 'નેનો', μ: 'માઇક્રો', m: 'મિલી', c: 'સેન્ટી', k: 'કિલો', M: 'મેગા' },
};

export const WORDS: Record<Lang, Words> = { en, hi, mr, te, gu };

/** "Question 3, 3 marks.", "Option A:", "Picture:" in the question's own language. */
export const QUESTION_WORDS: Record<
  Lang,
  {
    question: (n: number, marks: number) => string;
    option: string;
    multi: string;
    number: string;
    entered: (n: string) => string;
    cleared: string;
    minus: string;
    picture: string;
    noDescription: string;
    noDetail: string;
  }
> = {
  en: {
    question: (n, m) => `Question ${n}, ${m} ${m === 1 ? 'mark' : 'marks'}.`,
    option: 'Option',
    multi: 'One or more options can be right.',
    number: 'Answer with a number.',
    entered: (n) => `Your answer: ${n}.`,
    cleared: 'The number is cleared.',
    minus: 'minus',
    picture: 'Picture',
    noDescription: 'This picture has no description.',
    noDetail: 'This picture has no detailed description.',
  },
  hi: {
    question: (n, m) => `प्रश्न ${n}, ${m} अंक।`,
    option: 'विकल्प',
    multi: 'एक या अधिक विकल्प सही हो सकते हैं।',
    number: 'उत्तर एक संख्या में दीजिए।',
    entered: (n) => `आपका उत्तर: ${n}।`,
    cleared: 'संख्या हटा दी गई।',
    minus: 'माइनस',
    picture: 'चित्र',
    noDescription: 'इस चित्र का कोई वर्णन नहीं है।',
    noDetail: 'इस चित्र का विस्तृत वर्णन नहीं है।',
  },
  mr: {
    question: (n, m) => `प्रश्न ${n}, ${m} गुण.`,
    option: 'पर्याय',
    multi: 'एक किंवा अधिक पर्याय बरोबर असू शकतात.',
    number: 'उत्तर एका संख्येत द्या.',
    entered: (n) => `तुमचे उत्तर: ${n}.`,
    cleared: 'संख्या पुसली.',
    minus: 'उणे',
    picture: 'चित्र',
    noDescription: 'या चित्राचे वर्णन नाही.',
    noDetail: 'या चित्राचे सविस्तर वर्णन नाही.',
  },
  te: {
    question: (n, m) => `ప్రశ్న ${n}, ${m} ${m === 1 ? 'మార్కు' : 'మార్కులు'}.`,
    option: 'ఎంపిక',
    multi: 'ఒకటి లేదా అంతకంటే ఎక్కువ ఎంపికలు సరైనవి కావచ్చు.',
    number: 'సమాధానాన్ని ఒక సంఖ్యగా ఇవ్వండి.',
    entered: (n) => `మీ సమాధానం: ${n}.`,
    cleared: 'సంఖ్య తొలగించబడింది.',
    minus: 'మైనస్',
    picture: 'చిత్రం',
    noDescription: 'ఈ చిత్రానికి వివరణ లేదు.',
    noDetail: 'ఈ చిత్రానికి వివరమైన వివరణ లేదు.',
  },
  gu: {
    question: (n, m) => `પ્રશ્ન ${n}, ${m} ગુણ.`,
    option: 'વિકલ્પ',
    multi: 'એક અથવા વધુ વિકલ્પ સાચા હોઈ શકે.',
    number: 'જવાબ એક સંખ્યામાં આપો.',
    entered: (n) => `તમારો જવાબ: ${n}.`,
    cleared: 'સંખ્યા કાઢી નાખી.',
    minus: 'માઇનસ',
    picture: 'ચિત્ર',
    noDescription: 'આ ચિત્રનું કોઈ વર્ણન નથી.',
    noDetail: 'આ ચિત્રનું વિગતવાર વર્ણન નથી.',
  },
};
