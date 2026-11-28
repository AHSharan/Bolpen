import katex from 'katex';
import type { Answer, MathBlock, Sentence } from '@shared/answers';
import type { TextPos, TextRange } from '../../state/textedit';
import { DiagramView } from './DiagramView';

// Renders one answer: text in ink, uncertain words with a dotted amber underline,
// maths blocks through KaTeX, and the diagram. Shared by the exam screen and the answer sheet.

export function renderLatex(latex: string, display = true): string {
  return katex.renderToString(latex, { throwOnError: false, displayMode: display, output: 'htmlAndMathml', strict: 'ignore', trust: false });
}

// The first-run example, per mode. It disappears as soon as the answer has something in it.
const FIRST_TIP = { text: '"the sky is blue full stop"', maths: '"x square plus 2 x minus 15 equals 0"', diagram: '"point A at C3"' } as const;

const clean = (w: string) => w.toLowerCase().replace(/[.,?!।;:“”"()]/g, '');

/** What the editing layer shows on top of the text: the cursor, the selection, numbered matches. */
export interface EditMarks {
  cursor: TextPos | null;
  selection: TextRange | null;
  choices: TextRange[];
  numbers: boolean;
}

/** Words of a piece of text, with unsure words underlined (only the word, not its punctuation). */
function Words({ text, unsure }: { text: string; unsure: Set<string> }) {
  return (
    <>
      {text.split(/(\s+)/).map((w, i) =>
        !w.trim() || !unsure.has(clean(w)) ? (
          w
        ) : (
          <span key={i}>
            {w.match(/^[“"(]*/)![0]}
            <span class="uncertain" title="Bolpen was not sure it heard this word correctly. Say 'check words' or 'correct' and the word.">
              {w.replace(/^[“"(]+/, '').replace(/[.,?!।;:”")]+$/, '')}
            </span>
            {w.match(/[.,?!।;:”")]*$/)![0]}
          </span>
        ),
      )}
    </>
  );
}

/** A sentence with the cursor, selection and numbered matches drawn inside it. */
function MarkedText({ s, marks }: { s: Sentence; marks: EditMarks }) {
  const unsure = new Set(s.uncertain.map(clean));
  const ranges = [
    ...(marks.selection?.sentenceId === s.id ? [{ ...marks.selection, cls: 'sel', n: 0 }] : []),
    ...marks.choices.map((r, i) => ({ ...r, cls: 'choice', n: i + 1 })).filter((r) => r.sentenceId === s.id),
  ];
  const caret = marks.cursor?.sentenceId === s.id ? marks.cursor.offset : null;
  const cuts = [...new Set([0, s.text.length, ...(caret === null ? [] : [caret]), ...ranges.flatMap((r) => [r.start, r.end])])].sort((x, y) => x - y);
  const out: preact.JSX.Element[] = [];
  for (let k = 0; k < cuts.length; k++) {
    const at = cuts[k];
    if (caret === at) out.push(<span class="caret" key={`c${at}`} data-testid="cursor" />);
    for (const r of ranges) if (r.start === at && r.n) out.push(<sup class="choice-n" key={`n${r.n}`}>{r.n}</sup>);
    const next = cuts[k + 1];
    if (next === undefined) break;
    const piece = s.text.slice(at, next);
    const inside = ranges.find((r) => r.start <= at && next <= r.end);
    out.push(
      inside ? (
        <mark class={inside.cls} key={`r${at}`} data-testid={inside.cls === 'sel' ? 'selection' : 'choice'}>
          <Words text={piece} unsure={unsure} />
        </mark>
      ) : (
        <Words key={`t${at}`} text={piece} unsure={unsure} />
      ),
    );
  }
  return <>{out}</>;
}

function SentenceView({ s, n, fresh, onPlay, marks }: { s: Sentence; n: number; fresh: boolean; onPlay?: (s: Sentence) => void; marks?: EditMarks }) {
  const unsure = new Set(s.uncertain.map(clean));
  const words = s.text.split(' ');
  const cls = `sentence${fresh ? ' fresh' : ''}${onPlay ? ' playable' : ''}`;
  if (marks)
    return (
      <span class={cls} data-sentence={s.id} lang={/[ऀ-ॿ]/.test(s.text) ? 'hi' : undefined}>
        {marks.numbers && (
          <span class="snum" aria-label={`sentence ${n}`}>
            {n}
          </span>
        )}
        <MarkedText s={s} marks={marks} />{' '}
      </span>
    );
  const props = onPlay
    ? {
        role: 'button' as const,
        tabIndex: 0,
        title: 'Play the student saying this',
        onClick: () => onPlay(s),
        onKeyDown: (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPlay(s)),
      }
    : {};
  return (
    <span class={cls} data-sentence={s.id} lang={/[ऀ-ॿ]/.test(s.text) ? 'hi' : undefined} {...props}>
      {words.map((w, i) => (
        <>
          {i > 0 ? ' ' : ''}
          {unsure.has(clean(w)) ? (
            // Underline only the word, not the punctuation around it.
            <>
              {w.match(/^[“"(]*/)![0]}
              <span class="uncertain" title="Bolpen was not sure it heard this word correctly. Say 'check words' to confirm it.">
                {w.replace(/^[“"(]+/, '').replace(/[.,?!।;:”")]+$/, '')}
              </span>
              {w.match(/[.,?!।;:”")]*$/)![0]}
            </>
          ) : (
            w
          )}
        </>
      ))}{' '}
    </span>
  );
}

export function MathBlockView({ block, onPlay }: { block: MathBlock; onPlay?: (ids: string[]) => void }) {
  if (!block.lines.length) return null;
  const okLines = block.lines.filter((l) => l.ok);
  // Runs of pure maths line up on "=" like working on paper; lines with words read like a proof.
  const groups: { key: string; lines: typeof block.lines; kind: 'maths' | 'words' | 'error' }[] = [];
  for (const l of block.lines) {
    const kind = !l.ok ? 'error' : l.parts ? 'words' : 'maths';
    const last = groups[groups.length - 1];
    if (last && last.kind === kind && kind === 'maths') last.lines.push(l);
    else groups.push({ key: l.id, lines: [l], kind });
  }
  const aligned = (lines: typeof block.lines) =>
    lines.length === 1 ? lines[0].latex : `\\begin{aligned}${lines.map((l) => (l.latex.includes('=') ? l.latex.replace('=', '&=') : `&${l.latex}`)).join('\\\\')}\\end{aligned}`;
  return (
    <div class="mathblock" data-testid="math-block">
      {groups.map((g) =>
        g.kind === 'maths' ? (
          <div class="math-line" key={g.key} dangerouslySetInnerHTML={{ __html: renderLatex(aligned(g.lines)) }} />
        ) : g.kind === 'words' ? (
          <p class="math-words" key={g.key} data-testid="math-words">
            {g.lines[0].parts!.map((p, i) =>
              p.t === 'text' ? <span key={i}>{`${i && !/^[,.;:!?)]/.test(p.text) ? ' ' : ''}${p.text}`}</span> : <span key={i} class="inline-math" dangerouslySetInnerHTML={{ __html: `${i ? ' ' : ''}${renderLatex(p.latex, false)}` }} />,
            )}
          </p>
        ) : (
          <div class="math-error" key={g.key}>
            <span class="words">{g.lines[0].words}</span>
            <br />I couldn't build an equation from that. Try "end root", or say "scratch that".
          </div>
        ),
      )}
      {onPlay && okLines.length > 0 && (
        <div class="row no-print" style={{ gap: '6px' }}>
          {okLines.map((l, i) => (
            <button key={l.id} class="link-btn" onClick={() => onPlay(l.utteranceIds)} title={l.spoken}>
              Play step {i + 1}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AnswerView({
  answer,
  interim,
  freshId,
  onPlay,
  live = false,
  diagramLive = false,
  mode = 'text',
  marks,
}: {
  answer: Answer;
  interim?: string;
  freshId?: string | null;
  onPlay?: (utteranceIds: string[]) => void;
  live?: boolean;
  diagramLive?: boolean;
  mode?: 'text' | 'maths' | 'diagram';
  /** Cursor, selection and numbered matches (exam screen, text mode). */
  marks?: EditMarks;
}) {
  const empty = !answer.blocks.length;
  let n = 0;
  return (
    <div class="answer-body">
      {empty && !interim && live && mode !== 'diagram' && (
        <p class="placeholder tip" data-testid="first-tip">
          Start speaking. Your words appear here exactly as you say them. Try: <b>{FIRST_TIP[mode]}</b>
        </p>
      )}
      {answer.blocks.map((b) => {
        if (b.kind === 'text') {
          return (
            <div key={b.id}>
              {b.paragraphs.map((p) => (
                <p key={p.id} style={p.line ? { marginTop: '-0.5em' } : undefined}>
                  {p.sentences.map((s) => (
                    <SentenceView key={s.id} s={s} n={++n} fresh={s.id === freshId} marks={marks} onPlay={onPlay ? () => onPlay(s.utteranceIds) : undefined} />
                  ))}
                </p>
              ))}
            </div>
          );
        }
        if (b.kind === 'math') return <MathBlockView key={b.id} block={b} onPlay={onPlay} />;
        return <DiagramView key={b.id} block={b} live={diagramLive} onPlay={onPlay} />;
      })}
      {live && (
        <p aria-hidden="true">
          {interim ? <span class="interim">{interim}</span> : null}
          {!marks?.cursor && <span class="caret" />}
        </p>
      )}
    </div>
  );
}
