import { cleanTyped } from '../../interpreter/nat';
import { stringsFor, type Strings } from '../i18n';

// The numerical-answer keypad, laid out like the GATE one: the number on top, then the digits,
// the point and the minus sign, with Backspace and Clear beside them. It works with a mouse,
// touch or the keyboard (Tab to a key, Enter or Space to press it), and the number box takes
// typing too. Every key goes through the exam's log, like everything else the student does.

const KEYS = ['7', '8', '9', 'backspace', '4', '5', '6', 'clear', '1', '2', '3', '-', '0', '.'];
const TESTID: Record<string, string> = { '.': 'nat-key-point', '-': 'nat-key-minus', backspace: 'nat-backspace', clear: 'nat-clear' };

/** The number as shown: a real minus sign. */
export const showNumber = (n: string) => n.replace(/^-/, '−');

export function NatKeypad({ value, onKey, onTyped, words = stringsFor('en') }: { value: string; onKey: (key: string) => void; onTyped: (value: string) => void; words?: Strings }) {
  // The keys' names in the exam's language; the digits, point and minus sign look the same in all.
  const label: Record<string, string> = { '.': words.decimalPoint, '-': words.minusSign };
  const show: Record<string, string> = { '-': '−', backspace: words.backspace, clear: words.clear };
  return (
    <div class="nat" role="group" aria-label={words.natGroup} data-testid="nat">
      <label class="nat-display">
        <span class="nat-label">{words.yourAnswer}</span>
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
            aria-label={label[k]}
            onClick={() => onKey(k)}
            data-testid={TESTID[k] ?? `nat-key-${k}`}
          >
            {show[k] ?? k}
          </button>
        ))}
      </div>
    </div>
  );
}
