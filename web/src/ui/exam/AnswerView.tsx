import katex from 'katex';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Answer, MathBlock, MathLine, Sentence } from '@shared/answers';
import type { Lang } from '@shared/langs';
import type { TextPos, TextRange } from '../../state/textedit';
import { textLang } from '../i18n';
import { DiagramView } from './DiagramView';
import { snapToLines } from './lines';

// Renders one answer: text in ink, uncertain words with a dotted amber underline,
// maths blocks through KaTeX, and the diagram. Shared by the exam screen and the answer sheet.

export function renderLatex(latex: string, display = true): string {
  return katex.renderToString(latex, { throwOnError: false, displayMode: display, output: 'htmlAndMathml', strict: 'ignore', trust: false });
}

// The first-run example, per mode. It disappears as soon as the answer has something in it.
/** Shown on every empty answer of its kind, so never a step of a question in a paper. */
export const FIRST_TIP = { text: '"the sky is blue full stop"', maths: '"y equals 3 x plus 4"', diagram: '"point A at C3"' } as const;
/** A first sentence to say in each language, with its spoken full stop. */
const FIRST_TEXT: Record<Lang, string> = {
  en: FIRST_TIP.text,
  hi: '"आकाश नीला है पूर्ण विराम"',
  mr: '"आकाश निळे आहे पूर्णविराम"',
  te: '"ఆకాశం నీలంగా ఉంది ఫుల్ స్టాప్"',
  gu: '"આકાશ વાદળી છે પૂર્ણવિરામ"',
  kn: '"ಆಕಾಶ ನೀಲಿಯಾಗಿದೆ ಪೂರ್ಣ ವಿರಾಮ"',
};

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

/** Words still being heard, drawn where they will be written. Hidden from screen readers. */
function Interim({ words }: { words: string }) {
  return (
    <span class="interim" aria-hidden="true" data-testid="interim">
      {words}
    </span>
  );
}

/** A sentence with the cursor, selection and numbered matches drawn inside it. */
function MarkedText({ s, marks, interim }: { s: Sentence; marks: EditMarks; interim?: string }) {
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
    if (caret === at) {
      // Words being heard go in at the cursor, where they will be written.
      if (interim) out.push(<span key={`i${at}`}>{at > 0 && !/\s$/.test(s.text.slice(0, at)) ? ' ' : ''}<Interim words={interim} /></span>);
      out.push(<span class="caret" key={`c${at}`} data-testid="cursor" />);
      // The cursor sits right after the words being heard, with a space before the rest.
      if (interim && at < s.text.length && !/^\s/.test(s.text.slice(at))) out.push(<span key={`s${at}`}> </span>);
    }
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

function SentenceView({
  s,
  n,
  fresh,
  onPlay,
  marks,
  interim,
  around,
}: {
  s: Sentence;
  n: number;
  fresh: boolean;
  onPlay?: (s: Sentence) => void;
  marks?: EditMarks;
  interim?: string;
  /** The answer's language: a sentence in another script gets its own lang. */
  around?: Lang;
}) {
  const unsure = new Set(s.uncertain.map(clean));
  const words = s.text.split(' ');
  const cls = `sentence${fresh ? ' fresh' : ''}${onPlay ? ' playable' : ''}`;
  if (marks)
    return (
      <span class={cls} data-sentence={s.id} lang={textLang(s.text, around)}>
        {marks.numbers && (
          <span class="snum" aria-label={`sentence ${n}`}>
            {n}
          </span>
        )}
        <MarkedText s={s} marks={marks} interim={marks.cursor?.sentenceId === s.id ? interim : undefined} />{' '}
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
    <span class={cls} data-sentence={s.id} lang={textLang(s.text, around)} {...props}>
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

/** One line of working still being heard, drawn like the line it will become. */
function MathPreviewLine({ line }: { line: MathLine }) {
  return line.parts ? (
    <p class="math-words math-interim" aria-hidden="true" data-testid="math-preview">
      {line.parts.map((p, i) =>
        p.t === 'text' ? <span key={i}>{`${i && !/^[,.;:!?)]/.test(p.text) ? ' ' : ''}${p.text}`}</span> : <span key={i} class="inline-math" dangerouslySetInnerHTML={{ __html: `${i ? ' ' : ''}${renderLatex(p.latex, false)}` }} />,
      )}
    </p>
  ) : (
    <div class="math-line math-interim" aria-hidden="true" data-testid="math-preview" dangerouslySetInnerHTML={{ __html: renderLatex(line.latex) }} />
  );
}

export function MathBlockView({ block, onPlay, preview }: { block: MathBlock; onPlay?: (ids: string[]) => void; preview?: { lineId: string | null; line: MathLine } | null }) {
  if (!block.lines.length) return null;
  const okLines = block.lines.filter((l) => l.ok);
  // Runs of pure maths line up on "=" like working on paper; lines with words read like a proof.
  // The line being continued by speech is drawn on its own, as it will be once the words are confirmed.
  const groups: { key: string; lines: typeof block.lines; kind: 'maths' | 'words' | 'error' | 'preview' }[] = [];
  for (const l of block.lines) {
    if (preview?.lineId === l.id) {
      groups.push({ key: `${l.id}-preview`, lines: [preview.line], kind: 'preview' });
      continue;
    }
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
        g.kind === 'preview' ? (
          <MathPreviewLine key={g.key} line={g.lines[0]} />
        ) : g.kind === 'maths' ? (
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
  mathPreview,
  lang,
}: {
  answer: Answer;
  /** The language being written: the first hint is said in it, and it is the answer's lang
   * attribute (so the script gets its own font). Left out on the sheet, where it is not known. */
  lang?: Lang;
  interim?: string;
  freshId?: string | null;
  onPlay?: (utteranceIds: string[]) => void;
  live?: boolean;
  diagramLive?: boolean;
  mode?: 'text' | 'maths' | 'diagram';
  /** Cursor, selection and numbered matches (exam screen, text mode). */
  marks?: EditMarks;
  /** Maths mode: the line of working the words being heard would make. */
  mathPreview?: { lineId: string | null; line: MathLine } | null;
}) {
  const say = lang ?? 'en';
  const empty = !answer.blocks.length;
  // Maths and diagrams are padded to whole lines after every change, and when they resize
  // (KaTeX fonts loading, the window, a new text size), so the text after them stays on the rules.
  const bodyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    snapToLines(body);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => snapToLines(body));
    for (const k of body.children) ro.observe(k);
    ro.observe(document.documentElement);
    return () => ro.disconnect();
  });
  let n = 0;
  const last = answer.blocks[answer.blocks.length - 1];
  // Where the words being heard are drawn: at the cursor if there is one; in text mode at the end
  // of the last paragraph, as the next words of the answer; otherwise on a line of their own.
  const atCursor = !!marks?.cursor;
  const inline = live && mode === 'text' && !atCursor && last?.kind === 'text' && last.paragraphs.length > 0;
  const mathInBlock = !!mathPreview?.lineId && answer.blocks.some((b) => b.kind === 'math' && b.lines.some((l) => l.id === mathPreview.lineId));
  const tail = (
    <>
      {interim && !atCursor && !(mode === 'maths' && mathPreview) ? (
        <>
          {inline ? ' ' : ''}
          <Interim words={interim} />
        </>
      ) : null}
      {!atCursor && <span class="caret" />}
    </>
  );
  return (
    <div class="answer-body" lang={lang} ref={bodyRef}>
      {empty && !interim && live && mode !== 'diagram' && (
        <p class="placeholder tip" data-testid="first-tip">
          Try: <b lang={mode === 'text' ? say : 'en'}>{mode === 'text' ? FIRST_TEXT[say] : FIRST_TIP[mode]}</b>
        </p>
      )}
      {answer.blocks.map((b) => {
        if (b.kind === 'text') {
          return (
            <div key={b.id} class="ans-text">
              {b.paragraphs.map((p, pi) => (
                <p key={p.id} class={[p.line && 'ans-line', p.point && 'ans-point'].filter(Boolean).join(' ') || undefined}>
                  {p.point ? <span class="point-num">{p.point}.</span> : null}
                  {p.sentences.map((s) => (
                    <SentenceView
                      key={s.id}
                      s={s}
                      n={++n}
                      fresh={s.id === freshId}
                      marks={marks}
                      interim={atCursor ? interim : undefined}
                      around={lang}
                      onPlay={onPlay ? () => onPlay(s.utteranceIds) : undefined}
                    />
                  ))}
                  {inline && b === last && pi === b.paragraphs.length - 1 ? tail : null}
                </p>
              ))}
            </div>
          );
        }
        if (b.kind === 'math') return <MathBlockView key={b.id} block={b} onPlay={onPlay} preview={mathInBlock ? mathPreview : null} />;
        return <DiagramView key={b.id} block={b} live={diagramLive} onPlay={onPlay} />;
      })}
      {live && mode === 'maths' && mathPreview && !mathInBlock && <MathPreviewLine line={mathPreview.line} />}
      {live && !inline && (
        <p aria-hidden="true" class="answer-tail">
          {tail}
        </p>
      )}
    </div>
  );
}
