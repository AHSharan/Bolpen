import type { LiveStatus } from '@shared/centre';
import { centreApi } from '../../api';
import { useLoad } from '../useLoad';

// A simple first version of the invigilator's live board: one line per student who has joined.

const STATE_TEXT: Record<LiveStatus['state'], string> = {
  waiting: 'Joined',
  writing: 'Writing',
  paused: 'Paused',
  locked: 'Locked',
  offline: 'Offline',
  submitted: 'Submitted',
};

const minutes = (s: number) => `${Math.floor(s / 60)} min left`;

export function LiveBoard({ examId }: { examId: string }) {
  const live = useLoad(() => centreApi.live(examId), [examId], 3000);
  const students = useLoad(() => centreApi.students(), []);
  const name = (id: string) => students.data?.find((s) => s.id === id)?.name ?? id;
  const list = live.data ?? [];
  return (
    <section class="card live-board" aria-labelledby="board-h" data-testid="live-board">
      <h2 id="board-h">Students</h2>
      {live.error && <p class="notice error">{live.error}</p>}
      {live.data && !list.length ? (
        <p class="muted">Nobody has joined yet.</p>
      ) : (
        <ul class="board-list">
          {list.map((s) => (
            <li key={s.studentId} class={`board-row state-${s.state}`} data-testid="board-row">
              <span class="board-name">{name(s.studentId)}</span>
              <span class={`status ${s.state === 'writing' || s.state === 'waiting' ? 'live' : s.state === 'submitted' ? 'ended' : 'scheduled'}`}>{STATE_TEXT[s.state]}</span>
              <span class="muted small">
                Question {s.question} of {s.questions} · {s.words} words · {minutes(s.secondsLeft)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
