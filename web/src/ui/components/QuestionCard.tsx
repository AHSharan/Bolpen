import { useEffect, useRef, useState } from 'preact/hooks';
import { hasOptions, isObjective, OPTION_LETTERS, type Lang, type Question, type QuestionMode } from '@shared/paper';
import { LANG_CODES, LANGS } from '@shared/langs';
import { lossText } from '@shared/parts';
import { keyWithout } from '../../paper/builder-edit';
import type { QuestionEdit } from '../../paper/parts-edit';
import { isBlank } from '../../paper/parts-parse';
import { MODE_NAME, questionLine } from '../../state/teacher';
import { Icon } from './Icon';
import './question-card.css';

const noAssist = { autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: false } as const;
const line1 = (t: string) => t.replace(/\s+/g, ' ').trim();
/** An option as the paper's text keeps it: one line, no "|", no letter of its own in front. */
const optionText = (o: string) =>
  line1(o.replace(/\|/g, '∣'))
    .replace(/^\(?[A-Ha-h1-8][).:](?=\s)\s*/, '')
    .trim();
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The six kinds of question, by the short names teachers use, with the full name for screen readers. */
export const TYPES: { mode: QuestionMode; short: string }[] = [
  { mode: 'text', short: 'Writing' },
  { mode: 'maths', short: 'Maths' },
  { mode: 'diagram', short: 'Diagram' },
  { mode: 'mcq', short: 'MCQ' },
  { mode: 'msq', short: 'MSQ' },
  { mode: 'nat', short: 'NAT' },
];

/** The answer that still fits a question whose type changed: letters stay between MCQ and MSQ (one for MCQ). */
export function answerForType(answer: string, from: QuestionMode, to: QuestionMode): string {
  if (from === to) return answer;
  if (!isObjective(to) || from === 'nat' || to === 'nat') return '';
  const letters = answer.split(/[\s,]+/).filter(Boolean);
  return to === 'mcq' ? (letters.length === 1 ? letters[0] : '') : letters.join(', ');
}

interface Props {
  q: Question;
  /** The answer line as written, checked or not. */
  answer: string;
  open: boolean;
  first: boolean;
  last: boolean;
  /** Put the cursor in its question text when it opens. */
  focus: boolean;
  /** A question still to write comes after this one: Done goes on to it. */
  more: boolean;
  onEdit: (to: QuestionEdit) => void;
  onLang: (lang: Lang) => void;
  onMove: (by: -1 | 1) => void;
  onCopy: () => void;
  onDelete: () => void;
  onOpen: () => void;
  onDone: () => void;
  onFocused: () => void;
  /** The preview follows the card being worked on. */
  onSelect: () => void;
}

/**
 * One question of the paper, as a card: its number, its type, its marks, its language, its words,
 * and its options and right answer when it has them. Every change is written into the paper's text
 * at once, so the preview and the text under Advanced always show it.
 */
export function QuestionCard(p: Props) {
  const { q } = p;
  const shown = isBlank(q.text) ? '' : q.text;
  const [text, setText] = useState(shown);
  // A choice question with no options yet (one a pattern left to write) opens with four to fill in.
  const [options, setOptions] = useState<string[]>(q.options?.length ? q.options : hasOptions(q.mode) ? ['', '', '', ''] : []);
  const [marks, setMarks] = useState(String(q.marks));
  const [nat, setNat] = useState(p.answer);
  const words = useRef<HTMLTextAreaElement>(null);
  const optionRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [focusOption, setFocusOption] = useState<number | null>(null);

  // What the fields show follows the text when it changes from elsewhere (Advanced, voice, undo),
  // but not while the teacher's own typing is the same words with a space still to come.
  useEffect(() => {
    if (line1(text) !== shown) setText(shown);
  }, [shown]);
  useEffect(() => {
    const now = q.options ?? [];
    if (!same(options.map(optionText).filter(Boolean), now)) setOptions(now);
  }, [(q.options ?? []).join('\n')]);
  useEffect(() => {
    if (Number(marks) !== q.marks) setMarks(String(q.marks));
  }, [q.marks]);
  useEffect(() => {
    if (line1(nat) !== p.answer) setNat(p.answer);
  }, [p.answer]);
  useEffect(() => {
    if (!p.open || !p.focus) return;
    words.current?.focus();
    words.current?.scrollIntoView?.({ block: 'nearest' });
    p.onFocused();
  }, [p.open, p.focus]);
  useEffect(() => {
    if (focusOption === null) return;
    optionRefs.current[focusOption]?.focus();
    setFocusOption(null);
  }, [focusOption, options.length]);

  const current = (): QuestionEdit => ({ text, mode: q.mode, marks: q.marks, options, answer: p.answer });
  const edit = (patch: Partial<QuestionEdit>) => p.onEdit({ ...current(), ...patch });

  const setMode = (mode: QuestionMode) => {
    if (mode === q.mode) return;
    // A choice question starts with four options to fill in.
    const opts = hasOptions(mode) && !options.some((o) => optionText(o)) ? ['', '', '', ''] : options;
    setOptions(opts);
    edit({ mode, options: opts, answer: answerForType(p.answer, q.mode, mode) });
  };
  const step = (by: number) => {
    const n = Math.min(100, Math.max(1, q.marks + by));
    setMarks(String(n));
    if (n !== q.marks) edit({ marks: n });
  };
  const setOption = (i: number, v: string) => {
    const next = options.map((o, k) => (k === i ? v : o));
    setOptions(next);
    edit({ options: next });
  };
  const addOption = () => {
    if (options.length >= OPTION_LETTERS.length) return;
    setOptions([...options, '']);
    setFocusOption(options.length);
  };
  const removeOption = (i: number) => {
    const next = options.filter((_, k) => k !== i);
    setOptions(next);
    edit({ options: next, answer: keyWithout(p.answer, i) });
  };
  const letters = p.answer
    .toUpperCase()
    .split(/[\s,]+/)
    .filter(Boolean);
  const choose = (letter: string) => {
    if (q.mode === 'mcq') return edit({ answer: letters.includes(letter) ? '' : letter });
    const next = letters.includes(letter) ? letters.filter((l) => l !== letter) : [...letters, letter].sort();
    edit({ answer: next.join(', ') });
  };

  const title = `Question ${q.number}`;
  const summary = questionLine(q, p.answer.replace(/\s+/g, ''));
  const tools = (
    <div class="qc-tools" role="group" aria-label={`Question ${q.number}: move, copy or delete`}>
      <button
        type="button"
        class="icon-btn qc-tool"
        disabled={p.first}
        onClick={() => p.onMove(-1)}
        aria-label={`Move question ${q.number} up`}
        title="Move up"
        data-testid={`q-up-${q.number}`}
      >
        <Icon name="up" />
      </button>
      <button
        type="button"
        class="icon-btn qc-tool"
        disabled={p.last}
        onClick={() => p.onMove(1)}
        aria-label={`Move question ${q.number} down`}
        title="Move down"
        data-testid={`q-down-${q.number}`}
      >
        <Icon name="down" />
      </button>
      <button
        type="button"
        class="icon-btn qc-tool"
        onClick={p.onCopy}
        aria-label={`Duplicate question ${q.number}`}
        title="Duplicate"
        data-testid={`q-copy-${q.number}`}
      >
        <Icon name="copy" />
      </button>
      <button
        type="button"
        class="icon-btn qc-tool is-danger"
        onClick={p.onDelete}
        aria-label={`Delete question ${q.number}`}
        title="Delete"
        data-testid="question-delete"
      >
        <Icon name="trash" />
      </button>
    </div>
  );

  if (!p.open)
    return (
      <li class="qc is-folded" data-testid={`outline-q-${q.number}`} onFocusIn={p.onSelect}>
        <span class="qc-n" aria-hidden="true">
          {q.number}
        </span>
        <div class="qc-gist">
          {shown ? (
            <span lang={q.lang} class="qc-words">
              {shown}
            </span>
          ) : (
            <span class="qc-blank">Not written yet</span>
          )}
          <span class="qc-line">
            {summary}
            {q.negative ? ` · −${lossText(q.negative)} if wrong` : ''}
          </span>
        </div>
        <button class="btn quiet" onClick={p.onOpen} aria-label={`${shown ? 'Edit' : 'Write'} question ${q.number}`} data-testid={`edit-q-${q.number}`}>
          {shown ? 'Edit' : 'Write'}
        </button>
      </li>
    );

  const id = `qc-${q.number}`;
  return (
    <li class="qc is-open" data-testid={`outline-q-${q.number}`} onFocusIn={p.onSelect}>
      <form
        class="qc-form"
        aria-labelledby={`${id}-title`}
        onSubmit={(e) => {
          e.preventDefault();
          p.onDone();
        }}
        data-testid="question-form"
      >
        <header class="qc-head">
          <span class="qc-n" aria-hidden="true">
            {q.number}
          </span>
          <h3 id={`${id}-title`} class="qc-title">
            {title}
            <span class="qc-line">{summary}</span>
          </h3>
          {tools}
        </header>

        <fieldset class="qc-types" data-testid="question-mode">
          <legend>Type</legend>
          {TYPES.map((t) => (
            <label key={t.mode} class={`qc-type${q.mode === t.mode ? ' on' : ''}`} title={MODE_NAME[t.mode]}>
              <input
                type="radio"
                name={`${id}-type`}
                value={t.mode}
                checked={q.mode === t.mode}
                onChange={() => setMode(t.mode)}
                data-testid={`q-type-${t.mode}`}
              />
              <span aria-hidden="true">{t.short}</span>
              <span class="sr-only">{MODE_NAME[t.mode]}</span>
            </label>
          ))}
        </fieldset>

        <div class="qc-row">
          <div class="field qc-marks">
            <label for={`${id}-marks`}>Marks</label>
            <div class="qc-stepper">
              <button type="button" class="icon-btn" onClick={() => step(-1)} disabled={q.marks <= 1} aria-label={`One mark less for question ${q.number}`}>
                <Icon name="minus" />
              </button>
              <input
                id={`${id}-marks`}
                type="number"
                inputMode="numeric"
                min="1"
                max="100"
                value={marks}
                onInput={(e) => {
                  const v = e.currentTarget.value;
                  setMarks(v);
                  const n = Math.round(Number(v));
                  if (v.trim() && n >= 1 && n <= 100 && n !== q.marks) edit({ marks: n });
                }}
                onBlur={() => setMarks(String(q.marks))}
                data-testid="question-marks"
              />
              <button type="button" class="icon-btn" onClick={() => step(1)} disabled={q.marks >= 100} aria-label={`One mark more for question ${q.number}`}>
                <Icon name="plus" />
              </button>
            </div>
          </div>
          <label class="field qc-lang">
            Language
            <select value={q.lang} onChange={(e) => p.onLang(e.currentTarget.value as Lang)} data-testid="question-lang">
              {LANG_CODES.map((l) => (
                <option key={l} value={l}>
                  {LANGS[l].native === LANGS[l].name ? LANGS[l].name : `${LANGS[l].native} (${LANGS[l].name})`}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label class="field">
          Question
          <textarea
            ref={words}
            rows={2}
            lang={q.lang}
            value={text}
            placeholder={q.mode === 'maths' ? 'Solve x² + 2x − 15 = 0.' : hasOptions(q.mode) ? 'Which of these…' : 'Why is the sky blue?'}
            onInput={(e) => {
              setText(e.currentTarget.value);
              edit({ text: e.currentTarget.value });
            }}
            // The paper's text keeps a question on one line: Enter finishes it instead.
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            data-testid="question-words"
          />
        </label>

        {hasOptions(q.mode) && (
          <fieldset class="qc-options">
            <legend>{q.mode === 'msq' ? 'Options: tick every right one' : 'Options: tick the right one'}</legend>
            <ol data-testid="question-options">
              {options.map((o, i) => {
                const letter = OPTION_LETTERS[i];
                const right = letters.includes(letter);
                return (
                  <li key={i} class={`qc-option${right ? ' is-right' : ''}`}>
                    <span class="qc-letter" aria-hidden="true">
                      {letter}
                    </span>
                    <input
                      ref={(el) => {
                        optionRefs.current[i] = el;
                      }}
                      type="text"
                      lang={q.lang}
                      value={o}
                      aria-label={`Option ${letter}`}
                      onInput={(e) => setOption(i, e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (i === options.length - 1) addOption();
                          else setFocusOption(i + 1);
                        }
                      }}
                      data-testid={`question-option-${letter}`}
                    />
                    <label class="qc-right">
                      <input
                        type={q.mode === 'msq' ? 'checkbox' : 'radio'}
                        name={`${id}-right`}
                        checked={right}
                        disabled={!optionText(o)}
                        onClick={() => choose(letter)}
                        data-testid={`question-right-${letter}`}
                      />
                      <span>Right</span>
                      <span class="sr-only"> answer: option {letter}</span>
                    </label>
                    <button type="button" class="icon-btn qc-tool" onClick={() => removeOption(i)} aria-label={`Remove option ${letter}`} title="Remove">
                      <Icon name="minus" />
                    </button>
                  </li>
                );
              })}
            </ol>
            {options.length < OPTION_LETTERS.length && (
              <button type="button" class="btn quiet qc-add-option" onClick={addOption} data-testid="question-add-option">
                <Icon name="plus" /> Add option
              </button>
            )}
            <p class="field-hint" data-testid="question-answer">
              {letters.length ? `Right answer: ${letters.join(', ')}. Students never see it.` : 'No right answer ticked yet: it is marked by hand then.'}
            </p>
          </fieldset>
        )}
        {q.mode === 'nat' && (
          <label class="field">
            Right answer
            <input
              type="text"
              inputMode="decimal"
              {...noAssist}
              value={nat}
              placeholder="12.5, or 0.16 to 0.17"
              onInput={(e) => {
                setNat(e.currentTarget.value);
                edit({ answer: e.currentTarget.value });
              }}
              data-testid="question-answer"
            />
            <span class="field-hint">A number, or a range. Students never see it.</span>
          </label>
        )}

        <div class="qc-foot">
          <button class="btn primary" type="submit" data-testid="question-save">
            <Icon name="check" /> {p.more ? 'Done, write the next' : 'Done'}
          </button>
        </div>
      </form>
    </li>
  );
}
