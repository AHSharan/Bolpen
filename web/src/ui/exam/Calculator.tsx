import { useEffect, useRef } from 'preact/hooks';
import { calc, calcAllowed, calcKey, closeCalculator, openCalculator, setAngle, typeSum, type CalcVia } from '../../state/exam-calc';
import './calculator.css';

// The on-screen scientific calculator, as in GATE: a button in the header opens it in a column of
// its own, so the question, the answer and the calculator are all in view. Only exams that allow it
// show the button. It never writes into the answer.

type Kind = 'num' | 'op' | 'fn' | 'mem' | 'del' | 'eq';
interface Key {
  key: string;
  label: string;
  /** Read by screen readers, shown on hover, and used for the key's test id. */
  name: string;
  kind: Kind;
}

const k = (key: string, name: string, kind: Kind, label = key): Key => ({ key, label, name, kind });
const digit = (d: string): Key => k(d, d, 'num');

// Five keys a row, as on the GATE calculator.
const KEYS: Key[] = [
  k('MC', 'Memory clear', 'mem'),
  k('MR', 'Memory recall', 'mem'),
  k('M+', 'Memory add', 'mem'),
  k('M−', 'Memory subtract', 'mem'),
  k('back', 'Backspace', 'del', '⌫'),
  k('sin', 'Sine', 'fn'),
  k('cos', 'Cosine', 'fn'),
  k('tan', 'Tangent', 'fn'),
  k('log', 'Log base 10', 'fn'),
  k('ln', 'Natural log', 'fn'),
  k('√', 'Square root', 'fn'),
  k('x²', 'Square', 'fn'),
  k('xʸ', 'Power', 'fn'),
  k('(', 'Open bracket', 'fn'),
  k(')', 'Close bracket', 'fn'),
  digit('7'),
  digit('8'),
  digit('9'),
  k('÷', 'Divide', 'op'),
  k('clear', 'Clear', 'del', 'C'),
  digit('4'),
  digit('5'),
  digit('6'),
  k('×', 'Times', 'op'),
  k('π', 'Pi', 'fn'),
  digit('1'),
  digit('2'),
  digit('3'),
  k('−', 'Minus', 'op'),
  k('e', 'e', 'fn'),
  digit('0'),
  k('.', 'Point', 'num'),
  k('=', 'Equals', 'eq'),
  k('+', 'Plus', 'op'),
];

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
/** The key's name for screen readers and speech input: what is printed on it first, then what it does ("MC, memory clear"). */
const spoken = (x: Key) => (x.label === x.name || !/\p{L}/u.test(x.label) ? x.name : `${x.label}, ${x.name.toLowerCase()}`);

const BUTTON_ID = 'calc-button';

/** Closed by tapping or with the keyboard: the focus goes back to the button that opened it. */
function close(via: CalcVia) {
  void closeCalculator(via);
  document.getElementById(BUTTON_ID)?.focus();
}

/** The Calculator button, in the exam's header where it covers nothing. Shown only when the exam allows it. */
export function CalculatorButton() {
  // Leaving the exam screen (to the review page, say) closes it, so it does not listen unseen.
  useEffect(() => () => void closeCalculator('left'), []);
  if (!calcAllowed.value) return null;
  const open = calc.value.open;
  return (
    <button
      id={BUTTON_ID}
      type="button"
      class={`calc-launch${open ? ' on' : ''}`}
      aria-expanded={open}
      aria-controls="calc-panel"
      aria-label="Calculator"
      title='Or say "calculator"'
      onClick={() => (open ? close('tap') : void openCalculator('tap'))}
      data-testid="calc-toggle"
    >
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" />
      </svg>
      <span class="calc-launch-text">Calculator</span>
    </button>
  );
}

/** The open calculator: a column of its own between the paper and the question palette. */
export function CalculatorPanel() {
  return calc.value.open ? <Panel /> : null;
}

function Panel() {
  const panel = useRef<HTMLElement>(null);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    // On a narrow screen it is under the answer: bring it into view.
    panel.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const c = calc.value;
  const r = c.shown?.result;

  const onInput = (e: Event) => {
    const el = e.currentTarget as HTMLInputElement;
    // Typed * / - are shown as × ÷ −, one symbol for one, so the caret stays where it was.
    const v = el.value.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
    if (v !== el.value) {
      const at = el.selectionStart;
      el.value = v;
      el.setSelectionRange(at, at);
    }
    typeSum(v);
  };

  return (
    <section
      ref={panel}
      id="calc-panel"
      class="calc"
      aria-label="Calculator"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          close('keyboard');
        }
      }}
      data-testid="calc-panel"
    >
      <header class="calc-head">
        <span class="calc-title">Calculator</span>
        <span class="calc-angle" role="group" aria-label="Angles in">
          {(['deg', 'rad'] as const).map((a) => (
            <button key={a} type="button" aria-pressed={c.angle === a} onClick={() => void setAngle(a, 'tap')} data-testid={`calc-${a}`}>
              {a === 'deg' ? 'Deg' : 'Rad'}
            </button>
          ))}
        </span>
        <button
          type="button"
          class="calc-close"
          aria-label="Close calculator"
          title='Close (or say "close calculator")'
          onClick={() => close('tap')}
          data-testid="calc-close"
        >
          ×
        </button>
      </header>
      <div class="calc-display">
        <input
          ref={box}
          class="calc-line"
          value={c.line}
          aria-label="Sum"
          autocomplete="off"
          spellcheck={false}
          onInput={onInput}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              calcKey('=', 'keyboard');
            }
          }}
          data-testid="calc-line"
        />
        <output class={`calc-result${r && !r.ok ? ' error' : ''}`} aria-live="polite" data-testid="calc-result">
          {c.memory !== 0 && (
            <span class="calc-mem" title="A number is in memory">
              M
            </span>
          )}
          {r ? (r.ok ? r.text : r.error) : ''}
        </output>
      </div>
      <div class="calc-keys">
        {KEYS.map((x) => (
          <button
            key={x.key}
            type="button"
            class={`calc-k ${x.kind}`}
            aria-label={spoken(x)}
            title={x.name}
            onClick={() => calcKey(x.key, 'tap')}
            data-testid={`calc-${slug(x.name)}`}
          >
            {x.label}
          </button>
        ))}
      </div>
      <p class="calc-say">Say "calculate 45 divided by 3", or "close calculator".</p>
    </section>
  );
}
