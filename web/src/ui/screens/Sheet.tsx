import { roughKey } from '@shared/answers';
import QRCode from 'qrcode';
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Bundle } from '@shared/bundle';
import { hasOptions, OPTION_LETTERS } from '@shared/paper';
import { lossText } from '@shared/parts';
import { SessionStatsBox } from '../components/SessionStatsBox';
import { coverSummary, fmtDuration, leftWindowLine, pauseStops, type PauseStop, countTouches, drawingLine, typedLine } from '@shared/cover';
import { shortFingerprint } from '@shared/hash';
import { api } from '../../api';
import { navigate } from '../../router';
import { isAnswered } from '../../state/editor';
import { resetExamState, resumeSession, session } from '../../state/exam';
import { resetDemo } from '../../state/reset';
import { serverConfig } from '../../state/setup';
import { playUtterances } from '../../trust/playback';
import { buildBundle, SAVED_OFFLINE, uploadState, uploadSubmission } from '../../trust/submit';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { AnswerView } from '../exam/AnswerView';
import '../exam/cbt.css';
import { coverFlags, coverLine } from '../sheet/flags';
import { Replay } from '../sheet/ReplayView';
import { SheetCover } from '../sheet/SheetCover';
import { SheetHeadings } from '../sheet/SheetHeadings';

/** The answer sheet: /sheet for the student's own submission, /sheet/:id for an examiner. */
export function Sheet({ id }: { id?: string }) {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        if (id) return setBundle(await api.submission(id));
        if (!session.value) await resumeSession();
        const s = session.value;
        if (!s || !s.submitted) return navigate('/', true);
        if (!s.submission) await uploadSubmission();
        setBundle(buildBundle(session.value!));
      } catch (e: any) {
        setError(e?.message ?? 'Could not load the answer sheet.');
      }
    })();
  }, [id, session.value?.submission?.id]);

  if (error)
    return (
      <main class="screen narrow">
        <AppHeader />
        <p class="notice error">{error}</p>
      </main>
    );
  if (!bundle) return <main class="screen">Loading the answer sheet…</main>;
  // A centre computer: the answer sheet goes to the teacher; the candidate sees that the exam is over.
  if (!id && session.value?.centre) return <ExamOver bundle={bundle} />;
  return <SheetView bundle={bundle} source={id ? 'server' : 'local'} />;
}

/** The end of an exam set by the centre, on the candidate's computer. Back stays here. */
function ExamOver({ bundle }: { bundle: Bundle }) {
  const title = session.value?.centre?.title ?? bundle.header.paperTitle;
  const up = uploadState.value.status;
  useEffect(() => {
    const stay = () => navigate('/sheet', true);
    addEventListener('popstate', stay);
    return () => removeEventListener('popstate', stay);
  }, []);
  return (
    <div class="cbt" data-testid="exam-over">
      <header class="cbt-bar">
        <span class="cbt-centre">{bundle.header.centre}</span>
        <span class="cbt-title">{title}</span>
      </header>
      <main class="cbt-over" id="main">
        <div class="guard-panel" role="status">
          <span class="guard-icon" aria-hidden="true">
            <Icon name="check" />
          </span>
          <h1>Your exam is over</h1>
          <p class="guard-lead" data-testid="exam-over-sent">
            {bundle.submission
              ? 'Your answers are saved and sent.'
              : up === 'uploading'
                ? 'Your answers are saved. Sending them…'
                : 'Your answers are saved on this computer. They are sent when the connection is back.'}
          </p>
          <p class="small muted" style={{ margin: 0 }}>
            {bundle.header.candidate.name} · Roll {bundle.header.candidate.roll}
          </p>
          <p class="small faint" style={{ margin: 0 }}>
            Answer fingerprint <span class="mono">{shortFingerprint(bundle.finalHash)}</span>
          </p>
          {/* The demo runs on one laptop: the presenter goes on to the signed sheet or the next exam. */}
          {serverConfig.value.demoMode && (
            <p class="row small" style={{ justifyContent: 'center', margin: '6px 0 0' }} data-testid="exam-over-demo">
              {bundle.submission && (
                <button class="link-btn" onClick={() => navigate(`/sheet/${encodeURIComponent(bundle.submission!.id)}`)} data-testid="exam-over-sheet">
                  Answer sheet
                </button>
              )}
              <button class="link-btn" onClick={() => navigate('/')} data-testid="exam-over-home">
                Front page
              </button>
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

function download(bundle: Bundle) {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const who = bundle.header.candidate.roll.replace(/[^\w-]+/g, '_');
  a.download = `${who}-${bundle.submission?.id ?? 'unsigned'}.bolpen.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Which full stops in this answer were added after a pause; every other mark the candidate said. */
function PauseStopsNote({ stops }: { stops: PauseStop[] }) {
  if (!stops.length) return null;
  return (
    <p class="pause-stops" data-testid="sheet-pause-stops">
      Full stops added automatically after pauses, at the end of:{' '}
      {stops.map((p, i) => (
        <span key={i}>
          {i ? '; ' : ''}“{p.after}
          <b>{p.mark}</b>”{p.removed ? ' (removed again by the candidate)' : ''}
        </span>
      ))}
    </p>
  );
}

const fmt = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const yesNo = (n: number, what: string) => (n ? `Yes: ${n} ${what}` : 'No');

/** How the locks were opened: "unlocked 1 time with the start code, 1 time from the invigilator's board". */
function unlockedHow(c: { locks: number; unlockedByCode: number; unlockedFromBoard: number }) {
  const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;
  const how = [
    c.unlockedByCode ? `${times(c.unlockedByCode)} with the start code` : '',
    c.unlockedFromBoard ? `${times(c.unlockedFromBoard)} from the invigilator's board` : '',
  ].filter(Boolean);
  const parts = how.length ? [`unlocked ${how.join(', ')}`] : [];
  if (c.locks > c.unlockedByCode + c.unlockedFromBoard) parts.push('still locked when submitted');
  return parts.join('; ');
}

export function SheetView({ bundle, source }: { bundle: Bundle; source: 'local' | 'server' }) {
  const [qr, setQr] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const sub = bundle.submission;
  const cover = coverSummary(bundle);
  const stops = pauseStops(bundle.events);
  const flags = coverFlags(cover);
  const [details, setDetails] = useState(false);
  // A centre exam started when the invigilator started it (the candidate logged in before).
  const start = bundle.events.find((e) => e.type === 'invigilator_control' && e.data.action === 'start') ?? bundle.events.find((e) => e.type === 'session_start');
  const end = [...bundle.events].reverse().find((e) => e.type === 'submit');
  const verifyUrl = sub ? `${location.origin}/verify/${sub.id}#${bundle.finalHash}` : null;

  useEffect(() => {
    if (verifyUrl) QRCode.toDataURL(verifyUrl, { margin: 1, width: 220, errorCorrectionLevel: 'M' }).then(setQr);
  }, [verifyUrl]);

  async function play(ids: string[]) {
    setPlaying('Playing the student’s voice…');
    const r = await playUtterances(bundle, ids, source);
    setPlaying(r === 'none' ? 'No recording for this part (it was typed, or the microphone was not capturing audio).' : null);
  }

  return (
    <main class="screen">
      <AppHeader />
      <div class="sheet-actions no-print">
        <h1 style={{ margin: '0 0 14px' }}>{source === 'local' ? 'Your answer sheet' : 'Answer sheet'}</h1>
        {source === 'local' && !sub && (
          <div
            class={`notice ${uploadState.value.status === 'failed' ? 'error' : 'warn'}`}
            role="status"
            style={{ marginBottom: '12px' }}
            data-testid="upload-status"
            data-status={uploadState.value.status}
          >
            {uploadState.value.status === 'uploading'
              ? 'Sending your answers to the centre for signing…'
              : uploadState.value.status === 'waiting'
                ? SAVED_OFFLINE
                : `Your answers are saved and locked on this computer, but not signed yet. ${uploadState.value.message ?? ''}`}
            {(uploadState.value.status === 'failed' || uploadState.value.status === 'waiting') && (
              <button class="btn" style={{ marginLeft: '12px' }} onClick={() => uploadSubmission()}>
                {uploadState.value.status === 'waiting' ? 'Try now' : 'Try again'}
              </button>
            )}
          </div>
        )}
        <div class="row" style={{ marginBottom: '16px' }}>
          {sub && (
            <button class="btn primary big" onClick={() => navigate(`/verify/${sub.id}#${bundle.finalHash}`)} data-testid="open-verify">
              <Icon name="shield" />
              Verify this sheet
            </button>
          )}
          <button class="btn" onClick={() => print()} data-testid="print">
            <Icon name="print" />
            Print or PDF
          </button>
          <button class="btn" onClick={() => download(bundle)} data-testid="download-bundle" title="Download the signed record (.bolpen.json)">
            <Icon name="download" />
            Download record
          </button>
          <span class="spacer" />
          {source === 'local' && serverConfig.value.demoMode && (
            <button
              class="link-btn"
              onClick={async () => {
                resetExamState();
                await resetDemo();
              }}
            >
              Start a new demo
            </button>
          )}
        </div>
        {playing && <p class="notice small">{playing}</p>}
      </div>

      <article class="sheet" data-testid="sheet">
        <SheetCover
          bundle={bundle}
          started={start ? fmt(start.ts) : '-'}
          submitted={end ? fmt(end.ts) : '-'}
          note={`${cover.autoSubmitted ? ' (automatically, time up)' : ''}${cover.endedByInvigilator ? ' (the invigilator ended the exam)' : ''}`}
        />

        {/* One line for a busy examiner; everything behind it is one press away, and always prints. */}
        <section class="cover-line" aria-label="Cover summary">
          <strong data-testid="cover-line">{coverLine(cover, countTouches(bundle.events))}</strong>
          <button class="btn small no-print" onClick={() => setDetails(!details)} aria-expanded={details} aria-controls="cover-more" data-testid="cover-details">
            {details ? 'Hide details' : 'Details'}
          </button>
          {flags.length > 0 && (
            <ul class="cover-flags" data-testid="cover-flags">
              {flags.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
        </section>
        <div class="cover-more" id="cover-more" hidden={!details}>
        <p style={{ fontSize: '12px', margin: '10px 0 6px' }}>Bolpen writes and draws exactly what the candidate says. It never generates, completes or corrects content.</p>
        <table data-testid="cover-summary">
          <tbody>
            <tr>
              <th>Answers recorded by voice</th>
              <td>{cover.voiceUtterances} spoken utterances</td>
            </tr>
            <tr>
              <th>Punctuation dictated by the candidate?</th>
              <td>{yesNo(cover.punctuationDictated, 'punctuation marks spoken')}</td>
            </tr>
            <tr>
              <th>Full stops added automatically after pauses</th>
              <td data-testid="cover-pause-stops">
                {cover.pauseFullStops
                  ? `${cover.pauseFullStops}${cover.pauseFullStopsRemoved ? `, of which ${cover.pauseFullStopsRemoved} removed by the candidate` : ''}. Listed under each answer.`
                  : 'None'}
              </td>
            </tr>
            <tr>
              <th>Spellings dictated letter by letter?</th>
              <td>{yesNo(cover.spelledWords, 'words')}</td>
            </tr>
            <tr>
              <th>Diagrams/graphs completed by the candidate via Bolpen</th>
              <td data-testid="cover-drawing">{drawingLine(bundle)}</td>
            </tr>
            <tr>
              <th>Maths lines dictated</th>
              <td>{cover.mathLines}</td>
            </tr>
            <tr>
              <th>Anything typed instead of spoken?</th>
              <td data-testid="cover-typed">{typedLine(countTouches(bundle.events))}</td>
            </tr>
            <tr>
              <th>Paste attempts (blocked)</th>
              <td>{cover.pasteAttempts}</td>
            </tr>
            <tr>
              <th>Left the exam window</th>
              <td data-testid="cover-left-window">
                {leftWindowLine(cover)}
                {cover.locks ? ` (${unlockedHow(cover)})` : ''}
              </td>
            </tr>
            {cover.lockMode && (
              <tr>
                <th>Lock mode</th>
                <td data-testid="cover-lock-mode">
                  On · {cover.copyBlocked} copy or drop attempts blocked · {cover.leaveBlocked} times Back or closing the tab was caught
                  {cover.unlockFailures ? ` · ${cover.unlockFailures} wrong unlock codes` : ''}
                </td>
              </tr>
            )}
            {(cover.timeAddedMin > 0 || cover.invigilatorPauses > 0 || cover.boardLocks > 0) && (
              <tr>
                <th>Invigilator</th>
                <td data-testid="cover-invigilator">
                  {[
                    cover.timeAddedMin ? `added ${cover.timeAddedMin} min` : '',
                    cover.invigilatorPauses
                      ? `paused the exam ${cover.invigilatorPauses} ${cover.invigilatorPauses === 1 ? 'time' : 'times'} (clock stopped for ${fmtDuration(cover.invigilatorPausedMs)})`
                      : '',
                    cover.boardLocks ? `locked this computer ${cover.boardLocks} ${cover.boardLocks === 1 ? 'time' : 'times'} (for ${fmtDuration(cover.boardLockedMs)})` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </td>
              </tr>
            )}
            {cover.cameraUsed && (
              <tr>
                <th>Camera</th>
                <td data-testid="cover-camera">
                  {cover.cameraSnapshots} pictures sent to the invigilator (only their fingerprints are in this record)
                  {cover.cameraOff ? ` · off ${cover.cameraOff} ${cover.cameraOff === 1 ? 'time' : 'times'}` : ''}
                </td>
              </tr>
            )}
            <tr>
              <th>Requests for answers (blocked)</th>
              <td>{cover.blockedRequests}</td>
            </tr>
            <tr>
              <th>Calibration · personal corrections active</th>
              <td>
                {cover.calibrationUsed ? 'Yes' : 'No'} · {cover.correctionsActive} (maths and commands only, never answer text)
              </td>
            </tr>
            <tr>
              <th>Compensatory time</th>
              <td>
                {cover.compensatoryMin} min allowed · {cover.compensatoryUsedMin} min used ({cover.minutesUsed} min in total)
              </td>
            </tr>
            <tr>
              <th>Session restored after a refresh</th>
              <td>{cover.resumes} times</td>
            </tr>
          </tbody>
        </table>
        <SessionStatsBox events={bundle.events} />
        </div>

        {bundle.paper.questions.map((q) => {
          const a = bundle.answers[q.id];
          return (
            <Fragment key={q.id}>
            <SheetHeadings paper={bundle.paper} questionId={q.id} />
            <section class="q">
              <h2>
                Q{q.number}{' '}
                <span style={{ fontWeight: 400, fontSize: '13px' }}>
                  [{q.marks} {q.marks === 1 ? 'mark' : 'marks'}
                  {q.negative ? `, −${lossText(q.negative)} if wrong` : ''}]
                </span>
              </h2>
              <div class="q-text" lang={q.lang}>
                {q.text}
              </div>
              {q.image && <img class="q-image" src={q.image} alt={q.describe ?? `Question ${q.number} as printed on the paper`} />}
              {hasOptions(q.mode) && q.options?.length ? (
                <>
                  {q.mode === 'msq' && <div class="rough-label">Multiple select: one or more can be right</div>}
                  <ol class={`sheet-mcq${q.mode === 'msq' ? ' msq' : ''}`} data-testid={q.mode === 'msq' ? 'sheet-msq' : 'sheet-mcq'}>
                    {q.options.map((o, i) => {
                      const on = q.mode === 'msq' ? !!a?.choices?.includes(OPTION_LETTERS[i]) : a?.choice === OPTION_LETTERS[i];
                      return (
                        <li key={i} class={on ? 'on' : ''}>
                          <span class="mcq-letter">{OPTION_LETTERS[i]}</span> {o}
                          {on && <b class="sheet-tick"> ✓ ticked</b>}
                        </li>
                      );
                    })}
                  </ol>
                  {!a?.choice && !a?.choices?.length && <em>No option ticked.</em>}
                  {a && a.blocks.some((b) => b.kind !== 'text' || b.paragraphs.some((p) => p.sentences.some((s) => s.text.trim()))) && (
                    <div class="ans">
                      <div class="rough-label">Rough work (not marked)</div>
                      <AnswerView answer={a} onPlay={play} />
                    </div>
                  )}
                </>
              ) : q.mode === 'nat' ? (
                <>
                  <p class="sheet-nat" data-testid="sheet-nat">
                    {a?.number ? (
                      <>
                        Answer: <b>{a.number.replace(/^-/, '−')}</b>
                      </>
                    ) : (
                      <em>No number entered.</em>
                    )}
                  </p>
                  {a && a.blocks.some((b) => b.kind !== 'text' || b.paragraphs.some((p) => p.sentences.some((s) => s.text.trim()))) && (
                    <div class="ans">
                      <div class="rough-label">Rough work (not marked)</div>
                      <AnswerView answer={a} onPlay={play} />
                    </div>
                  )}
                </>
              ) : (
                <div class="ans">{a && isAnswered(a) ? <AnswerView answer={a} onPlay={play} /> : <em>No answer.</em>}</div>
              )}
              <PauseStopsNote stops={stops.filter((p) => p.questionId === q.id)} />
              {bundle.answers[roughKey(q.id)] && isAnswered(bundle.answers[roughKey(q.id)]) && (
                // Kept in the signed record like a collected rough sheet, crossed through, never marked.
                <div class="ans rough" data-testid="sheet-rough">
                  <div class="rough-label">Rough work (not marked)</div>
                  <AnswerView answer={bundle.answers[roughKey(q.id)]} onPlay={play} />
                  <PauseStopsNote stops={stops.filter((p) => p.questionId === roughKey(q.id))} />
                </div>
              )}
            </section>
            </Fragment>
          );
        })}

        <footer class="sheet-footer" data-testid="sheet-footer">
          {qr && <img src={qr} alt={`QR code to verify this sheet at ${verifyUrl}`} data-testid="qr" />}
          <div>
            <div>
              <strong>Fingerprint:</strong> <span class="fp">{shortFingerprint(bundle.finalHash)}</span>
            </div>
            <div>
              <strong>Centre signature (Ed25519):</strong> <span class="fp">{sub ? `${sub.signature.slice(0, 24)}…` : 'not signed yet'}</span>
            </div>
            <div>
              <strong>Signed by:</strong> {sub ? `${sub.centreName}, ${fmt(sub.submittedAt)}` : '-'}
            </div>
            <div>
              <strong>Verify:</strong> {verifyUrl ?? 'available once signed'}
            </div>
            <div style={{ marginTop: '4px' }}>{bundle.events.length} events in the hash chain.</div>
          </div>
        </footer>
      </article>
      <Replay bundle={bundle} source={source} />
    </main>
  );
}
