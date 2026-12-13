import { useEffect, useRef, useState } from 'preact/hooks';
import type { Question } from '@shared/paper';
import { lossText, partsOf, readLoss } from '@shared/parts';
import { afterCopy, afterDelete, afterMove, answerLine, duplicateQuestion, moveQuestion, renumberIds, setLang, type Renumber } from '../../paper/builder-edit';
import { addPart, addQuestion, addSection, headings, removeQuestion, rulesFor, setHeading, setQuestion, shiftIds, type Heading } from '../../paper/parts-edit';
import type { ParseResult } from '../../paper/parse';
import { isBlank } from '../../paper/parts-parse';
import { Icon } from './Icon';
import { QuestionCard } from './QuestionCard';
import './paper-outline.css';

const noAssist = { autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

interface Props {
  source: string;
  parsed: ParseResult;
  images: Record<string, string>;
  onChange: (source: string, images?: Record<string, string>) => void;
  /** The question being worked on, for the preview to show. */
  onSelect?: (number: number) => void;
}

/** A paper this long opens with its cards folded, one opened at a time; a shorter one shows them all open. */
const ALL_OPEN = 12;

/**
 * The paper as cards, part by part: a card for each question (its type, marks, language, words,
 * options and right answer), and the headings of its parts and sections. Add question, Add section
 * and Add part grow it; each card moves up or down, duplicates or goes. Everything is written into
 * the paper's text as it changes, so the text, the cards and the preview never disagree.
 */
export function PaperOutline({ source, parsed, images, onChange, onSelect }: Props) {
  const { paper } = parsed;
  // Short papers: every card open but those folded with Done. Long ones: only the card opened.
  const [opened, setOpened] = useState<number[]>([]);
  const [folded, setFolded] = useState<number[]>([]);
  const [focus, setFocus] = useState<number | null>(null);
  const [heading, setHeadingOpen] = useState<number | null>(null);
  const [undo, setUndo] = useState<{ source: string; images: Record<string, string>; said: string } | null>(null);
  const heads = headings(source);
  const toWrite = paper.questions.filter((q) => isBlank(q.text));
  const short = paper.questions.length <= ALL_OPEN;
  const long = paper.questions.length > 25;
  const last = paper.questions.at(-1)?.number ?? 0;
  const firstN = paper.questions[0]?.number ?? 0;
  const isOpen = (n: number) => opened.includes(n) || (short && !folded.includes(n));

  function open(n: number) {
    setOpened((o) => (short ? [...o.filter((x) => x !== n), n] : [n]));
    setFolded((f) => f.filter((x) => x !== n));
    setFocus(n);
    setHeadingOpen(null);
    onSelect?.(n);
  }
  function fold(n: number) {
    setOpened((o) => o.filter((x) => x !== n));
    if (short) setFolded((f) => [...f.filter((x) => x !== n), n]);
  }
  /** Card states follow their questions when the numbers change. */
  function renumbered(to: Renumber) {
    const map = (ns: number[]) => ns.map(to).filter((n): n is number => n !== null);
    setOpened(map);
    setFolded(map);
  }

  function add(next: string) {
    onChange(next);
    setUndo(null);
    const n = Math.max(0, ...[...next.matchAll(/^\s*Q(\d+)/gim)].map((m) => Number(m[1])));
    if (n) open(n);
  }

  let at = -1;
  const row = (q: Question) => (
    <QuestionCard
      key={q.id}
      q={q}
      answer={answerLine(source, q.number)}
      open={isOpen(q.number)}
      first={q.number === firstN}
      last={q.number === last}
      focus={focus === q.number}
      more={toWrite.some((x) => x.number > q.number)}
      onFocused={() => setFocus(null)}
      onSelect={() => onSelect?.(q.number)}
      onOpen={() => open(q.number)}
      onDone={() => {
        fold(q.number);
        const next = toWrite.find((x) => x.number > q.number);
        if (next) open(next.number);
      }}
      onEdit={(to) => onChange(setQuestion(source, q.number, to, rulesFor(source, q.number)))}
      onLang={(lang) => onChange(setLang(source, q.number, lang))}
      onMove={(by) => {
        onChange(moveQuestion(source, q.number, by), renumberIds(images, afterMove(q.number, by)));
        renumbered(afterMove(q.number, by));
        setFocus(null);
        onSelect?.(q.number + by);
        // The moved card keeps the keyboard: its button is in the same place on the card.
        requestAnimationFrame(() =>
          document.querySelector<HTMLButtonElement>(`[data-testid="q-${by < 0 ? 'up' : 'down'}-${q.number + by}"]:not(:disabled)`)?.focus(),
        );
      }}
      onCopy={() => {
        onChange(duplicateQuestion(source, q.number), renumberIds(images, afterCopy(q.number), q.number));
        renumbered(afterCopy(q.number));
        open(q.number + 1);
      }}
      onDelete={() => {
        setUndo({ source, images, said: `Question ${q.number} deleted.` });
        onChange(removeQuestion(source, q.number), shiftIds(images, q.number));
        renumbered(afterDelete(q.number));
      }}
    />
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
  const working = opened.at(-1) ?? toWrite[0]?.number;

  return (
    <div class="paper-outline" data-testid="paper-cards">
      {paper.questions.length === 0 && (
        <p class="po-empty" data-testid="paper-empty">
          No questions yet. Add the first one here, start from a pattern above, or speak the paper.
        </p>
      )}
      {paper.questions.length > 0 &&
        partsOf(paper).map((p, i) => (
          <section key={i}>
            {p.title && head('part', p.title, about(p.sections.flatMap((s) => qs(s.questions))))}
            {p.sections.map((s, k) => {
              const list = qs(s.questions);
              if (!s.title) return <ol key={k}>{list.map(row)}</ol>;
              const top = head('section', s.title, about(list));
              return (
                <div key={k}>
                  {top}
                  <details open={!long || list.some((q) => q.number === working || isOpen(q.number))}>
                    <summary class="small">
                      {list.length === 1
                        ? `Question ${list[0].number}`
                        : list.length
                          ? `Questions ${list[0].number} to ${list.at(-1)!.number}`
                          : 'No questions'}
                    </summary>
                    <ol>{list.map(row)}</ol>
                  </details>
                </div>
              );
            })}
          </section>
        ))}
      {undo && (
        <p class="notice po-undo" role="status" data-testid="question-undo">
          {undo.said}
          <button
            class="btn quiet"
            onClick={() => {
              onChange(undo.source, undo.images);
              setUndo(null);
            }}
            data-testid="question-undo-btn"
          >
            Undo
          </button>
        </p>
      )}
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
            <input
              type="text"
              {...noAssist}
              value={loss}
              placeholder="none, 1 or 1/3"
              onInput={(e) => setLoss(e.currentTarget.value)}
              aria-invalid={badLoss}
              data-testid="heading-loss"
            />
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
