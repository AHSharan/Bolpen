import type { Lang } from '@shared/langs';

// Real exam sentences for choosing a reading voice by ear (the Compare voices page, /voices):
// science words, formulas, units, numbers and maths, in each language.

export const COMPARE_SENTENCES: Record<Lang, string[]> = {
  en: [
    'Why do we see lightning before we hear thunder? Explain in two or three sentences.',
    'Balance the equation: 2H₂ + O₂ → 2H₂O. Name the gas CO₂.',
    'The speed of light is 3 × 10⁸ m/s. Find the wavelength λ if f = 6 × 10¹⁴ Hz.',
    'Solve x² + 2x − 15 = 0 using the quadratic formula. (3 marks)',
    'In △ABC, right-angled at B, AB = 6 cm and BC = 8 cm. Find AC.',
    'A resistor of 10 Ω carries a current of 2 A. Find the potential difference.',
    'F ∝ 1/r², so at twice the distance the force is 1/4 as strong. Take g ≈ 10 m/s².',
    'Show that sin²θ + cos²θ = 1, and find the value of π to 2 decimal places.',
    'A car travels 150 km in 2.5 h. Find its average speed in km/h.',
    'Water boils at 100 °C. A ball falls with g = 9.8 m/s². Find 15% of ₹2,40,000.',
  ],
  hi: [
    'प्रकाश संश्लेषण क्या है? समझाइए।',
    'पानी का रासायनिक सूत्र H₂O है और कार्बन डाइऑक्साइड का CO₂ है।',
    'प्रकाश की चाल 3 × 10⁸ m/s होती है।',
    'x² − 5x + 6 = 0 को हल कीजिए।',
    'त्रिभुज ABC में AB = 6 cm और BC = 8 cm है। AC ज्ञात कीजिए।',
    'न्यूटन का गति का पहला नियम लिखिए और एक उदाहरण दीजिए।',
    'पानी 100 °C पर उबलता है। 1,25,000 रुपये का 12% ज्ञात कीजिए।',
  ],
  mr: [
    'प्रकाशसंश्लेषण म्हणजे काय? थोडक्यात स्पष्ट करा.',
    'पाण्याचे रासायनिक सूत्र H₂O आहे.',
    'एका गाडीचा वेग 60 km/h आहे. ती 2.5 तासांत किती अंतर जाईल?',
    'x² = 49 असल्यास x ची किंमत काढा.',
    'न्यूटनचा गतीविषयक पहिला नियम लिहा आणि एक उदाहरण द्या.',
    'त्रिकोण ABC मध्ये ∠B = 90° आहे.',
  ],
  te: [
    'కిరణజన్య సంయోగక్రియ అంటే ఏమిటి? క్లుప్తంగా వివరించండి.',
    'నీటి రసాయన సూత్రం H₂O.',
    'కాంతి వేగం 3 × 10⁸ m/s.',
    'x² + 2x − 15 = 0 ను సాధించండి.',
    'న్యూటన్ మొదటి గమన నియమాన్ని రాసి, ఒక ఉదాహరణ ఇవ్వండి.',
    'ఒక వస్తువు ద్రవ్యరాశి 5 kg, వేగం 2 m/s.',
  ],
  gu: [
    'પ્રકાશસંશ્લેષણ એટલે શું? ટૂંકમાં સમજાવો.',
    'પાણીનું રાસાયણિક સૂત્ર H₂O છે.',
    'પ્રકાશની ઝડપ 3 × 10⁸ m/s છે.',
    'x² − 9 = 0 ઉકેલો.',
    'ન્યૂટનનો ગતિનો પ્રથમ નિયમ લખો અને એક ઉદાહરણ આપો.',
    'પાણી 100 °C તાપમાને ઊકળે છે.',
  ],
  kn: [
    'ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆ ಎಂದರೇನು? ಸಂಕ್ಷಿಪ್ತವಾಗಿ ವಿವರಿಸಿ.',
    'ನೀರಿನ ರಾಸಾಯನಿಕ ಸೂತ್ರ H₂O.',
    'ಬೆಳಕಿನ ವೇಗ 3 × 10⁸ m/s.',
    'x² − 9 = 0 ಅನ್ನು ಬಿಡಿಸಿ.',
    'ನ್ಯೂಟನ್‌ನ ಚಲನೆಯ ಮೊದಲ ನಿಯಮವನ್ನು ಬರೆದು ಒಂದು ಉದಾಹರಣೆ ಕೊಡಿ.',
    'ನೀರು 100 °C ನಲ್ಲಿ ಕುದಿಯುತ್ತದೆ.',
  ],
};
