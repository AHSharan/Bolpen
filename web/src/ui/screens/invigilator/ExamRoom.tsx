import { useState } from 'preact/hooks';
import { centreApi } from '../../../api';
import { navigate } from '../../../router';
import { lengthText, STATUS_TEXT, whenText } from '../../../state/centre';
import { useVoiceNav } from '../../../state/voice-nav';
import { LiveBoard } from '../../invigilator/LiveBoard';
import { Icon } from '../../components/Icon';
import { SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { ExamFlags } from '../teacher/Exams';
import { problem, useLoad } from '../../useLoad';

/** One exam in the room: start it (the code shows large), watch the board, end it. */
export function ExamRoom({ id }: { id: string }) {
  const exam = useLoad(() => centreApi.exam(id), [id], 5000);
  const papers = useLoad(() => centreApi.papers());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const e = exam.data;
  const paper = papers.data?.find((p) => p.id === e?.paperId);

  async function start() {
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
    if (!confirm('End the exam for everyone? Each laptop submits what is written.')) return;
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
      ...(e?.status === 'live'
        ? [
            { say: ['end exam', 'end the exam', 'stop the exam'], hint: 'End exam', run: () => void end() },
            { say: ['read the code', 'what is the code', 'say the code'], hint: 'Read the code', run: () => `The start code is ${e.startCode.split('').join(' ')}.` },
          ]
        : []),
      { say: ['back to today', "today's exams", 'all exams'], run: () => navigate('/invigilator') },
      ...spaceCommands('invigilator'),
    ],
    [e?.status, e?.startCode],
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
              <p class="muted">
                {whenText(e.startsAt)} · {lengthText(e)} · {e.studentIds.length} students{paper ? ` · ${paper.title}` : ''}
              </p>
              <ExamFlags exam={e} />
            </div>
            <div class="room-actions">
              {e.status === 'scheduled' && (
                <button class="btn primary big" onClick={() => void start()} disabled={busy} data-testid="start-exam">
                  <Icon name="play" /> Start exam
                </button>
              )}
              {e.status === 'live' && (
                <button class="btn danger" onClick={() => void end()} disabled={busy} data-testid="end-exam">
                  End exam
                </button>
              )}
            </div>
          </div>
          {msg && (
            <p class="notice error" role="alert">
              {msg}
            </p>
          )}
          {e.status === 'live' && (
            <section class="card code-card" aria-labelledby="code-h">
              <h2 id="code-h">Start code</h2>
              <div class="code-display big-code" data-testid="exam-code">
                {e.startCode}
              </div>
              <p class="muted">Read it out. Students type or say it to begin.</p>
            </section>
          )}
          {e.status === 'ended' && <p class="notice ok">This exam has ended. Answer sheets are under the teacher's Results.</p>}
          {e.status !== 'scheduled' && <LiveBoard examId={e.id} inRoom />}
        </>
      )}
    </SpaceShell>
  );
}
