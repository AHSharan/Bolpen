import katex from 'katex';
import type { Answer, MathBlock, Sentence } from '@shared/answers';
import { DiagramView } from './DiagramView';

// Renders one answer: text in ink, uncertain words with a dotted amber underline,
// maths blocks through KaTeX, and the diagram. Shared by the exam screen and the answer sheet.

export function renderLatex(latex: string, display = true): string {
  return katex.renderToString(latex, { throwOnError: false, displayMode: display, output: 'htmlAndMathml', strict: 'ignore', trust: false });
}

const clean = (w: string) => w.toLowerCase().replace(/[.,?!।;:“”"()]/g, '');

function SentenceView({ s, fresh, onPlay }: { s: Sentence; fresh: boolean; onPlay?: (s: Sentence) => void }) {
  const unsure = new Set(s.uncertain.map(clean));
  const words = s.text.split(' ');
  const cls = `sentence${fresh ? ' fresh' : ''}${onPlay ? ' playable' : ''}`;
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
            <span class="uncertain" title="Bolpen was not sure it heard this word correctly. Say 'check words' to confirm it.">
              {w}
            </span>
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
  // Steps line up on "=" in an aligned block, like working on paper.
  const aligned = okLines.length
    ? `\\begin{aligned}${okLines.map((l) => (l.latex.includes('=') ? l.latex.replace('=', '&=') : `&${l.latex}`)).join('\\\\')}\\end{aligned}`
    : '';
  return (
    <div class="mathblock" data-testid="math-block">
      {aligned && <div class="math-line" dangerouslySetInnerHTML={{ __html: renderLatex(aligned) }} />}
      {block.lines
        .filter((l) => !l.ok)
        .map((l) => (
          <div class="math-error" key={l.id}>
            <span class="words">{l.words}</span>
            <br />I couldn't build an equation from that. Try "end root", or say "scratch that".
          </div>
        ))}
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
}: {
  answer: Answer;
  interim?: string;
  freshId?: string | null;
  onPlay?: (utteranceIds: string[]) => void;
  live?: boolean;
  diagramLive?: boolean;
}) {
  const empty = !answer.blocks.length;
  return (
    <div class="answer-body">
      {empty && !interim && live && <p class="placeholder">Start speaking. Your words appear here exactly as you say them.</p>}
      {answer.blocks.map((b) => {
        if (b.kind === 'text') {
          return (
            <div key={b.id}>
              {b.paragraphs.map((p) => (
                <p key={p.id} style={p.line ? { marginTop: '-0.5em' } : undefined}>
                  {p.sentences.map((s) => (
                    <SentenceView key={s.id} s={s} fresh={s.id === freshId} onPlay={onPlay ? () => onPlay(s.utteranceIds) : undefined} />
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
          <span class="caret" />
        </p>
      )}
    </div>
  );
}
