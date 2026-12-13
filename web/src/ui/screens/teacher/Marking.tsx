import { useEffect, useRef, useState } from 'preact/hooks';
import { verifyBundle, type Bundle } from '@shared/bundle';
import { hasOptions, isObjective, OPTION_LETTERS, type Question } from '@shared/paper';
import { api } from '../../../api';
import { navigate } from '../../../router';
import { whenText } from '../../../state/centre';
import {
  firstQuestion,
  hasComment,
  keyMark,
  markFromKey,
  markingApi,
  nextToMark,
  questionState,
  QUICK_COMMENTS,
  runningTotal,
  saidFor,
  toggleComment,
  type MarkingInfo,
  type QuestionState,
} from '../../../state/marking';
import { markText, resultsFor, statusOf, type TeacherSheet } from '../../../state/results';
import { useVoiceNav } from '../../../state/voice-nav';
import { playUtterances } from '../../../trust/playback';
import { Icon } from '../../components/Icon';
import { PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { AnswerView } from '../../exam/AnswerView';
import { problem } from '../../useLoad';
import '../../exam/cbt.css';
import './teacher.css';
import './results.css';
import './marking.css';

const STATE_TEXT: Record<QuestionState, string> = { auto: 'marked by the key', marked: 'marked', 'to-mark': 'to mark', blank: 'left blank' };
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** Marking one answer sheet: a question at a time, the answer beside big mark buttons, then the next. */
export function Marking({ id }: { id: string }) {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [info, setInfo] = useState<MarkingInfo | null>(null);
  const [unchanged, setUnchanged] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qid, setQid] = useState('');
  const [mark, setMark] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    let alive = true;
    setBundle(null);
    setInfo(null);
    setError(null);
    (async () => {
      try {
        const [b, m] = await Promise.all([api.submission(id) as Promise<Bundle>, markingApi.load(id)]);
        if (!alive) return;
        setBundle(b);
        setInfo(m);
        setQid(firstQuestion(b.paper, b.answers, m, location.hash.slice(1)) ?? '');
        const trusted = await api.centreKey().then(
          (k) => k.publicKeyHex,
          () => null,
        );
        verifyBundle(b, trusted).then(
          (r) => alive && setUnchanged(r.ok),
          () => alive && setUnchanged(false),
        );
      } catch (e) {
        if (alive) setError(problem(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  const q = bundle?.paper.questions.find((x) => x.id === qid);
  const teacherMarks = !!q && !!info?.teacherMarks.includes(q.id);
  // Each question opens with its saved mark and comment.
  useEffect(() => {
    if (!q || !info) return;
    setMark(typeof info.marks[q.id] === 'number' ? info.marks[q.id] : null);
    setComment(info.comments[q.id] ?? '');
    setNote('');
    if (location.hash.slice(1) !== q.id) history.replaceState(history.state, '', `#${q.id}`);
  }, [q?.id, !!info]);

  const go = (to: string) => {
    setQid(to);
    panel.current?.querySelector<HTMLElement>('.mark-buttons button, .mark-next')?.focus();
  };

  /** Saves this question's mark, then opens the next answer to mark, or the next sheet to mark. */
  const saveAndNext = async () => {
    if (!bundle || !info || !q || saving) return;
    if (teacherMarks && mark === null) return setNote('Choose a mark first.');
    setSaving(true);
    try {
      let now = info;
      if (teacherMarks && (mark !== info.marks[q.id] || comment.trim() !== (info.comments[q.id] ?? ''))) {
        const saved = await markingApi.save(id, q.id, { mark, comment: comment.trim() || null });
        now = { ...info, ...saved };
        setInfo(now);
      }
      const next = nextToMark(bundle.paper, bundle.answers, now, q.id);
      if (next) return go(next);
      // This sheet is done: the next sheet of the same exam with answers to mark.
      const examId = bundle.events[0]?.data?.centreExam;
      const sheets = (await api.sheets().catch(() => [])) as TeacherSheet[];
      const other = sheets.find((s) => s.id !== id && s.examId === examId && statusOf(s) === 'To mark');
      if (other) navigate(`/teacher/results/${other.id}/mark`);
      else navigate(typeof examId === 'string' ? resultsFor(examId) : '/teacher/results');
    } catch (e) {
      setNote(problem(e));
    } finally {
      setSaving(false);
    }
  };

  // Keys 0 to 9 give a mark, Enter saves and goes on (not while typing a comment).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || !q) return;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT')) return;
      const n = teacherMarks ? markFromKey(e.key, q.marks) : null;
      if (n !== null) {
        e.preventDefault();
        setMark(n);
        setNote('');
      } else if (e.key === 'Enter' && !(t && t.tagName === 'BUTTON')) {
        e.preventDefault();
        void saveAndNext();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const qs = bundle?.paper.questions ?? [];
  const at = qs.findIndex((x) => x.id === qid);
  const total =
    bundle && info
      ? runningTotal(bundle.paper, bundle.answers, { ...info, marks: teacherMarks && mark !== null && q ? { ...info.marks, [q.id]: mark } : info.marks })
      : null;
  const back = () => {
    const examId = bundle?.events[0]?.data?.centreExam;
    navigate(typeof examId === 'string' ? resultsFor(examId) : '/teacher/results');
  };

  useVoiceNav(
    [
      { say: ['back to results', 'results', 'go back'], hint: 'Back to results', run: back },
      { say: ['save and next', 'save and go to next', 'save', 'next'], hint: 'Save and go to next', run: () => void saveAndNext() },
      ...(at > 0 ? [{ say: ['previous question', 'previous', 'go back one'], hint: 'Previous question', run: () => go(qs[at - 1].id) }] : []),
      ...(at >= 0 && at < qs.length - 1 ? [{ say: ['next question', 'skip'], hint: 'Next question', run: () => go(qs[at + 1].id) }] : []),
      ...(q && teacherMarks
        ? Array.from({ length: q.marks + 1 }, (_, n) => ({
            say: [`give ${n}`, `${n} marks`, `${n} mark`, `give ${NUMBER_WORDS[n] ?? n}`, `${NUMBER_WORDS[n] ?? n} marks`, `${NUMBER_WORDS[n] ?? n} mark`],
            hint: n === 0 ? 'Give 0 … ' + q.marks : undefined,
            run: () => setMark(n),
          }))
        : []),
      ...spaceCommands('teacher'),
    ],
    [qid, at, teacherMarks, mark, comment, info],
  );

  const play = (ids: string[]) => bundle && void playUtterances(bundle, ids, 'server');

  return (
    <SpaceShell role="teacher" wide>
      <PageHead
        title={bundle ? `Marking: ${bundle.header.candidate.name}` : 'Marking'}
        sub={
          bundle &&
          `${bundle.paper.title} · Roll ${bundle.header.candidate.roll}${bundle.submission ? ` · handed in ${whenText(bundle.submission.submittedAt)}` : ''}`
        }
      >
        <button class="btn" onClick={back} data-testid="back-to-results">
          Back to results
        </button>
        <button class="btn" onClick={() => navigate(`/teacher/results/${id}`)} data-testid="marking-sheet">
          <Icon name="file" /> Whole sheet
        </button>
      </PageHead>
      {error && (
        <p class="notice error" role="alert">
          {error}
        </p>
      )}
      {!bundle && !error && <p class="muted">Loading the answer sheet…</p>}
      {bundle && info && q && total && (
        <>
          <nav class="mark-strip" aria-label="Questions" data-testid="mark-strip">
            <ol>
              {qs.map((x) => {
                const s = questionState(x, bundle.answers[x.id], info);
                const given = s === 'auto' ? keyMark(x, bundle.answers[x.id], info.key) : info.marks[x.id];
                return (
                  <li key={x.id}>
                    <button
                      class={`mark-q ${s}`}
                      aria-current={x.id === qid ? 'step' : undefined}
                      // Its name starts with what it shows (Q2), so speech input finds it too.
                      aria-label={`Q${x.number}, ${STATE_TEXT[s]}${typeof given === 'number' ? `, ${markText(given)} of ${x.marks}` : ''}`}
                      onClick={() => go(x.id)}
                      data-testid={`mark-q-${x.id}`}
                    >
                      <span class="mark-q-n">Q{x.number}</span>
                      <span class="mark-q-v" aria-hidden="true">
                        {typeof given === 'number' ? `${markText(given)}/${x.marks}` : s === 'blank' ? '–' : '•'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p class="mark-legend small muted" aria-hidden="true">
              <span class="mark-key auto">key</span> marked by the key · <span class="mark-key to-mark">•</span> to mark · <span class="mark-key blank">–</span>{' '}
              left blank
            </p>
          </nav>

          <div class="mark-layout">
            <section class="mark-answer" aria-labelledby="mark-q-h">
              <h2 id="mark-q-h">
                Question {q.number}{' '}
                <span class="muted small">
                  [{q.marks} {q.marks === 1 ? 'mark' : 'marks'}]
                </span>
              </h2>
              <p class="q-text" lang={q.lang}>
                {q.text}
              </p>
              <Answer q={q} bundle={bundle} info={info} onPlay={play} />
              <Said bundle={bundle} q={q} onPlay={play} />
            </section>

            <aside class="mark-panel" ref={panel} aria-label={`Marks for question ${q.number}`} data-testid="mark-panel">
              {unchanged !== null && (
                <p class={`sheet-check ${unchanged ? 'ok' : 'bad'}`} data-testid="sheet-unchanged">
                  <Icon name={unchanged ? 'check' : 'flag'} />
                  {unchanged ? 'Sheet not changed' : 'Sheet changed since it was handed in'}
                </p>
              )}
              {teacherMarks ? (
                <>
                  <fieldset class="mark-buttons" data-testid="mark-buttons">
                    <legend>Mark</legend>
                    <div>
                      {Array.from({ length: q.marks + 1 }, (_, n) => (
                        <button
                          key={n}
                          class="mark-btn"
                          aria-pressed={mark === n}
                          onClick={() => {
                            setMark(n);
                            setNote('');
                          }}
                          data-testid={`mark-${n}`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <p class="small muted">{q.marks <= 9 ? `Keys 0 to ${q.marks}, then Enter.` : 'Keys 0 to 9, then Enter.'}</p>
                  </fieldset>
                  <section class="mark-guide" aria-labelledby="mark-guide-h" data-testid="mark-guide">
                    <h3 id="mark-guide-h">Marking guide</h3>
                    {info.guide[q.id] ? (
                      <p lang={q.lang}>{info.guide[q.id]}</p>
                    ) : (
                      <p class="muted small">This paper has no guide for this question. A "guide:" line under the question in the paper adds one.</p>
                    )}
                  </section>
                  <div class="mark-comments">
                    <label for="mark-comment">Comment for the student</label>
                    <div class="mark-quick" role="group" aria-label="Quick comments">
                      {QUICK_COMMENTS.map((c) => (
                        <button key={c} class="filter-chip" aria-pressed={hasComment(comment, c)} onClick={() => setComment(toggleComment(comment, c))}>
                          {c}
                        </button>
                      ))}
                    </div>
                    <textarea
                      id="mark-comment"
                      rows={2}
                      maxLength={300}
                      value={comment}
                      onInput={(e) => setComment((e.target as HTMLTextAreaElement).value)}
                      data-testid="mark-comment"
                    />
                  </div>
                </>
              ) : (
                <p class="mark-auto" data-testid="mark-auto">
                  {info.key[q.id] ? (
                    <>
                      Marked by the answer key: <b>{keyMark(q, bundle.answers[q.id], info.key) ? 'Right' : 'Wrong'}</b>,{' '}
                      {keyMark(q, bundle.answers[q.id], info.key)} of {q.marks}.
                    </>
                  ) : (
                    'Marked by the answer key.'
                  )}
                </p>
              )}
              <p class="mark-total" data-testid="mark-total">
                <span>Total so far</span>
                <b>
                  {markText(total.got)} <small>of {total.outOf}</small>
                </b>
                <span class="small muted">
                  {total.left ? `${total.left} ${total.left === 1 ? 'answer' : 'answers'} left to mark` : 'Every answer is marked'}
                </span>
              </p>
              <button class="btn primary mark-next" onClick={() => void saveAndNext()} disabled={saving} data-testid="mark-save-next">
                {saving ? 'Saving…' : 'Save and go to next'} <Icon name="arrow" />
              </button>
              <p class="small" role="status" data-testid="mark-note">
                {note}
              </p>
            </aside>
          </div>
        </>
      )}
    </SpaceShell>
  );
}

/** The answer as the student wrote it: blue ink on ruled lines, or the option chosen. */
function Answer({ q, bundle, info, onPlay }: { q: Question; bundle: Bundle; info: MarkingInfo; onPlay: (ids: string[]) => void }) {
  const a = bundle.answers[q.id];
  if (isObjective(q.mode)) {
    const given = q.mode === 'msq' ? a?.choices?.join(', ') : q.mode === 'mcq' ? a?.choice : a?.number?.replace(/^-/, '−');
    const k = info.key[q.id];
    const optionText = (letters: string) =>
      letters
        .split(',')
        .map((l) => q.options?.[OPTION_LETTERS.indexOf(l.trim())])
        .filter(Boolean)
        .join(', ');
    return (
      <div class="mark-choice" data-testid="mark-answer">
        <p>
          Answer given: <b class="ink">{given || 'none'}</b>
          {given && hasOptions(q.mode) && q.options && <span class="muted"> ({optionText(given)})</span>}
        </p>
        {k && (
          <p class="muted">
            Key: {hasOptions(q.mode) ? k : k.replace(/-/g, '−')}
            {hasOptions(q.mode) && q.options && ` (${optionText(k)})`}
          </p>
        )}
      </div>
    );
  }
  return (
    <div class="answer mark-ink" data-area="answer" data-testid="mark-answer">
      {a && questionState(q, a, info) !== 'blank' ? <AnswerView answer={a} onPlay={onPlay} /> : <p class="muted mark-blank">Left blank.</p>}
    </div>
  );
}

/** What the student said while on the question: one tap away, with unsure words marked. */
function Said({ bundle, q, onPlay }: { bundle: Bundle; q: Question; onPlay: (ids: string[]) => void }) {
  const lines = saidFor(bundle, q.id);
  if (!lines.length) return null;
  return (
    <details class="mark-said" data-testid="mark-said">
      <summary>What the student said ({lines.length})</summary>
      <ol>
        {lines.map((l, i) => (
          <li key={i} lang={q.lang}>
            <span class={l.unsure ? 'unsure' : ''}>{l.text}</span>
            {l.typed && <span class="muted small"> typed</span>}
            {l.audio && l.id && (
              <button class="link-btn small" onClick={() => onPlay([l.id!])} aria-label={`Play: ${l.text}`}>
                Play
              </button>
            )}
          </li>
        ))}
      </ol>
      {lines.some((l) => l.unsure) && (
        <p class="small muted">
          <span class="unsure">Dotted</span>: Bolpen was not sure it heard this right.
        </p>
      )}
    </details>
  );
}
