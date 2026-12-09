import { cleanTyped } from '../../interpreter/nat';

// The numerical-answer keypad, laid out like the GATE one: the number on top, Backspace, the
// digits, the point and the minus sign, then Clear. It works with a mouse, touch or the keyboard
// (Tab to a key, Enter or Space to press it), and the number box takes typing too. Every key goes
// through the exam's log, like everything else the student does.

const ROWS = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  ['0', '.', '-'],
];
const LABEL: Record<string, string> = { '.': 'Decimal point', '-': 'Minus sign' };
const SHOW: Record<string, string> = { '-': '−' };

/** The number as shown: a real minus sign. */
export const showNumber = (n: string) => n.replace(/^-/, '−');

export function NatKeypad({ value, onKey, onTyped }: { value: string; onKey: (key: string) => void; onTyped: (value: string) => void }) {
  return (
    <div class="nat" role="group" aria-label="Numerical answer. Say the number, or use the keypad." data-testid="nat">
      <label class="nat-display">
        <span class="nat-label">Your answer</span>
        <input
          class="nat-input"
          inputMode="decimal"
          autoComplete="off"
          spellcheck={false}
          value={showNumber(value)}
          placeholder="—"
          onInput={(e) => {
            const next = cleanTyped(e.currentTarget.value);
            // Keep the box showing exactly what is recorded.
            e.currentTarget.value = showNumber(next);
            if (next !== value) onTyped(next);
          }}
          data-testid="nat-input"
        />
      </label>
      <div class="nat-keys">
        <button type="button" class="nat-key nat-wide" onClick={() => onKey('backspace')} data-testid="nat-backspace">
          Backspace
        </button>
        {ROWS.flat().map((k) => (
          <button type="button" class="nat-key" key={k} aria-label={LABEL[k] ?? k} onClick={() => onKey(k)} data-testid={`nat-key-${k === '.' ? 'point' : k === '-' ? 'minus' : k}`}>
            {SHOW[k] ?? k}
          </button>
        ))}
        <button type="button" class="nat-key nat-wide" onClick={() => onKey('clear')} data-testid="nat-clear">
          Clear
        </button>
      </div>
    </div>
  );
}
