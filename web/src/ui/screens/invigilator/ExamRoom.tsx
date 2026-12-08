import { useState } from 'preact/hooks';
import { centreApi } from '../../../api';
import { navigate } from '../../../router';
import { lengthText, STATUS_TEXT, timeText, whenText } from '../../../state/centre';
import { useVoiceNav } from '../../../state/voice-nav';
import { LiveBoard } from '../../invigilator/LiveBoard';
import { Icon } from '../../components/Icon';
import { SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { ExamFlags } from '../teacher/Exams';
import { problem, useLoad } from '../../useLoad';

/**
 * One exam in the room, run like a computer-based test centre: candidates log in at their
 * computers and wait; Start exam starts every computer at once; the board below controls them.
 */
export function ExamRoom({ id }: { id: string }) {
  const exam = useLoad(() => centreApi.exam(id), [id], 5000);
  const papers = useLoad(() => centreApi.papers());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ready, setReady] = useState<{ ready: number; total: number } | null>(null);
  const [confirmStart, setConfirmStart] = useState(false);
  const e = exam.data;
  const paper = papers.data?.find((p) => p.id === e?.paperId);
  const notReady = ready ? ready.total - ready.ready : 0;

  async function start(sure = false) {
    // Not everyone is logged in: ask first. Candidates who log in later start with the time left.
    if (!sure && notReady > 0) return setConfirmStart(true);
    setConfirmStart(false);
    setBusy(true);
    try {
      exam.setData(await centreApi.startExam(id));
      setMsg(null);
    } catch (err) {
      setMsg(problem(err));
    } finally {
      setBusy(false);
    }
  }

  async function end() {
    if (!confirm('End the exam for everyone? Every computer submits its answers.')) return;
    setBusy(true);
    try {
      exam.setData(await centreApi.endExam(id));
      setMsg(null);
    } catch (err) {
      setMsg(problem(err));
    } finally {
      setBusy(false);
    }
  }

  useVoiceNav(
    [
      ...(e?.status === 'scheduled' ? [{ say: ['start exam', 'start the exam', 'begin the exam'], hint: 'Start exam', run: () => void start() }] : []),
      ...(e?.status === 'live' ? [{ say: ['end exam', 'end the exam', 'stop the exam'], hint: 'End exam', run: () => void end() }] : []),
      { say: ['back to today', "today's exams", 'all exams'], run: () => navigate('/invigilator') },
      ...spaceCommands('invigilator'),
    ],
    [e?.status, notReady],
  );

  return (
    <SpaceShell role="invigilator">
      <button class="link-btn back-link" onClick={() => navigate('/invigilator')} data-testid="back-today">
        ← Today's exams
      </button>
      {exam.error && !e && (
        <p class="notice error" role="alert">
          {exam.error}
        </p>
      )}
      {e && (
        <>
          <div class="room-head">
            <div>
              <span class={`status ${e.status}`} data-testid="room-status">
                {e.status === 'live' && <span class="pulse" aria-hidden="true" />}
                {STATUS_TEXT[e.status]}
              </span>
              <h1>{e.title}</h1>
              <p class="muted" data-testid="room-details">
                {e.startedAt ? `Started ${timeText(e.startedAt)}` : whenText(e.startsAt)} · {lengthText(e)} · {e.studentIds.length} candidates
                {paper && paper.title !== e.title ? ` · ${paper.title}` : ''}
              </p>
              <ExamFlags exam={e} room />
            </div>
            {e.status === 'scheduled' && (
              <div class="room-actions">
                {ready && (
                  <span class="room-ready" data-testid="room-ready">
                    <strong>{ready.ready}</strong> of {ready.total} ready
                  </span>
                )}
                <button class="btn primary big" onClick={() => void start()} disabled={busy} data-testid="start-exam">
                  <Icon name="play" /> Start exam
                </button>
              </div>
            )}
          </div>
          {confirmStart && (
            <div class="lb-confirm room-confirm" role="alertdialog" aria-labelledby="start-title" data-testid="start-confirm">
              <strong id="start-title">
                {notReady} {notReady === 1 ? 'candidate is' : 'candidates are'} not ready. Start anyway?
              </strong>
              <span>They start with the time left when they log in.</span>
              <span class="spacer" />
              <button class="btn primary" autoFocus onClick={() => void start(true)} data-testid="start-yes">
                Start anyway
              </button>
              <button class="btn" onClick={() => setConfirmStart(false)}>
                Cancel
              </button>
            </div>
          )}
          {msg && (
            <p class="notice error" role="alert">
              {msg}
            </p>
          )}
          {e.status === 'ended' && <p class="notice ok">This exam has ended. Answer sheets are under the teacher's Results.</p>}
          <LiveBoard examId={e.id} inRoom onReady={(r, total) => setReady({ ready: r, total })} />
        </>
      )}
    </SpaceShell>
  );
}
