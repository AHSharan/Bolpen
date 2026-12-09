import { cleanTyped } from '../../interpreter/nat';

// The numerical-answer keypad, laid out like the GATE one: the number on top, then the digits,
// the point and the minus sign, with Backspace and Clear beside them. It works with a mouse,
// touch or the keyboard (Tab to a key, Enter or Space to press it), and the number box takes
// typing too. Every key goes through the exam's log, like everything else the student does.

const KEYS = ['7', '8', '9', 'backspace', '4', '5', '6', 'clear', '1', '2', '3', '-', '0', '.'];
const LABEL: Record<string, string> = { '.': 'Decimal point', '-': 'Minus sign' };
const SHOW: Record<string, string> = { '-': '−', backspace: 'Backspace', clear: 'Clear' };
const TESTID: Record<string, string> = { '.': 'nat-key-point', '-': 'nat-key-minus', backspace: 'nat-backspace', clear: 'nat-clear' };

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
        {KEYS.map((k) => (
          <button
            type="button"
            class={`nat-key${k === 'backspace' || k === 'clear' ? ' nat-word' : ''}${k === '0' ? ' nat-zero' : ''}`}
            key={k}
            aria-label={LABEL[k]}
            onClick={() => onKey(k)}
            data-testid={TESTID[k] ?? `nat-key-${k}`}
          >
            {SHOW[k] ?? k}
          </button>
        ))}
      </div>
    </div>
  );
}
