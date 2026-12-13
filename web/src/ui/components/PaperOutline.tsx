import { useEffect, useRef, useState } from 'preact/hooks';
import { hasOptions, isObjective, OPTION_LETTERS, type Question, type QuestionMode } from '@shared/paper';
import { lossText, partsOf, readLoss } from '@shared/parts';
import { addPart, addQuestion, addSection, headings, removeQuestion, rulesFor, setHeading, setQuestion, shiftIds, type Heading } from '../../paper/parts-edit';
import type { ParseResult } from '../../paper/parse';
import { isBlank } from '../../paper/parts-parse';
import { MODE_NAME, questionLine } from '../../state/teacher';
import { Icon } from './Icon';
import './paper-outline.css';

const noAssist = { autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

interface Props {
  source: string;
  parsed: ParseResult;
  images: Record<string, string>;
  onChange: (source: string, images?: Record<string, string>) => void;
}

/**
 * The paper as the student will meet it, part by part, and the way to write it without knowing
 * the text format: Add part, Add section, Add question, and a form on every heading and question.
 */
export function PaperOutline({ source, parsed, images, onChange }: Props) {
  const { paper, key } = parsed;
  const [editing, setEditing] = useState<number | null>(null);
  const [heading, setHeadingOpen] = useState<number | null>(null);
  const heads = headings(source);
  const toWrite = paper.questions.filter((q) => isBlank(q.text));
  // A long paper opens at the section being written; a short one shows everything.
  const long = paper.questions.length > 25;

  function add(next: string) {
    onChange(next);
    const n = Math.max(0, ...[...next.matchAll(/^\s*Q(\d+)/gim)].map((m) => Number(m[1])));
    setHeadingOpen(null);
    setEditing(n);
  }

  let at = -1;
  const row = (q: Question) =>
    editing === q.number ? (
      <li key={q.id} class="po-q is-open">
        <QuestionForm
          key={q.number}
          q={q}
          answer={key[q.id] ?? ''}
          onCancel={() => setEditing(null)}
          onDelete={() => {
            setEditing(null);
            onChange(removeQuestion(source, q.number), shiftIds(images, q.number));
          }}
          onSave={(to, next) => {
            onChange(setQuestion(source, q.number, to, rulesFor(source, q.number)));
            setEditing(next ? (toWrite.find((x) => x.number > q.number)?.number ?? null) : null);
          }}
          more={toWrite.some((x) => x.number > q.number)}
        />
      </li>
    ) : (
      <li key={q.id} class="po-q" data-testid={`outline-q-${q.number}`}>
        <span class="po-n">{q.number}</span>
        <div class="po-body">
          {isBlank(q.text) ? <span class="po-blank">Not written yet</span> : <span lang={q.lang}>{q.text}</span>}
          <br />
          <span class="faint">
            {questionLine(q, key[q.id])}
            {q.negative ? ` · −${lossText(q.negative)} if wrong` : ''}
          </span>
          {q.options?.length ? (
            <span class="faint" lang={q.lang}>
              <br />
              {q.options.map((o, i) => `${OPTION_LETTERS[i]}) ${o}`).join('   ')}
            </span>
          ) : null}
        </div>
        <button class="btn quiet" onClick={() => setEditing(q.number)} aria-label={`${isBlank(q.text) ? 'Write' : 'Edit'} question ${q.number}`} data-testid={`edit-q-${q.number}`}>
          {isBlank(q.text) ? 'Write' : 'Edit'}
        </button>
      </li>
    );

  const head = (kind: 'part' | 'section', title: string, about: string) => {
    const nth = ++at;
    if (heading === nth && heads[nth])
      return (
        <HeadingForm
          key={nth}
          h={heads[nth]}
          // Its sections say what each question is worth.
          worth={!(kind === 'part' && heads[nth + 1]?.kind === 'section')}
          onCancel={() => setHeadingOpen(null)}
          onSave={(to) => {
            onChange(setHeading(source, nth, to));
            setHeadingOpen(null);
          }}
        />
      );
    const Tag = kind === 'part' ? 'h3' : 'h4';
    return (
      <div class={`po-head is-${kind}`} key={nth}>
        <Tag>{title}</Tag>
        <span class="small muted">{about}</span>
        <button class="btn quiet" onClick={() => setHeadingOpen(nth)} aria-label={`Edit ${title}`} data-testid={`edit-heading-${nth + 1}`}>
          Edit
        </button>
      </div>
    );
  };
  const qs = (ids: string[]) => paper.questions.filter((q) => ids.includes(q.id));

  return (
    <div class="paper-outline" data-testid="paper-preview">
      {partsOf(paper).map((p, i) => (
        <section key={i}>
          {p.title && head('part', p.title, about(p.sections.flatMap((s) => qs(s.questions))))}
          {p.sections.map((s, k) => {
            const list = qs(s.questions);
            if (!s.title) return <ol key={k}>{list.map(row)}</ol>;
            const top = head('section', s.title, about(list));
            return (
              <div key={k}>
                {top}
                <details open={!long || list.some((q) => q.number === (editing ?? toWrite[0]?.number))}>
                  <summary class="small">{list.length === 1 ? `Question ${list[0].number}` : list.length ? `Questions ${list[0].number} to ${list.at(-1)!.number}` : 'No questions'}</summary>
                  <ol>{list.map(row)}</ol>
                </details>
              </div>
            );
          })}
        </section>
      ))}
      <div class="row po-add" role="group" aria-label="Add to the paper">
        <button class="btn" onClick={() => add(addQuestion(source))} data-testid="add-question">
          <Icon name="plus" /> Add question
        </button>
        <button class="btn" onClick={() => add(addSection(source))} data-testid="add-section">
          <Icon name="plus" /> Add section
        </button>
        <button class="btn" onClick={() => add(addPart(source))} data-testid="add-part">
          <Icon name="plus" /> Add part
        </button>
      </div>
    </div>
  );
}

/** "20 questions, 80 marks, −1 if wrong". */
function about(qs: Question[]): string {
  const marks = qs.reduce((n, q) => n + q.marks, 0);
  const loss = qs[0]?.negative;
  return [
    `${qs.length} ${qs.length === 1 ? 'question' : 'questions'}`,
    `${marks} ${marks === 1 ? 'mark' : 'marks'}`,
    ...(loss && qs.every((q) => q.negative === loss) ? [`−${lossText(loss)} if wrong`] : []),
  ].join(', ');
}

/** A part's or a section's name, instructions, and what its questions are worth. */
function HeadingForm({ h, worth, onSave, onCancel }: { h: Heading; worth: boolean; onSave: (to: Omit<Heading, 'kind'>) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(h.title);
  const [marks, setMarks] = useState(h.marks ? String(h.marks) : '');
  const [loss, setLoss] = useState(h.negative ? lossText(h.negative) : '');
  const [instructions, setInstructions] = useState(h.instructions);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  const badLoss = loss.trim() !== '' && readLoss(loss) === null;
  return (
    <form
      class="po-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (badLoss) return;
        onSave({ title, instructions, mode: h.mode, marks: Number(marks) > 0 ? Math.round(Number(marks)) : undefined, negative: readLoss(loss) || undefined });
      }}
      data-testid="heading-form"
    >
      <label class="field">
        {h.kind === 'part' ? 'Part' : 'Section'}
        <input ref={first} type="text" {...noAssist} value={title} onInput={(e) => setTitle(e.currentTarget.value)} data-testid="heading-title" />
      </label>
      {worth && (
      <div class="po-pair">
        <label class="field">
          Marks for each question
          <input type="number" min="1" max="100" value={marks} onInput={(e) => setMarks(e.currentTarget.value)} data-testid="heading-marks" />
        </label>
        <label class="field">
          Marks lost for a wrong answer
          <input type="text" {...noAssist} value={loss} placeholder="none, 1 or 1/3" onInput={(e) => setLoss(e.currentTarget.value)} aria-invalid={badLoss} data-testid="heading-loss" />
        </label>
      </div>
      )}
      <label class="field">
        Instructions (optional)
        <input type="text" value={instructions} onInput={(e) => setInstructions(e.currentTarget.value)} data-testid="heading-instructions" />
      </label>
      <div class="row">
        <button class="btn primary" type="submit" disabled={badLoss} data-testid="heading-save">
          Save
        </button>
        <button class="btn" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** One question: its words, its type, its marks, and the options and answer when it has them. */
function QuestionForm({
  q,
  answer,
  onSave,
  onCancel,
  onDelete,
  more,
}: {
  q: Question;
  answer: string;
  onSave: (to: { text: string; mode: QuestionMode; marks: number; options: string[]; answer: string }, next: boolean) => void;
  onCancel: () => void;
  onDelete: () => void;
  more: boolean;
}) {
  const [text, setText] = useState(isBlank(q.text) ? '' : q.text);
  const [mode, setMode] = useState<QuestionMode>(q.mode);
  const [marks, setMarks] = useState(String(q.marks));
  const [options, setOptions] = useState((q.options ?? []).join('\n'));
  const [key, setKey] = useState(answer.replace(/,/g, ', '));
  const first = useRef<HTMLTextAreaElement>(null);
  useEffect(() => first.current?.focus(), []);
  const save = (next: boolean) => onSave({ text, mode, marks: Math.max(1, Math.round(Number(marks)) || 1), options: options.split('\n'), answer: key }, next);
  return (
    <form
      class="po-form"
      onSubmit={(e) => {
        e.preventDefault();
        save(more);
      }}
      data-testid="question-form"
    >
      <label class="field">
        Question {q.number}
        <textarea ref={first} rows={2} lang={q.lang} value={text} onInput={(e) => setText(e.currentTarget.value)} data-testid="question-words" />
      </label>
      <div class="po-pair">
        <label class="field">
          Answered by
          <select value={mode} onChange={(e) => setMode(e.currentTarget.value as QuestionMode)} data-testid="question-mode">
            {(Object.keys(MODE_NAME) as QuestionMode[]).map((m) => (
              <option key={m} value={m}>
                {MODE_NAME[m]}
              </option>
            ))}
          </select>
        </label>
        <label class="field">
          Marks
          <input type="number" min="1" max="100" value={marks} onInput={(e) => setMarks(e.currentTarget.value)} data-testid="question-marks" />
        </label>
      </div>
      {hasOptions(mode) && (
        <label class="field">
          Options, one on each line
          <textarea rows={4} lang={q.lang} value={options} onInput={(e) => setOptions(e.currentTarget.value)} data-testid="question-options" />
        </label>
      )}
      {isObjective(mode) && (
        <label class="field">
          Right answer (students never see it)
          <input type="text" {...noAssist} value={key} placeholder={mode === 'nat' ? '12.5, or 0.16 to 0.17' : mode === 'msq' ? 'A, C' : 'B'} onInput={(e) => setKey(e.currentTarget.value)} data-testid="question-answer" />
        </label>
      )}
      <div class="row">
        <button class="btn primary" type="submit" data-testid="question-save">
          {more ? 'Save and write the next' : 'Save'}
        </button>
        {more && (
          <button class="btn" type="button" onClick={() => save(false)}>
            Save
          </button>
        )}
        <button class="btn" type="button" onClick={onCancel}>
          Cancel
        </button>
        <span class="spacer" />
        <button class="btn danger" type="button" onClick={onDelete} data-testid="question-delete">
          Delete
        </button>
      </div>
    </form>
  );
}
