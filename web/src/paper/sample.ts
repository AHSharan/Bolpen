import { parsePaper } from './parse';

// The demo paper: short, board-style questions (Class X Science and Mathematics level).
// It is a sample written for this demo, not a real board paper.
export const SAMPLE_PAPER_TEXT = `title: Sample Paper · Class X Science and Mathematics (demo)
Q1 [3 marks] [lang: en] [mode: text]: State Rayleigh's law of scattering. Use it to explain why the clear sky appears blue.
vocab: Rayleigh, scattering, wavelength, intensity, atmosphere, nanometres, lambda
Q2 [2 marks] [lang: hi] [mode: text]: प्रकाश संश्लेषण क्या है? समझाइए।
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

export const SAMPLE_PAPER = parsePaper(SAMPLE_PAPER_TEXT).paper;

// Complete papers in one language each, so the whole exam can be taken in that language: the
// questions read aloud, the answers and the commands. Samples written for this demo, at Class X
// level; not real board papers.
const HINDI_PAPER_TEXT = `title: नमूना प्रश्न पत्र · कक्षा दसवीं विज्ञान (डेमो)
Q1 [2 marks] [lang: hi] [mode: text]: प्रकाश संश्लेषण क्या है? संक्षेप में समझाइए।
vocab: प्रकाश संश्लेषण, क्लोरोफिल, कार्बन डाइऑक्साइड, ऑक्सीजन, ग्लूकोज
Q2 [3 marks] [lang: hi] [mode: text]: साफ़ आकाश नीला क्यों दिखाई देता है? कारण लिखिए।
vocab: प्रकीर्णन, तरंगदैर्ध्य, वायुमंडल, सूर्य का प्रकाश
Q3 [1 marks] [lang: hi] [mode: mcq]: पानी का रासायनिक सूत्र क्या है?
options: A) CO₂ | B) H₂O | C) O₂ | D) NaCl
Q4 [3 marks] [lang: hi] [mode: text]: पर्यावरण की रक्षा के लिए एक विद्यार्थी के रूप में आप कौन से तीन उपाय करेंगे?
vocab: पर्यावरण, प्रदूषण, पुनर्चक्रण, वृक्षारोपण
Q5 [2 marks] [lang: hi] [mode: text]: न्यूटन का गति का पहला नियम लिखिए और एक उदाहरण दीजिए।
vocab: न्यूटन, जड़त्व, बल, गति
Q6 [4 marks] [lang: hi] [mode: text]: "मेरा प्रिय वैज्ञानिक" विषय पर आठ से दस पंक्तियाँ लिखिए।
vocab: वैज्ञानिक, आविष्कार, प्रयोग`;

const MARATHI_PAPER_TEXT = `title: नमुना प्रश्नपत्रिका · इयत्ता दहावी विज्ञान (डेमो)
Q1 [2 marks] [lang: mr] [mode: text]: प्रकाशसंश्लेषण म्हणजे काय? थोडक्यात स्पष्ट करा.
vocab: प्रकाशसंश्लेषण, हरितद्रव्य, कार्बन डायऑक्साइड, ऑक्सिजन, ग्लुकोज
Q2 [3 marks] [lang: mr] [mode: text]: निरभ्र आकाश निळे का दिसते? कारण लिहा.
vocab: प्रकाशाचे विकिरण, तरंगलांबी, वातावरण, सूर्यप्रकाश
Q3 [1 marks] [lang: mr] [mode: mcq]: पाण्याचे रासायनिक सूत्र कोणते?
options: A) CO₂ | B) H₂O | C) O₂ | D) NaCl
Q4 [3 marks] [lang: mr] [mode: text]: पर्यावरणाचे संरक्षण करण्यासाठी विद्यार्थी म्हणून तुम्ही कोणते तीन उपाय कराल?
vocab: पर्यावरण, प्रदूषण, पुनर्वापर, वृक्षारोपण
Q5 [2 marks] [lang: mr] [mode: text]: न्यूटनचा गतीविषयक पहिला नियम लिहा आणि एक उदाहरण द्या.
vocab: न्यूटन, जडत्व, बल, गती
Q6 [4 marks] [lang: mr] [mode: text]: "माझा आवडता शास्त्रज्ञ" या विषयावर आठ ते दहा ओळी लिहा.
vocab: शास्त्रज्ञ, शोध, प्रयोग`;

const TELUGU_PAPER_TEXT = `title: నమూనా ప్రశ్నాపత్రం · పదవ తరగతి సామాన్య శాస్త్రం (డెమో)
Q1 [2 marks] [lang: te] [mode: text]: కిరణజన్య సంయోగక్రియ అంటే ఏమిటి? క్లుప్తంగా వివరించండి.
vocab: కిరణజన్య సంయోగక్రియ, పత్రహరితం, కార్బన్ డయాక్సైడ్, ఆక్సిజన్, గ్లూకోజ్
Q2 [3 marks] [lang: te] [mode: text]: నిర్మలమైన ఆకాశం నీలి రంగులో ఎందుకు కనిపిస్తుంది? కారణం రాయండి.
vocab: కాంతి పరిక్షేపణం, తరంగదైర్ఘ్యం, వాతావరణం, సూర్యకాంతి
Q3 [1 marks] [lang: te] [mode: mcq]: నీటి రసాయన సూత్రం ఏది?
options: A) CO₂ | B) H₂O | C) O₂ | D) NaCl
Q4 [3 marks] [lang: te] [mode: text]: పర్యావరణాన్ని కాపాడటానికి విద్యార్థిగా మీరు చేసే మూడు పనులు రాయండి.
vocab: పర్యావరణం, కాలుష్యం, పునర్వినియోగం, మొక్కలు నాటడం
Q5 [2 marks] [lang: te] [mode: text]: న్యూటన్ మొదటి గమన నియమాన్ని రాసి, ఒక ఉదాహరణ ఇవ్వండి.
vocab: న్యూటన్, జడత్వం, బలం, చలనం
Q6 [4 marks] [lang: te] [mode: text]: "నాకు ఇష్టమైన శాస్త్రవేత్త" అనే అంశంపై ఎనిమిది నుండి పది వాక్యాలు రాయండి.
vocab: శాస్త్రవేత్త, ఆవిష్కరణ, ప్రయోగం`;

// The Gujarati paper awaits a native speaker's check, like the Gujarati words in the interpreter.
const GUJARATI_PAPER_TEXT = `title: નમૂનાનું પ્રશ્નપત્ર · ધોરણ દસ વિજ્ઞાન (ડેમો)
Q1 [2 marks] [lang: gu] [mode: text]: પ્રકાશસંશ્લેષણ એટલે શું? ટૂંકમાં સમજાવો.
vocab: પ્રકાશસંશ્લેષણ, હરિતદ્રવ્ય, કાર્બન ડાયોક્સાઇડ, ઑક્સિજન, ગ્લુકોઝ
Q2 [3 marks] [lang: gu] [mode: text]: સ્વચ્છ આકાશ વાદળી રંગનું કેમ દેખાય છે? કારણ આપો.
vocab: પ્રકાશનું પ્રકીર્ણન, તરંગલંબાઈ, વાતાવરણ, સૂર્યપ્રકાશ
Q3 [1 marks] [lang: gu] [mode: mcq]: પાણીનું રાસાયણિક સૂત્ર કયું છે?
options: A) CO₂ | B) H₂O | C) O₂ | D) NaCl
Q4 [3 marks] [lang: gu] [mode: text]: પર્યાવરણના રક્ષણ માટે એક વિદ્યાર્થી તરીકે તમે કયા ત્રણ ઉપાયો કરશો?
vocab: પર્યાવરણ, પ્રદૂષણ, પુનઃઉપયોગ, વૃક્ષારોપણ
Q5 [2 marks] [lang: gu] [mode: text]: ન્યૂટનનો ગતિનો પ્રથમ નિયમ લખો અને એક ઉદાહરણ આપો.
vocab: ન્યૂટન, જડત્વ, બળ, ગતિ
Q6 [4 marks] [lang: gu] [mode: text]: "મારા પ્રિય વૈજ્ઞાનિક" વિષય પર આઠથી દસ વાક્યો લખો.
vocab: વૈજ્ઞાનિક, શોધ, પ્રયોગ`;

// A GATE-style paper: General Aptitude, then Engineering Mathematics, with multiple choice,
// multiple select and numerical answers, and GATE's marking rule in the paper's own words. A
// sample written for this demo, not a real GATE paper. Bolpen records answers; it does not mark them.
const GATE_PAPER_TEXT = `title: GATE-style practice paper (demo) · Marking: a wrong multiple-choice answer loses 1/3 mark (1-mark) or 2/3 mark (2-mark); multiple select and numerical answer have no negative marks
# Section A: General Aptitude (Q1 to Q5). Section B: Engineering Mathematics (Q6 to Q10).
# MCQ: one option is right; a wrong answer loses 1/3 of a mark for 1-mark questions and 2/3 for 2-mark questions.
# MSQ: one or more options are right; no negative marks. NAT: type or say a number; no negative marks.
Q1 [1 marks] [lang: en] [mode: mcq]: Section A, General Aptitude. Choose the word closest in meaning to "candid".
options: A) frank | B) careful | C) secret | D) proud
Q2 [1 marks] [lang: en] [mode: mcq]: Section A, General Aptitude. If 3 pens cost ₹45, how much do 7 pens cost?
options: A) ₹95 | B) ₹105 | C) ₹115 | D) ₹135
Q3 [2 marks] [lang: en] [mode: msq]: Section A, General Aptitude. Which of these numbers are prime?
options: A) 21 | B) 29 | C) 37 | D) 51
Q4 [2 marks] [lang: en] [mode: nat]: Section A, General Aptitude. A train covers 180 km in 2.5 hours. Its average speed, in km per hour, is
Q5 [2 marks] [lang: en] [mode: mcq]: Section A, General Aptitude. All roses are flowers, and some flowers fade quickly. Which statement must be true?
options: A) All roses fade quickly | B) Some roses fade quickly | C) No rose fades quickly | D) None of these must be true
Q6 [1 marks] [lang: en] [mode: mcq]: Section B, Engineering Mathematics. The derivative of x³ with respect to x is
options: A) x² | B) 3x² | C) 3x | D) x⁴/4
Q7 [1 marks] [lang: en] [mode: msq]: Section B, Engineering Mathematics. Which of these matrices are symmetric?
options: A) [[1, 2], [2, 1]] | B) [[1, 2], [3, 4]] | C) [[0, 5], [5, 0]] | D) [[2, 0], [1, 2]]
Q8 [1 marks] [lang: en] [mode: nat]: Section B, Engineering Mathematics. The value of the determinant of [[2, 1], [4, 3]] is
Q9 [2 marks] [lang: en] [mode: msq]: Section B, Engineering Mathematics. For f(x) = x² − 4x + 3, which statements are true?
options: A) f(1) = 0 | B) f has its minimum at x = 2 | C) f(3) = 3 | D) the roots of f add up to 4
Q10 [2 marks] [lang: en] [mode: nat]: Section B, Engineering Mathematics. A fair die is thrown once. The probability of a number greater than 4, to two decimal places, is`;

/** The sample papers a teacher can load, the mixed demo paper first. */
export const SAMPLE_PAPERS: { id: string; label: string; text: string }[] = [
  { id: 'demo', label: 'Science and Maths demo (English, with one Hindi question)', text: SAMPLE_PAPER_TEXT },
  { id: 'hi', label: 'हिंदी · Hindi science paper', text: HINDI_PAPER_TEXT },
  { id: 'mr', label: 'मराठी · Marathi science paper', text: MARATHI_PAPER_TEXT },
  { id: 'te', label: 'తెలుగు · Telugu science paper', text: TELUGU_PAPER_TEXT },
  { id: 'gu', label: 'ગુજરાતી · Gujarati science paper', text: GUJARATI_PAPER_TEXT },
  { id: 'gate', label: 'GATE-style paper: multiple choice, multiple select and numerical answer', text: GATE_PAPER_TEXT },
];

/** The demo exam is short enough to try in one sitting: 15 minutes plus the 5 minutes of compensatory time. */
export const SAMPLE_DURATION_MIN = 15;
