import type { Lang } from '@shared/langs';

// What Bolpen says while signing a candidate in by voice, in the exam's language. Short sentences,
// each one question: they are heard, not read.

export interface SignInWords {
  button: string;
  stop: string;
  askRoll: string;
  /** `digits` is already spaced out: "0, 0, 0, 0, 1". */
  isRoll: (digits: string) => string;
  askDob: string;
  /** `name` is who the board says sits here. */
  seatDob: (name: string) => string;
  isDob: (date: string) => string;
  noRoll: string;
  noDob: string;
  yesNo: string;
  again: string;
  signingIn: string;
  stopped: string;
  wrong: string;
  tooMany: string;
}

const en: SignInWords = {
  button: 'Sign in by voice',
  stop: 'Stop voice sign-in',
  askRoll: 'Say your roll number.',
  isRoll: (d) => `Roll number ${d}. Is that right? Say yes or no.`,
  askDob: 'Say your date of birth, like 14 March 2010.',
  seatDob: (n) => `${n}, say your date of birth, like 14 March 2010.`,
  isDob: (d) => `${d}. Is that right? Say yes or no.`,
  noRoll: 'I did not hear a number. Say your roll number, one digit at a time.',
  noDob: 'I did not hear a date. Say the day, the month and the year.',
  yesNo: 'Say yes or no.',
  again: 'Say it again.',
  signingIn: 'Signing you in.',
  stopped: 'Voice sign-in stopped. You can type instead.',
  wrong: 'The roll number or date of birth is wrong.',
  tooMany: 'Too many tries. Ask your invigilator for help.',
};

export const SIGN_IN_WORDS: Record<Lang, SignInWords> = {
  en,
  hi: {
    button: 'बोलकर साइन इन करें',
    stop: 'बोलकर साइन इन बंद करें',
    askRoll: 'अपना रोल नंबर बोलिए।',
    isRoll: (d) => `रोल नंबर ${d}। क्या यह सही है? हाँ या नहीं बोलिए।`,
    askDob: 'अपनी जन्म तिथि बोलिए, जैसे 14 मार्च 2010।',
    seatDob: (n) => `${n}, अपनी जन्म तिथि बोलिए, जैसे 14 मार्च 2010।`,
    isDob: (d) => `${d}। क्या यह सही है? हाँ या नहीं बोलिए।`,
    noRoll: 'कोई नंबर सुनाई नहीं दिया। अपना रोल नंबर एक-एक अंक करके बोलिए।',
    noDob: 'तारीख़ सुनाई नहीं दी। दिन, महीना और साल बोलिए।',
    yesNo: 'हाँ या नहीं बोलिए।',
    again: 'फिर से बोलिए।',
    signingIn: 'साइन इन हो रहा है।',
    stopped: 'बोलकर साइन इन बंद हुआ। आप टाइप कर सकते हैं।',
    wrong: 'रोल नंबर या जन्म तिथि गलत है।',
    tooMany: 'बहुत बार कोशिश हो चुकी है। अपने निरीक्षक से मदद माँगिए।',
  },
  mr: {
    button: 'बोलून साइन इन करा',
    stop: 'बोलून साइन इन थांबवा',
    askRoll: 'तुमचा रोल नंबर बोला.',
    isRoll: (d) => `रोल नंबर ${d}. हे बरोबर आहे का? हो किंवा नाही म्हणा.`,
    askDob: 'तुमची जन्मतारीख बोला, जसे 14 मार्च 2010.',
    seatDob: (n) => `${n}, तुमची जन्मतारीख बोला, जसे 14 मार्च 2010.`,
    isDob: (d) => `${d}. हे बरोबर आहे का? हो किंवा नाही म्हणा.`,
    noRoll: 'नंबर ऐकू आला नाही. तुमचा रोल नंबर एकेक अंक करून बोला.',
    noDob: 'तारीख ऐकू आली नाही. दिवस, महिना आणि वर्ष बोला.',
    yesNo: 'हो किंवा नाही म्हणा.',
    again: 'पुन्हा बोला.',
    signingIn: 'साइन इन होत आहे.',
    stopped: 'बोलून साइन इन थांबले. तुम्ही टाइप करू शकता.',
    wrong: 'रोल नंबर किंवा जन्मतारीख चुकीची आहे.',
    tooMany: 'खूप वेळा प्रयत्न झाले. तुमच्या पर्यवेक्षकांची मदत घ्या.',
  },
  te: {
    button: 'మాట్లాడి సైన్ ఇన్ చేయండి',
    stop: 'మాట్లాడి సైన్ ఇన్ ఆపండి',
    askRoll: 'మీ రోల్ నంబర్ చెప్పండి.',
    isRoll: (d) => `రోల్ నంబర్ ${d}. ఇది సరైనదేనా? అవును లేదా కాదు అనండి.`,
    askDob: 'మీ పుట్టిన తేదీ చెప్పండి, ఉదాహరణకు 14 మార్చి 2010.',
    seatDob: (n) => `${n}, మీ పుట్టిన తేదీ చెప్పండి, ఉదాహరణకు 14 మార్చి 2010.`,
    isDob: (d) => `${d}. ఇది సరైనదేనా? అవును లేదా కాదు అనండి.`,
    noRoll: 'నంబర్ వినబడలేదు. మీ రోల్ నంబర్ ఒక్కో అంకె చెప్పండి.',
    noDob: 'తేదీ వినబడలేదు. రోజు, నెల, సంవత్సరం చెప్పండి.',
    yesNo: 'అవును లేదా కాదు అనండి.',
    again: 'మళ్ళీ చెప్పండి.',
    signingIn: 'సైన్ ఇన్ అవుతోంది.',
    stopped: 'మాట్లాడి సైన్ ఇన్ ఆగింది. మీరు టైప్ చేయవచ్చు.',
    wrong: 'రోల్ నంబర్ లేదా పుట్టిన తేదీ తప్పు.',
    tooMany: 'చాలా సార్లు ప్రయత్నించారు. మీ ఇన్విజిలేటర్‌ను సహాయం అడగండి.',
  },
  gu: {
    button: 'બોલીને સાઇન ઇન કરો',
    stop: 'બોલીને સાઇન ઇન બંધ કરો',
    askRoll: 'તમારો રોલ નંબર બોલો.',
    isRoll: (d) => `રોલ નંબર ${d}. શું આ બરાબર છે? હા કે ના કહો.`,
    askDob: 'તમારી જન્મ તારીખ બોલો, જેમ કે 14 માર્ચ 2010.',
    seatDob: (n) => `${n}, તમારી જન્મ તારીખ બોલો, જેમ કે 14 માર્ચ 2010.`,
    isDob: (d) => `${d}. શું આ બરાબર છે? હા કે ના કહો.`,
    noRoll: 'નંબર સંભળાયો નહીં. તમારો રોલ નંબર એક એક અંક કરીને બોલો.',
    noDob: 'તારીખ સંભળાઈ નહીં. દિવસ, મહિનો અને વર્ષ બોલો.',
    yesNo: 'હા કે ના કહો.',
    again: 'ફરીથી બોલો.',
    signingIn: 'સાઇન ઇન થઈ રહ્યું છે.',
    stopped: 'બોલીને સાઇન ઇન બંધ થયું. તમે ટાઇપ કરી શકો છો.',
    wrong: 'રોલ નંબર અથવા જન્મ તારીખ ખોટી છે.',
    tooMany: 'ઘણી વાર પ્રયત્ન થયો. તમારા નિરીક્ષકની મદદ માંગો.',
  },
  kn: {
    button: 'ಮಾತನಾಡಿ ಸೈನ್ ಇನ್ ಮಾಡಿ',
    stop: 'ಮಾತನಾಡಿ ಸೈನ್ ಇನ್ ನಿಲ್ಲಿಸಿ',
    askRoll: 'ನಿಮ್ಮ ರೋಲ್ ನಂಬರ್ ಹೇಳಿ.',
    isRoll: (d) => `ರೋಲ್ ನಂಬರ್ ${d}. ಇದು ಸರಿಯೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ.`,
    askDob: 'ನಿಮ್ಮ ಹುಟ್ಟಿದ ದಿನಾಂಕ ಹೇಳಿ, ಉದಾಹರಣೆಗೆ 14 ಮಾರ್ಚ್ 2010.',
    seatDob: (n) => `${n}, ನಿಮ್ಮ ಹುಟ್ಟಿದ ದಿನಾಂಕ ಹೇಳಿ, ಉದಾಹರಣೆಗೆ 14 ಮಾರ್ಚ್ 2010.`,
    isDob: (d) => `${d}. ಇದು ಸರಿಯೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ.`,
    noRoll: 'ಸಂಖ್ಯೆ ಕೇಳಿಸಲಿಲ್ಲ. ನಿಮ್ಮ ರೋಲ್ ನಂಬರ್ ಒಂದೊಂದೇ ಅಂಕೆಯಾಗಿ ಹೇಳಿ.',
    noDob: 'ದಿನಾಂಕ ಕೇಳಿಸಲಿಲ್ಲ. ದಿನ, ತಿಂಗಳು ಮತ್ತು ವರ್ಷ ಹೇಳಿ.',
    yesNo: 'ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ.',
    again: 'ಮತ್ತೆ ಹೇಳಿ.',
    signingIn: 'ಸೈನ್ ಇನ್ ಆಗುತ್ತಿದೆ.',
    stopped: 'ಮಾತನಾಡಿ ಸೈನ್ ಇನ್ ನಿಂತಿದೆ. ನೀವು ಟೈಪ್ ಮಾಡಬಹುದು.',
    wrong: 'ರೋಲ್ ನಂಬರ್ ಅಥವಾ ಹುಟ್ಟಿದ ದಿನಾಂಕ ತಪ್ಪಾಗಿದೆ.',
    tooMany: 'ತುಂಬಾ ಸಲ ಪ್ರಯತ್ನಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಮೇಲ್ವಿಚಾರಕರ ಸಹಾಯ ಕೇಳಿ.',
  },
};
