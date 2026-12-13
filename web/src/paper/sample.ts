import { parsePaper } from './parse';

// Questions with more to them: one in Hindi, a proof, the quadratic formula, a circuit, a graph and a
// construction. Shared by the two papers below.
const HARDER_QUESTIONS = `Q2 [2 marks] [lang: hi] [mode: text]: प्रकाश संश्लेषण क्या है? समझाइए।
vocab: प्रकाश संश्लेषण, क्लोरोफिल, कार्बन डाइऑक्साइड, ऑक्सीजन
Q3 [3 marks] [lang: en] [mode: maths]: In △ABC, right-angled at B, AB = 6 cm and BC = 8 cm. Name the theorem you use and find AC.
vocab: Pythagoras, theorem, hypotenuse
Q4 [3 marks] [lang: en] [mode: maths]: Solve x² + 2x − 15 = 0 using the quadratic formula. Show your steps.
vocab: quadratic, discriminant, under root, whole square
Q5 [4 marks] [lang: en] [mode: diagram]: Draw a circuit diagram with a cell, a resistor, a bulb and an ammeter in series, and a voltmeter to measure the potential difference across the resistor. Label all the parts.
vocab: ammeter, resistor, cell, bulb
Q6 [3 marks] [lang: en] [mode: diagram]: Plot y = x² − 4 for x from −3 to 3 and mark the points where the graph cuts the x-axis.
vocab: axes, plot, parabola
Q7 [2 marks] [lang: en] [mode: diagram]: Construct △ABC with AB = 5 cm, BC = 6 cm and ∠ABC = 60°.
vocab: construct, angle, centimetres, degrees`;

// The first demo paper: short, board-style questions (Class X Science and Mathematics level),
// written for this demo, not a real board paper. No screen shows it any more: it is kept because
// many tests run on it. The sample exam is CLASS10_DEMO_TEXT below.
export const SAMPLE_PAPER_TEXT = `title: Sample Paper · Class X Science and Mathematics (demo)
Q1 [3 marks] [lang: en] [mode: text]: State Rayleigh's law of scattering. Use it to explain why the clear sky appears blue.
vocab: Rayleigh, scattering, wavelength, intensity, atmosphere, nanometres, lambda
${HARDER_QUESTIONS}`;

export const SAMPLE_PAPER = parsePaper(SAMPLE_PAPER_TEXT).paper;

// Complete papers in one language each, so the whole exam can be taken in that language: the
// questions read aloud, the answers and the commands. Each has written answers, maths working and
// multiple choice, at Class X level (science and mathematics). Samples written for this demo; not
// real board papers.
const HINDI_PAPER_TEXT = `title: नमूना प्रश्न पत्र · कक्षा दसवीं विज्ञान और गणित (डेमो)
Q1 [2 marks] [lang: hi] [mode: text]: प्रकाश संश्लेषण क्या है? संक्षेप में समझाइए।
vocab: प्रकाश संश्लेषण, क्लोरोफिल, कार्बन डाइऑक्साइड, ऑक्सीजन, ग्लूकोज
Q2 [3 marks] [lang: hi] [mode: text]: साफ़ आकाश नीला क्यों दिखाई देता है? कारण लिखिए।
vocab: प्रकीर्णन, तरंगदैर्ध्य, वायुमंडल, सूर्य का प्रकाश
Q3 [1 marks] [lang: hi] [mode: mcq]: पानी का रासायनिक सूत्र क्या है?
options: A) CO₂ | B) H₂O | C) O₂ | D) NaCl
Q4 [3 marks] [lang: hi] [mode: maths]: द्विघात समीकरण x² − 5x + 6 = 0 को गुणनखंड विधि से हल कीजिए।
vocab: गुणनखंड, द्विघात समीकरण
Q5 [2 marks] [lang: hi] [mode: maths]: 12 V की बैटरी से 4 Ω का प्रतिरोधक जुड़ा है। ओम के नियम से परिपथ में धारा ज्ञात कीजिए।
vocab: ओम का नियम, प्रतिरोध, धारा, विभवांतर
Q6 [1 marks] [lang: hi] [mode: mcq]: sin 30° का मान क्या है?
options: A) 0 | B) 1/2 | C) 1 | D) √3/2`;

const MARATHI_PAPER_TEXT = `title: नमुना प्रश्नपत्रिका · इयत्ता दहावी विज्ञान आणि गणित (डेमो)
Q1 [2 marks] [lang: mr] [mode: text]: प्रकाशसंश्लेषण म्हणजे काय? थोडक्यात स्पष्ट करा.
vocab: प्रकाशसंश्लेषण, हरितद्रव्य, कार्बन डायऑक्साइड, ऑक्सिजन, ग्लुकोज
Q2 [3 marks] [lang: mr] [mode: text]: निरभ्र आकाश निळे का दिसते? कारण लिहा.
vocab: प्रकाशाचे विकिरण, तरंगलांबी, वातावरण, सूर्यप्रकाश
Q3 [1 marks] [lang: mr] [mode: mcq]: पाण्याचे रासायनिक सूत्र कोणते?
options: A) CO₂ | B) H₂O | C) O₂ | D) NaCl
Q4 [3 marks] [lang: mr] [mode: maths]: x² − 5x + 6 = 0 हे वर्गसमीकरण अवयव पद्धतीने सोडवा.
vocab: वर्गसमीकरण, अवयव
Q5 [2 marks] [lang: mr] [mode: maths]: 12 V च्या बॅटरीला 4 Ω चा रोध जोडला आहे. ओहमच्या नियमाने परिपथातील विद्युतधारा काढा.
vocab: ओहमचा नियम, रोध, विद्युतधारा, विभवांतर
Q6 [1 marks] [lang: mr] [mode: mcq]: sin 30° ची किंमत किती?
options: A) 0 | B) 1/2 | C) 1 | D) √3/2`;

const TELUGU_PAPER_TEXT = `title: నమూనా ప్రశ్నాపత్రం · పదవ తరగతి సామాన్య శాస్త్రం, గణితం (డెమో)
Q1 [2 marks] [lang: te] [mode: text]: కిరణజన్య సంయోగక్రియ అంటే ఏమిటి? క్లుప్తంగా వివరించండి.
vocab: కిరణజన్య సంయోగక్రియ, పత్రహరితం, కార్బన్ డయాక్సైడ్, ఆక్సిజన్, గ్లూకోజ్
Q2 [3 marks] [lang: te] [mode: text]: నిర్మలమైన ఆకాశం నీలి రంగులో ఎందుకు కనిపిస్తుంది? కారణం రాయండి.
vocab: కాంతి పరిక్షేపణం, తరంగదైర్ఘ్యం, వాతావరణం, సూర్యకాంతి
Q3 [1 marks] [lang: te] [mode: mcq]: నీటి రసాయన సూత్రం ఏది?
options: A) CO₂ | B) H₂O | C) O₂ | D) NaCl
Q4 [3 marks] [lang: te] [mode: maths]: x² − 5x + 6 = 0 అనే వర్గ సమీకరణాన్ని కారణాంకాల పద్ధతిలో సాధించండి.
vocab: వర్గ సమీకరణం, కారణాంకాలు
Q5 [2 marks] [lang: te] [mode: maths]: 12 V బ్యాటరీకి 4 Ω నిరోధం కలిపారు. ఓమ్ నియమంతో వలయంలోని విద్యుత్ ప్రవాహాన్ని కనుగొనండి.
vocab: ఓమ్ నియమం, నిరోధం, విద్యుత్ ప్రవాహం
Q6 [1 marks] [lang: te] [mode: mcq]: sin 30° విలువ ఎంత?
options: A) 0 | B) 1/2 | C) 1 | D) √3/2`;

// The Gujarati paper awaits a native speaker's check, like the Gujarati words in the interpreter.
const GUJARATI_PAPER_TEXT = `title: નમૂનાનું પ્રશ્નપત્ર · ધોરણ દસ વિજ્ઞાન અને ગણિત (ડેમો)
Q1 [2 marks] [lang: gu] [mode: text]: પ્રકાશસંશ્લેષણ એટલે શું? ટૂંકમાં સમજાવો.
vocab: પ્રકાશસંશ્લેષણ, હરિતદ્રવ્ય, કાર્બન ડાયોક્સાઇડ, ઑક્સિજન, ગ્લુકોઝ
Q2 [3 marks] [lang: gu] [mode: text]: સ્વચ્છ આકાશ વાદળી રંગનું કેમ દેખાય છે? કારણ આપો.
vocab: પ્રકાશનું પ્રકીર્ણન, તરંગલંબાઈ, વાતાવરણ, સૂર્યપ્રકાશ
Q3 [1 marks] [lang: gu] [mode: mcq]: પાણીનું રાસાયણિક સૂત્ર કયું છે?
options: A) CO₂ | B) H₂O | C) O₂ | D) NaCl
Q4 [3 marks] [lang: gu] [mode: maths]: દ્વિઘાત સમીકરણ x² − 5x + 6 = 0 ને અવયવની રીતે ઉકેલો.
vocab: દ્વિઘાત સમીકરણ, અવયવ
Q5 [2 marks] [lang: gu] [mode: maths]: 12 V ની બેટરી સાથે 4 Ω નો અવરોધ જોડેલો છે. ઓહ્મના નિયમથી પરિપથમાં વિદ્યુતપ્રવાહ શોધો.
vocab: ઓહ્મનો નિયમ, અવરોધ, વિદ્યુતપ્રવાહ
Q6 [1 marks] [lang: gu] [mode: mcq]: sin 30° નું મૂલ્ય કેટલું છે?
options: A) 0 | B) 1/2 | C) 1 | D) √3/2`;

// Class X as in Karnataka's SSLC, in the words of its Kannada-medium textbooks. It awaits a native
// speaker's check, like the Kannada words in the interpreter.
const KANNADA_PAPER_TEXT = `title: ಮಾದರಿ ಪ್ರಶ್ನೆಪತ್ರಿಕೆ · ಹತ್ತನೇ ತರಗತಿ ವಿಜ್ಞಾನ ಮತ್ತು ಗಣಿತ (ಡೆಮೊ)
Q1 [2 marks] [lang: kn] [mode: text]: ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆ ಎಂದರೇನು? ಸಂಕ್ಷಿಪ್ತವಾಗಿ ವಿವರಿಸಿ.
vocab: ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆ, ಪತ್ರಹರಿತ್ತು, ಕಾರ್ಬನ್ ಡೈಆಕ್ಸೈಡ್, ಆಕ್ಸಿಜನ್, ಗ್ಲೂಕೋಸ್
Q2 [3 marks] [lang: kn] [mode: text]: ಶುಭ್ರವಾದ ಆಕಾಶವು ನೀಲಿ ಬಣ್ಣದಲ್ಲಿ ಏಕೆ ಕಾಣುತ್ತದೆ? ಕಾರಣ ಕೊಡಿ.
vocab: ಬೆಳಕಿನ ಚದುರುವಿಕೆ, ತರಂಗದೂರ, ವಾತಾವರಣ, ಸೂರ್ಯನ ಬೆಳಕು
Q3 [1 marks] [lang: kn] [mode: mcq]: ನೀರಿನ ರಾಸಾಯನಿಕ ಸೂತ್ರ ಯಾವುದು?
options: A) CO₂ | B) H₂O | C) O₂ | D) NaCl
Q4 [3 marks] [lang: kn] [mode: maths]: x² − 5x + 6 = 0 ಎಂಬ ವರ್ಗ ಸಮೀಕರಣವನ್ನು ಅಪವರ್ತನ ವಿಧಾನದಿಂದ ಬಿಡಿಸಿ.
vocab: ವರ್ಗ ಸಮೀಕರಣ, ಅಪವರ್ತನ
Q5 [2 marks] [lang: kn] [mode: maths]: 12 V ಬ್ಯಾಟರಿಗೆ 4 Ω ರೋಧಕವನ್ನು ಜೋಡಿಸಲಾಗಿದೆ. ಓಮ್‌ನ ನಿಯಮದಿಂದ ಮಂಡಲದಲ್ಲಿನ ವಿದ್ಯುತ್ ಪ್ರವಾಹವನ್ನು ಕಂಡುಹಿಡಿಯಿರಿ.
vocab: ಓಮ್‌ನ ನಿಯಮ, ರೋಧ, ವಿದ್ಯುತ್ ಪ್ರವಾಹ
Q6 [1 marks] [lang: kn] [mode: mcq]: sin 30° ಯ ಬೆಲೆ ಎಷ್ಟು?
options: A) 0 | B) 1/2 | C) 1 | D) √3/2`;

// A GATE-style paper in two parts, General Aptitude and Engineering Mathematics, each with its
// one-mark and two-mark questions, as in GATE: multiple choice, multiple select and numerical
// answers. A wrong multiple-choice answer loses a third of its marks. A sample written for this
// demo, not a real GATE paper.
const GATE_PAPER_TEXT = `title: GATE-style practice paper (demo)
part: General Aptitude
instructions: A wrong multiple-choice answer loses one third of its marks. Multiple select and numerical answers lose nothing.
section: One mark each [1 marks]
Q1 [1 marks] [lang: en] [mode: mcq] [negative: 1/3]: Despite the heavy rain, the final match ________ as planned.
options: A) went ahead | B) go ahead | C) gone ahead | D) going ahead
Q2 [1 marks] [lang: en] [mode: mcq] [negative: 1/3]: Select the word that is closest in meaning to "ephemeral".
options: A) lasting a very short time | B) happening every year | C) easy to notice | D) extremely large
section: Two marks each [2 marks]
Q3 [2 marks] [lang: en] [mode: msq]: Which of the following numbers are divisible by both 3 and 4?
options: A) 132 | B) 144 | C) 150 | D) 216
Q4 [2 marks] [lang: en] [mode: nat]: A shopkeeper marks an article 25% above its cost price and then gives a discount of 10% on the marked price. The profit, in percent, is ________ (rounded off to one decimal place).
Q5 [2 marks] [lang: en] [mode: mcq] [negative: 2/3]: P, Q, R and S sit in a row facing north. P is not at either end. Q sits immediately to the right of R. S sits at the right end. Who sits at the left end?
options: A) P | B) Q | C) R | D) S
part: Engineering Mathematics
section: One mark each [1 marks]
Q6 [1 marks] [lang: en] [mode: mcq] [negative: 1/3]: The eigenvalues of the 2 × 2 matrix with rows (2, 1) and (1, 2) are
options: A) 1 and 3 | B) 2 and 2 | C) 0 and 4 | D) −1 and 3
Q7 [1 marks] [lang: en] [mode: msq]: A is a 3 × 3 real matrix whose determinant is 0. Which of the following statements are true?
options: A) A is not invertible | B) 0 is an eigenvalue of A | C) the rank of A is less than 3 | D) every entry of A is 0
Q8 [1 marks] [lang: en] [mode: nat]: The limit of sin(3x) divided by x, as x tends to 0, is ________.
section: Two marks each [2 marks]
Q9 [2 marks] [lang: en] [mode: msq]: For f(x) = x² − 4x + 3, which of the following statements are true?
options: A) f(1) = 0 | B) f has its minimum at x = 2 | C) f(3) = 3 | D) the roots of f add up to 4
Q10 [2 marks] [lang: en] [mode: nat]: Two fair dice are thrown. The probability that the sum of the numbers is 7 is ________ (rounded off to two decimal places).`;

// A JEE Main-style paper: Physics, Chemistry and Mathematics, each with Section A (multiple choice)
// and Section B (numerical value), four marks for a right answer and one lost for a wrong one. The
// real paper has 20 and 5 questions a subject; this one is short enough for a demo. Written for
// this demo, not taken from a real paper.
const JEE_PAPER_TEXT = `title: JEE Main-style practice paper (demo)
part: Physics
section: Section A, Multiple choice [4 marks] [mode: mcq] [negative: 1]
Q1: A ball is thrown straight up with a speed of 20 m/s. Taking g as 10 m/s², the greatest height it reaches is
options: A) 10 m | B) 20 m | C) 40 m | D) 80 m
Q2: Resistors of 6 Ω and 3 Ω are joined in parallel across a 12 V battery of no internal resistance. The current drawn from the battery is
options: A) 2 A | B) 4 A | C) 6 A | D) 9 A
Q3: The kinetic energy of a moving body becomes four times as large. Its momentum becomes
options: A) twice as large | B) four times as large | C) half as large | D) eight times as large
Q4: Light passes from air into glass of refractive index 1.5. Taking its speed in air as 300000 km/s, its speed in the glass is
options: A) 100000 km/s | B) 150000 km/s | C) 200000 km/s | D) 450000 km/s
section: Section B, Numerical value [4 marks] [mode: nat] [negative: 1]
Q5: A force of 10 N acts on a body of mass 2 kg at rest on a smooth floor. The distance it covers in 4 seconds, in metres, is ________.
Q6: A gas is given 500 J of heat and does 200 J of work on its surroundings. Its internal energy rises, in joules, by ________.
part: Chemistry
section: Section A, Multiple choice [4 marks] [mode: mcq] [negative: 1]
Q7: The oxidation number of manganese in KMnO₄ is
options: A) +2 | B) +4 | C) +6 | D) +7
Q8: The number of moles in 36 g of water (molar mass 18 g) is
options: A) 0.5 | B) 1 | C) 2 | D) 3
Q9: Which of these elements has the highest first ionisation energy?
options: A) lithium | B) sodium | C) potassium | D) rubidium
Q10: The hybridisation of each carbon atom in ethyne, C₂H₂, is
options: A) sp³ | B) sp² | C) sp | D) sp³d
section: Section B, Numerical value [4 marks] [mode: nat] [negative: 1]
Q11: The pH of a 0.001 M solution of hydrochloric acid at room temperature is ________.
Q12: A first-order reaction has a half-life of 10 minutes. The percentage of the reactant left after 30 minutes is ________.
part: Mathematics
section: Section A, Multiple choice [4 marks] [mode: mcq] [negative: 1]
Q13: The derivative of x³ at x = 2 is
options: A) 4 | B) 6 | C) 8 | D) 12
Q14: The sum of the first 20 natural numbers is
options: A) 190 | B) 200 | C) 210 | D) 420
Q15: The modulus of the complex number 3 + 4i is
options: A) 5 | B) 7 | C) 12 | D) 25
Q16: The value of sin 30° + cos 60° is
options: A) 0 | B) 1/2 | C) 1 | D) √3
section: Section B, Numerical value [4 marks] [mode: nat] [negative: 1]
Q17: The distance between the points (1, 2) and (4, 6) is ________.
Q18: The number of ways of choosing 2 students out of 6 is ________.`;

// The sample exam, and the main exam of the demo room: easy to say aloud, with one question of each
// kind (writing, maths, a drawing, multiple choice, a number). Written for this demo; not a real board paper.
export const CLASS10_DEMO_TEXT = `title: Class X Science and Maths · demo exam
Q1 [3 marks] [lang: en] [mode: text]: Why do we see lightning before we hear thunder? Explain in two or three sentences.
vocab: lightning, thunder, light, sound, speed
Q2 [3 marks] [lang: en] [mode: maths]: Solve 2x + 6 = 14. Show your steps.
vocab: subtract, divide
Q3 [3 marks] [lang: en] [mode: diagram]: Draw a right-angled triangle ABC with the right angle at B, and label its three corners.
vocab: triangle, right angle, corners
Q4 [1 marks] [lang: en] [mode: mcq]: Which gas do plants take in to make their food?
options: A) Oxygen | B) Carbon dioxide | C) Nitrogen | D) Hydrogen
Q5 [1 marks] [lang: en] [mode: nat]: A car travels 120 km in 2 hours. What is its average speed in km per hour?
Q6 [2 marks] [lang: en] [mode: text]: Name two ways to save water at home.
vocab: water, tap, bucket`;

// The longer sample, for a circuit, a graph, a construction and a question in Hindi.
const LONGER_PAPER_TEXT = `title: Science and Mathematics, Class X · longer sample
Q1 [3 marks] [lang: en] [mode: text]: Why do we see lightning before we hear thunder? Explain in two or three sentences.
vocab: lightning, thunder, light, sound, speed
${HARDER_QUESTIONS}`;

/** The sample papers a teacher can load, the main demo paper first. */
export const SAMPLE_PAPERS: { id: string; label: string; text: string }[] = [
  { id: 'class10', label: 'Class X Science and Maths · easy demo exam (writing, maths, drawing, MCQ, number)', text: CLASS10_DEMO_TEXT },
  { id: 'demo', label: 'Science and Maths, Class X · longer sample (a Hindi question, a circuit, a graph)', text: LONGER_PAPER_TEXT },
  { id: 'hi', label: 'हिंदी · Hindi science paper', text: HINDI_PAPER_TEXT },
  { id: 'mr', label: 'मराठी · Marathi science paper', text: MARATHI_PAPER_TEXT },
  { id: 'te', label: 'తెలుగు · Telugu science paper', text: TELUGU_PAPER_TEXT },
  { id: 'gu', label: 'ગુજરાતી · Gujarati science paper', text: GUJARATI_PAPER_TEXT },
  { id: 'kn', label: 'ಕನ್ನಡ · Kannada science paper', text: KANNADA_PAPER_TEXT },
  { id: 'gate', label: 'GATE-style paper: multiple choice, multiple select and numerical answer', text: GATE_PAPER_TEXT },
  { id: 'jee', label: 'JEE Main-style paper: Physics, Chemistry and Mathematics in parts', text: JEE_PAPER_TEXT },
];

/** The demo exam is short enough to try in one sitting: 15 minutes plus the 5 minutes of compensatory time. */
export const SAMPLE_DURATION_MIN = 15;
