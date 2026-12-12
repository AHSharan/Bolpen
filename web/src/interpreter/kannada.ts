import type { CommandId } from './types';

// Kannada, as Marathi, Telugu and Gujarati: the commands used most, said in Kannada; the English
// words Chrome writes in Kannada script while it listens in Kannada ("ನೆಕ್ಸ್ಟ್ ಕ್ವೆಶ್ಚನ್"); and
// Kannada numbers. commands.ts and hinglish.ts spread these tables into their own. Simple, standard
// Kannada, awaiting a native speaker's check like the Gujarati words.

/**
 * Commands said in Kannada, in the plain ("ಓದು") and the polite ("ಓದಿ") form. Never a single word
 * but "ಸಹಾಯ" (help): a one-word answer must not be taken for a command. Like every phrase in Kannada
 * script, they match only as listed, never as a near miss (see exactOnlyPhrase in commands.ts).
 */
export const KANNADA_COMMANDS: Partial<Record<CommandId, string[]>> = {
  next: ['ಮುಂದಿನ ಪ್ರಶ್ನೆ', 'ಮುಂದಿನ ಪ್ರಶ್ನೆಗೆ ಹೋಗು', 'ಮುಂದಿನ ಪ್ರಶ್ನೆಗೆ ಹೋಗಿ'],
  prev: ['ಹಿಂದಿನ ಪ್ರಶ್ನೆ', 'ಹಿಂದಿನ ಪ್ರಶ್ನೆಗೆ ಹೋಗು', 'ಹಿಂದಿನ ಪ್ರಶ್ನೆಗೆ ಹೋಗಿ'],
  read_question: ['ಪ್ರಶ್ನೆ ಓದು', 'ಪ್ರಶ್ನೆ ಓದಿ', 'ಪ್ರಶ್ನೆಯನ್ನು ಓದು', 'ಪ್ರಶ್ನೆಯನ್ನು ಓದಿ', 'ಪ್ರಶ್ನೆ ಮತ್ತೆ ಓದು', 'ಪ್ರಶ್ನೆಯನ್ನು ಮತ್ತೆ ಓದಿ'],
  read_answer: ['ನನ್ನ ಉತ್ತರ ಓದು', 'ನನ್ನ ಉತ್ತರ ಓದಿ', 'ನನ್ನ ಉತ್ತರವನ್ನು ಓದು', 'ನನ್ನ ಉತ್ತರವನ್ನು ಓದಿ', 'ಉತ್ತರ ಓದು', 'ಉತ್ತರ ಓದಿ'],
  undo: ['ರದ್ದು ಮಾಡು', 'ರದ್ದು ಮಾಡಿ', 'ಅನ್ಡು ಮಾಡು', 'ಅನ್ಡು ಮಾಡಿ'],
  delete_sentence: ['ಕೊನೆಯ ವಾಕ್ಯ ಅಳಿಸು', 'ಕೊನೆಯ ವಾಕ್ಯ ಅಳಿಸಿ', 'ಕೊನೆಯ ವಾಕ್ಯವನ್ನು ಅಳಿಸು', 'ಕೊನೆಯ ವಾಕ್ಯವನ್ನು ಅಳಿಸಿ', 'ಕೊನೆಯ ವಾಕ್ಯ ತೆಗೆದುಹಾಕು'],
  new_paragraph: ['ಹೊಸ ಪ್ಯಾರಾ', 'ಹೊಸ ಪ್ಯಾರಾಗ್ರಾಫ್', 'ಹೊಸ ಪರಿಚ್ಛೇದ'],
  new_line: ['ಹೊಸ ಸಾಲು', 'ಹೊಸ ಲೈನ್'],
  new_point: ['ಮುಂದಿನ ಅಂಶ'],
  time_left: ['ಎಷ್ಟು ಸಮಯ ಉಳಿದಿದೆ', 'ಸಮಯ ಎಷ್ಟು ಉಳಿದಿದೆ', 'ಇನ್ನೂ ಎಷ್ಟು ಸಮಯ ಇದೆ', 'ಎಷ್ಟು ಸಮಯ ಇದೆ', 'ಎಷ್ಟು ಟೈಮ್ ಉಳಿದಿದೆ'],
  pause: ['ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸು', 'ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ', 'ಆಲಿಸುವುದನ್ನು ನಿಲ್ಲಿಸು'],
  resume: ['ಮತ್ತೆ ಕೇಳು', 'ಮತ್ತೆ ಕೇಳಿ', 'ಕೇಳಲು ಶುರು ಮಾಡು', 'ಕೇಳಲು ಪ್ರಾರಂಭಿಸು'],
  help: ['ಸಹಾಯ', 'ಸಹಾಯ ಮಾಡು', 'ಸಹಾಯ ಮಾಡಿ'],
  review: ['ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸು', 'ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ', 'ನನ್ನ ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸು', 'ನನ್ನ ಉತ್ತರಗಳನ್ನು ನೋಡು'],
  submit: ['ಪರೀಕ್ಷೆ ಸಲ್ಲಿಸು', 'ಪರೀಕ್ಷೆ ಸಲ್ಲಿಸಿ', 'ಪರೀಕ್ಷೆಯನ್ನು ಸಲ್ಲಿಸು', 'ಪರೀಕ್ಷೆಯನ್ನು ಸಲ್ಲಿಸಿ', 'ಸಬ್ಮಿಟ್ ಮಾಡು', 'ಸಬ್ಮಿಟ್ ಮಾಡಿ', 'ಪರೀಕ್ಷೆ ಸಬ್ಮಿಟ್ ಮಾಡು', 'ಪರೀಕ್ಷೆ ಸಬ್ಮಿಟ್ ಮಾಡಿ'],
  // The buttons of a computer-based test (GATE, JEE).
  save_next: ['ಉಳಿಸಿ ಮತ್ತು ಮುಂದೆ', 'ಉಳಿಸಿ ಮುಂದೆ ಹೋಗು', 'ಸೇವ್ ಮಾಡಿ ಮುಂದೆ ಹೋಗು', 'ಸೇವ್ ಮಾಡಿ ಮುಂದಿನ ಪ್ರಶ್ನೆ'],
  mark_next: ['ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸು', 'ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಿ', 'ಪರಿಶೀಲನೆಗಾಗಿ ಗುರುತಿಸು', 'ರಿವ್ಯೂಗೆ ಮಾರ್ಕ್ ಮಾಡು', 'ರಿವ್ಯೂಗೆ ಮಾರ್ಕ್ ಮಾಡಿ'],
  clear_response: ['ಉತ್ತರ ಅಳಿಸು', 'ಉತ್ತರ ಅಳಿಸಿ', 'ಉತ್ತರವನ್ನು ಅಳಿಸು', 'ಉತ್ತರವನ್ನು ಅಳಿಸಿ'],
  status_counts: ['ಎಷ್ಟು ಉಳಿದಿವೆ', 'ಎಷ್ಟು ಪ್ರಶ್ನೆಗಳು ಉಳಿದಿವೆ', 'ಇನ್ನೂ ಎಷ್ಟು ಪ್ರಶ್ನೆಗಳು ಉಳಿದಿವೆ', 'ಎಷ್ಟು ಬಾಕಿ ಇವೆ'],
};

// Kannada joins tens and units into one word: ಇಪ್ಪತ್ತು + ಐದು = ಇಪ್ಪತ್ತೈದು (25). A unit that starts
// with a vowel takes the vowel's sign; ಮೂರು and ನಾಲ್ಕು are written both ways (ಇಪ್ಪತ್ಮೂರು, ಇಪ್ಪತ್ತಮೂರು).
const TENS = ['ಇಪ್ಪತ್ತು', 'ಮೂವತ್ತು', 'ನಲವತ್ತು', 'ಐವತ್ತು', 'ಅರವತ್ತು', 'ಎಪ್ಪತ್ತು', 'ಎಂಬತ್ತು', 'ತೊಂಬತ್ತು'];
const UNITS = ['ಒಂದು', 'ಎರಡು', 'ಮೂರು', 'ನಾಲ್ಕು', 'ಐದು', 'ಆರು', 'ಏಳು', 'ಎಂಟು', 'ಒಂಬತ್ತು'];
const VOWEL_SIGN: Record<string, string> = { ಒ: 'ೊ', ಎ: 'ೆ', ಐ: 'ೈ', ಆ: 'ಾ', ಏ: 'ೇ' };

function joinedNumbers(): Record<string, string> {
  const out: Record<string, string> = {};
  TENS.forEach((tens, t) => {
    const stem = tens.slice(0, -1); // ಇಪ್ಪತ್ತು -> ಇಪ್ಪತ್ತ
    UNITS.forEach((unit, u) => {
      const n = String((t + 2) * 10 + u + 1);
      const sign = VOWEL_SIGN[unit[0]];
      if (sign) out[stem + sign + unit.slice(1)] = n;
      else {
        out[stem + unit] = n;
        out[stem.slice(0, -1) + unit] = n; // ಇಪ್ಪತ್ + ಮೂರು
      }
    });
  });
  return out;
}

/** English words in Kannada script, and Kannada number words, read back as English for commands. */
export const KANNADA_WORDS: Record<string, string> = {
  ನೆಕ್ಸ್ಟ್: 'next', ಕ್ವೆಶ್ಚನ್: 'question', ಕ್ವಶ್ಚನ್: 'question', ಕ್ವೆಸ್ಚನ್: 'question', ಕ್ವೆಶ್ಚನ್ಸ್: 'question', ಪ್ರೀವಿಯಸ್: 'previous', ಪ್ರಿವಿಯಸ್: 'previous',
  ಗೋ: 'go', ಟು: 'to', ಬ್ಯಾಕ್: 'back', ಲಾಸ್ಟ್: 'last', ಫಸ್ಟ್: 'first', ನಂಬರ್: 'number', ಸಂಖ್ಯೆ: 'number', ಸಬ್ಮಿಟ್: 'submit',
  ಎಕ್ಸಾಮ್: 'exam', ಎಕ್ಸಾಂ: 'exam', ಎಗ್ಸಾಮ್: 'exam', ಎಗ್ಜಾಮ್: 'exam', ಯೆಸ್: 'yes', ಯಸ್: 'yes', ನೋ: 'no', ಕ್ಯಾನ್ಸಲ್: 'cancel',
  ಅನ್ಡು: 'undo', ಅಂಡು: 'undo', ಅನ್ಡೂ: 'undo', ದಟ್: 'that', ರಿಪೀಟ್: 'repeat', ದ: 'the', ದಿ: 'the', ರೀಡ್: 'read', ಮೈ: 'my', ಆನ್ಸರ್: 'answer',
  ಡಿಲೀಟ್: 'delete', ವರ್ಡ್: 'word', ಸೆಂಟೆನ್ಸ್: 'sentence', ಸ್ಕ್ರ್ಯಾಚ್: 'scratch', ಸ್ಟಾಪ್: 'stop', ಸ್ಟಾರ್ಟ್: 'start', ಲಿಸನಿಂಗ್: 'listening', ಲಿಸ್ನಿಂಗ್: 'listening',
  ಪಾಜ್: 'pause', ರೆಸ್ಯೂಮ್: 'resume', ರಿಸ್ಯೂಮ್: 'resume', ಟೈಮ್: 'time', ಟೈಂ: 'time', ಹೌ: 'how', ಮಚ್: 'much', ಈಸ್: 'is', ಇಸ್: 'is', ಲೆಫ್ಟ್: 'left',
  ಕ್ಲಿಯರ್: 'clear', ರಿಪ್ಲೇಸ್: 'replace', ವಿತ್: 'with', ವಿದ್: 'with', ಹೆಲ್ಪ್: 'help', ಎಂಡ್: 'end', ಮೂವ್: 'move', ಆಫ್ಟರ್: 'after', ಮ್ಯಾಥ್ಸ್: 'maths', ಮೋಡ್: 'mode',
  ಟೆಕ್ಸ್ಟ್: 'text', ಡಯಾಗ್ರಾಮ್: 'diagram', ಡಯಾಗ್ರಂ: 'diagram', ಆಪ್ಷನ್: 'option', ಆಪ್ಶನ್: 'option', ಆಪ್ಷನ್ಸ್: 'options', ಆಪ್ಶನ್ಸ್: 'options',
  ಎ: 'a', ಏ: 'a', ಬಿ: 'b', ಬೀ: 'b', ಸಿ: 'c', ಸೀ: 'c', ಡಿ: 'd', ಡೀ: 'd',
  ಸ್ವಿಚ್: 'switch', ಇಂಗ್ಲಿಷ್: 'english', ಇಂಗ್ಲೀಷ್: 'english', ಇಂಗ್ಲೀಶ್: 'english', ಇಂಗ್ಲಿಶ್: 'english', ಹಿಂದಿ: 'hindi', ಮರಾಠಿ: 'marathi',
  ತೆಲುಗು: 'telugu', ಗುಜರಾತಿ: 'gujarati', ಕನ್ನಡ: 'kannada', ಸ್ಕ್ರೋಲ್: 'scroll', ಡೌನ್: 'down', ಅಪ್: 'up', ಪೇಜ್: 'page', ನ್ಯೂ: 'new',
  ಪ್ಯಾರಾಗ್ರಾಫ್: 'paragraph', ಲೈನ್: 'line', ಓಪನ್: 'open', ಕ್ಲೋಸ್: 'close', ರಿವ್ಯೂ: 'review', ರಿವ್ಯು: 'review', ಫಿನಿಶ್: 'finish',
  // The exam screen's buttons and multiple select, said in English ("ಸೇವ್ ಅಂಡ್ ನೆಕ್ಸ್ಟ್", "ಮಾರ್ಕ್ ಫಾರ್ ರಿವ್ಯೂ").
  ಸೇವ್: 'save', ಅಂಡ್: 'and', ಆಂಡ್: 'and', ಮಾರ್ಕ್: 'mark', ಫಾರ್: 'for', ರೆಸ್ಪಾನ್ಸ್: 'response', ರಿಸ್ಪಾನ್ಸ್: 'response', ಮೆನಿ: 'many', ಆರ್: 'are',
  ಆಡ್: 'add', ರಿಮೂವ್: 'remove',
  // English numbers in Kannada script, then Kannada numbers. Chrome usually writes numbers as digits.
  ವನ್: 'one', ಟೂ: 'two', ತ್ರೀ: 'three', ಫೋರ್: 'four', ಫೈವ್: 'five', ಸಿಕ್ಸ್: 'six', ಸೆವೆನ್: 'seven', ಎಯ್ಟ್: 'eight', ಎಟ್: 'eight',
  ಒಂದು: 'one', ಎರಡು: 'two', ಮೂರು: 'three', ನಾಲ್ಕು: 'four', ಐದು: 'five', ಆರು: 'six', ಏಳು: 'seven', ಎಂಟು: 'eight', ಒಂಬತ್ತು: 'nine', ಹತ್ತು: 'ten',
  ಹನ್ನೊಂದು: 'eleven', ಹನ್ನೆರಡು: 'twelve', ಹದಿಮೂರು: 'thirteen', ಹದಿನಾಲ್ಕು: 'fourteen', ಹದಿನೈದು: 'fifteen', ಹದಿನಾರು: 'sixteen', ಹದಿನೇಳು: 'seventeen',
  ಹದಿನೆಂಟು: 'eighteen', ಹತ್ತೊಂಬತ್ತು: 'nineteen',
  ಇಪ್ಪತ್ತು: 'twenty', ಮೂವತ್ತು: 'thirty', ನಲವತ್ತು: 'forty', ನಲ್ವತ್ತು: 'forty', ಐವತ್ತು: 'fifty', ಅರವತ್ತು: 'sixty', ಎಪ್ಪತ್ತು: 'seventy', ಎಂಬತ್ತು: 'eighty', ತೊಂಬತ್ತು: 'ninety',
  ...joinedNumbers(),
  // The hundreds are one word each (ಮುನ್ನೂರು, 300); ಸಾವಿರದ, ಲಕ್ಷದ and ಕೋಟಿಯ are the forms before more
  // of the number ("ಎರಡು ಸಾವಿರದ ಐನೂರು", 2500).
  ನೂರು: '100', ಇನ್ನೂರು: '200', ಮುನ್ನೂರು: '300', ನಾನೂರು: '400', ನಾನ್ನೂರು: '400', ಐನೂರು: '500', ಆರುನೂರು: '600', ಆರ್ನೂರು: '600',
  ಏಳುನೂರು: '700', ಏಳ್ನೂರು: '700', ಎಂಟುನೂರು: '800', ಎಂಟ್ನೂರು: '800', ಒಂಬೈನೂರು: '900', ಒಂಬತ್ತುನೂರು: '900',
  // Before more of the number a hundred ends in ಅ or ಆ: ನೂರ ಇಪ್ಪತ್ತು or ನೂರಾ ಇಪ್ಪತ್ತು (120).
  ನೂರ: 'one hundred', ನೂರಾ: 'one hundred', ಇನ್ನೂರ: 'two hundred', ಇನ್ನೂರಾ: 'two hundred', ಮುನ್ನೂರ: 'three hundred', ಮುನ್ನೂರಾ: 'three hundred',
  ನಾನೂರ: 'four hundred', ನಾನೂರಾ: 'four hundred', ಐನೂರ: 'five hundred', ಐನೂರಾ: 'five hundred', ಆರುನೂರ: 'six hundred', ಆರ್ನೂರ: 'six hundred',
  ಏಳುನೂರ: 'seven hundred', ಏಳ್ನೂರ: 'seven hundred', ಎಂಟುನೂರ: 'eight hundred', ಎಂಟ್ನೂರ: 'eight hundred', ಒಂಬೈನೂರ: 'nine hundred', ಒಂಬೈನೂರಾ: 'nine hundred',
  ಸಾವಿರ: 'thousand', ಸಾವಿರದ: 'thousand', ಲಕ್ಷ: 'lakh', ಲಕ್ಷದ: 'lakh', ಕೋಟಿ: 'crore', ಕೋಟಿಯ: 'crore',
  // "ಎರಡನೇ ಆಯ್ಕೆ" is "the second option".
  ಆಯ್ಕೆ: 'option', ಮೊದಲನೇ: 'first', ಮೊದಲನೆಯ: 'first', ಎರಡನೇ: 'second', ಎರಡನೆಯ: 'second', ಮೂರನೇ: 'third', ಮೂರನೆಯ: 'third', ನಾಲ್ಕನೇ: 'fourth', ನಾಲ್ಕನೆಯ: 'fourth',
};

/** "ಮೂರನೇ ಪ್ರಶ್ನೆ" (the third question): Kannada ordinals, for going to a question. */
export const KANNADA_ORDINALS: [RegExp, number][] = [
  [/^(?:ಮೊದಲನೇ|ಮೊದಲನೆಯ|ಮೊದಲ)$/, 1],
  [/^(?:ಎರಡನೇ|ಎರಡನೆಯ)$/, 2],
  [/^(?:ಮೂರನೇ|ಮೂರನೆಯ)$/, 3],
  [/^(?:ನಾಲ್ಕನೇ|ನಾಲ್ಕನೆಯ)$/, 4],
  [/^(?:ಐದನೇ|ಐದನೆಯ)$/, 5],
  [/^(?:ಆರನೇ|ಆರನೆಯ)$/, 6],
  [/^(?:ಏಳನೇ|ಏಳನೆಯ)$/, 7],
  [/^(?:ಎಂಟನೇ|ಎಂಟನೆಯ)$/, 8],
];
