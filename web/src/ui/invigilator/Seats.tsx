import { useEffect, useState } from 'preact/hooks';
import type { CentreExam, Student } from '@shared/centre';
import { centreApi } from '../../api';
import '../../signin/signin.css';

/**
 * The computers now showing this exam's login page. Giving one a candidate means that candidate
 * signs in there with their date of birth alone: nothing to type, and no roll number to say.
 */
export function Seats({ exam }: { exam: CentreExam }) {
  const [seats, setSeats] = useState<{ computer: string; studentId?: string }[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [joined, setJoined] = useState<Set<string>>(new Set());
  useEffect(() => {
    let alive = true;
    const load = () => {
      centreApi.seats(exam.id).then((s) => alive && setSeats(s), () => {});
      centreApi.live(exam.id).then((l) => alive && setJoined(new Set(l.map((x) => x.studentId))), () => {});
    };
    load();
    centreApi.students().then((s) => alive && setStudents(s), () => {});
    const t = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [exam.id]);
  // A computer whose student is at their exam has left the login page, though its last report is still fresh.
  const open = seats.filter((s) => !s.studentId || !joined.has(s.studentId));
  if (!open.length || exam.status === 'ended') return null;
  // Someone already at their exam does not need a seat.
  const free = students.filter((s) => exam.studentIds.includes(s.id) && !joined.has(s.id));
  return (
    <section class="seats" aria-labelledby="seats-h" data-testid="seats">
      <h2 id="seats-h">Computers at the login page</h2>
      <p class="small muted">Give a computer its candidate, and they sign in there with their date of birth alone. Each screen shows its name.</p>
      <ul>
        {open.map((seat) => (
          <li key={seat.computer} data-testid="seat" data-computer={seat.computer}>
            <span class="mono">{seat.computer}</span>
            <select
              value={seat.studentId ?? ''}
              aria-label={`Candidate at computer ${seat.computer}`}
              onChange={(e) => void centreApi.giveSeat(exam.id, seat.computer, e.currentTarget.value || null).then(setSeats, () => {})}
              data-testid="seat-student"
            >
              <option value="">Nobody yet</option>
              {free.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.roll} · {s.name}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}
