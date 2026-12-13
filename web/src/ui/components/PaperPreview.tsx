import { hasOptions, isObjective, OPTION_LETTERS } from '@shared/paper';
import { LANGS } from '@shared/langs';
import { headingsBefore, lossText } from '@shared/parts';
import type { ParseResult } from '../../paper/parse';
import { isBlank } from '../../paper/parts-parse';
import { stringsFor } from '../i18n';
import { Icon } from './Icon';
import '../exam/parts.css';
import './paper-preview.css';

interface Props {
  parsed: ParseResult;
  images: Record<string, string>;
  /** The paper's name as it will be saved. */
  title: string;
  /** The question to show: the card being worked on. */
  number: number | null;
  onPick: (number: number) => void;
}

/**
 * The question being written, as the student will meet it in the exam: the paper's headings, the
 * line "Q1 · 3 marks · Text · English", the question in the paper's type, its picture, its options,
 * and the ruled lines or the box the answer goes in. Nothing here can be answered.
 */
export function PaperPreview({ parsed, images, title, number, onPick }: Props) {
  const { paper } = parsed;
  const qs = paper.questions;
  const at = Math.max(
    0,
    qs.findIndex((q) => q.number === number),
  );
  const q = qs[at];
  const tr = stringsFor('en');
  const total = qs.reduce((n, x) => n + x.marks, 0);

  return (
    <aside class="pv" aria-label="Preview: the question as the student sees it" data-testid="paper-preview">
      <div class="pv-bar">
        <h2 class="pv-cap">What the student sees</h2>
        {qs.length > 1 && (
          <div class="pv-nav">
            <button
              type="button"
              class="icon-btn"
              disabled={at === 0}
              onClick={() => onPick(qs[at - 1].number)}
              aria-label="Preview the question before"
              data-testid="preview-prev"
            >
              <Icon name="up" />
            </button>
            <span class="pv-count" aria-live="polite" data-testid="preview-count">
              {at + 1} of {qs.length}
            </span>
            <button
              type="button"
              class="icon-btn"
              disabled={at === qs.length - 1}
              onClick={() => onPick(qs[at + 1].number)}
              aria-label="Preview the next question"
              data-testid="preview-next"
            >
              <Icon name="down" />
            </button>
          </div>
        )}
      </div>
      <div class="pv-desk">
        <p class="pv-title">
          <b>{title.trim() || paper.title}</b>
          <span>
            {qs.length} {qs.length === 1 ? 'question' : 'questions'} · {tr.marks(total)}
          </span>
        </p>
        {!q ? (
          <p class="pv-none">The first question shows here as you write it.</p>
        ) : (
          <>
            {headingsBefore(paper, q.id).map((h) => (
              <div key={h.kind} class={`pv-head is-${h.kind}`} data-testid={`preview-${h.kind}`}>
                {h.title && (h.kind === 'part' ? <h3>{h.title}</h3> : <h4>{h.title}</h4>)}
                {h.instructions && <p class="section-note">{h.instructions}</p>}
              </div>
            ))}
            <article class={`paper pv-paper${q.mode === 'diagram' ? ' is-diagram' : ''}`} data-testid="preview-question">
              <header class="paper-head">
                <div class="paper-q" style={{ flex: 1 }}>
                  <p class="qline pv-qline">
                    <b>{tr.questionShort(q.number)}</b> · {tr.marks(q.marks)}
                    {q.negative ? ` (${tr.ifWrong(lossText(q.negative))})` : ''} · <span>{tr.modeName[q.mode]}</span> ·{' '}
                    <span lang={q.lang}>{LANGS[q.lang].native}</span>
                  </p>
                  <div class={`qtext${isBlank(q.text) ? ' pv-blank' : ''}`} lang={q.lang} data-testid="preview-text">
                    {isBlank(q.text) ? 'The question goes here.' : q.text}
                  </div>
                  {images[q.id] && <img class="qimage" src={images[q.id]} alt={q.describe ?? tr.questionImage(q.number)} />}
                  {hasOptions(q.mode) && (
                    <ol
                      class={`mcq${q.mode === 'msq' ? ' msq' : ''}`}
                      aria-label={q.mode === 'msq' ? tr.optionsMsq : tr.optionsMcq}
                      data-testid="preview-options"
                    >
                      {(q.options?.length ? q.options : ['', '']).map((o, i) => (
                        <li key={i}>
                          <span class="mcq-option pv-option">
                            <span class="mcq-letter">{OPTION_LETTERS[i]}</span>
                            <span lang={q.lang} class={o ? '' : 'pv-blank'}>
                              {o || 'Option to write'}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {q.mode === 'nat' && (
                    <p class="pv-nat">
                      <span>{tr.answer}</span>
                      <span class="pv-nat-box" aria-hidden="true" />
                    </p>
                  )}
                </div>
                <span class="icon-btn pv-speaker" aria-hidden="true" title={tr.readQuestionAloud}>
                  <Icon name="speaker" />
                </span>
              </header>
              {!isObjective(q.mode) && (
                <section class="answer pv-answer" data-area="answer" aria-label={tr.answerFor(q.number)}>
                  <div class="answer-body">
                    <p class="placeholder">
                      {q.mode === 'diagram' ? 'The student draws here, by voice.' : 'The student’s answer is written here, in blue ink.'}
                    </p>
                  </div>
                </section>
              )}
            </article>
          </>
        )}
      </div>
    </aside>
  );
}
