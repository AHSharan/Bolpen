// The calculator's keys: what each one does to the sum being typed.

/** What a key adds to the sum, when it is not simply its own label. */
const INSERT: Record<string, string> = { '√': '√(', 'x²': '²', xʸ: '^', sin: 'sin(', cos: 'cos(', tan: 'tan(', log: 'log(', ln: 'ln(' };

/** Right after "=", these carry on from the answer ("15" then "×" is "15×"); any other key starts a new sum. */
const CARRY = new Set(['+', '−', '×', '÷', 'x²', 'xʸ']);

/**
 * The sum after one key ("7", "×", "sin", "back", "clear", or any text such as a number from
 * memory). `answer` is the answer on show when the last key was "=".
 */
export function typeKey(line: string, key: string, answer: string | null = null): string {
  if (key === 'clear') return '';
  if (key === 'back') return backspace(line);
  const add = INSERT[key] ?? key;
  if (answer === null) return line + add;
  return CARRY.has(key) ? asOperand(answer) + add : add;
}

/** One key back: a function and its bracket ("sin(") go together. */
export function backspace(line: string): string {
  const fn = /(?:sin|cos|tan|log|ln|sqrt)\($|√\($/.exec(line);
  if (fn) return line.slice(0, fn.index);
  return Array.from(line).slice(0, -1).join('');
}

/** A number put into a sum: in brackets when it has a sign or a power of ten, so −4 squared is (−4)². */
export function asOperand(text: string): string {
  return /[−×]/.test(text) ? `(${text})` : text;
}

/** A number from memory: it takes the place of a number being typed ("2×7" then MR is "2×30"). */
export function putNumber(line: string, text: string): string {
  return line.replace(/[\d.]+$/, '') + asOperand(text);
}
