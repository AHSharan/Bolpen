import { useEffect, useRef, useState } from 'preact/hooks';
import { accessSummary, type AccessProfile } from '@shared/access';
import { BOARD_LOCK, CENTRE_API, type CentreExam, type ControlAction, type LiveState, type LiveStatus, type Student } from '@shared/centre';
import { absentNow, entryText, INCIDENT_REASONS, MAX_NOTE, type RoomEntry, type RoomEntryKind } from '@shared/room-log';
import { earcon } from '../../speech/earcons';
import { boardOrder, recordNeeds, seenText } from '../../state/board';
import { AccessFields } from '../components/AccessFields';
import { AppHeader } from '../components/AppHeader';
import './board.css';
import './board-room.css';

// The invigilator's live board: one card per candidate, refreshed every second, as often as each
// computer reports. Before the start it shows who has logged in and is ready; after, what each
// computer is doing. A candidate who locks (left the exam) shows at the top until unlocked.
// Everything here is a request to the centre's server; each computer picks it up with its next
// live status (about a second).

export const BOARD_EVERY_MS = 1000;
/** A laptop that has not been heard from for this long shows as not connected. */
export const STALE_MS = 15_000;

type Shown = LiveState | 'not_joined' | 'not_connected';

const LABEL: Record<Shown, string> = {
  waiting: 'Ready',
  writing: 'Writing',
  locked: 'Locked',
  paused: 'Paused',
  offline: 'Offline',
  submitted: 'Submitted',
  not_joined: 'Not logged in',
  not_connected: 'Not connected',
};

/** What a card shows: a status from a laptop that has gone quiet is "not connected" (submitted stays submitted). */
export function shownState(st: LiveStatus | undefined, serverNow: number): Shown {
  if (!st) return 'not_joined';
  if (st.state !== 'submitted' && serverNow - Date.parse(st.seenAt) > STALE_MS) return 'not_connected';
  return st.state;
}

function fmtLeft(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

async function getJson<T>(path: string): Promise<{ body: T; serverNow: number }> {
  const res = await fetch(`${CENTRE_API}${path}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  const date = Date.parse(res.headers.get('date') ?? '');
  return { body: (await res.json()) as T, serverNow: Number.isFinite(date) ? date : Date.now() };
}

async function postJson(path: string, body: unknown) {
  const res = await fetch(`${CENTRE_API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
}

interface Alert {
  studentId: string;
  reason: string;
  at: number;
}

/** The board on a page of its own: /board/:examId. */
export function LiveBoardScreen({ id }: { id: string }) {
  return (
    <main class="screen">
      <AppHeader />
      <LiveBoard examId={id} />
    </main>
  );
}

/**
 * inRoom: shown under the exam's own title, so the board is headed "Students" rather than
 * repeating it. onReady hears how many candidates are logged in and ready, of how many.
 */
export function LiveBoard({ examId, inRoom = false, onReady }: { examId: string; inRoom?: boolean; onReady?: (ready: number, total: number) => void }) {
  const [statuses, setStatuses] = useState<Record<string, LiveStatus>>({});
  const [students, setStudents] = useState<Record<string, Student>>({});
  const [exam, setExam] = useState<CentreExam | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  // A waiting candidate's settings, open to check and change before the start.
  const [editing, setEditing] = useState<{ id: string; access: AccessProfile } | null>(null);
  // Server time minus this computer's time, from the Date header, so "not connected" is right even if the clocks differ.
  const skew = useRef(0);
  const last = useRef<Record<string, LiveState>>({});
  const lastHelp = useRef<Record<string, string>>({});
  // The room log: absent, incidents and help given, kept on the centre's server.
  const [entries, setEntries] = useState<RoomEntry[]>([]);
  const [noting, setNoting] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [, redraw] = useState(0);
  // One check at a time: on a slow connection the next one waits for this one.
  const polling = useRef(false);

  async function poll() {
    if (polling.current) return;
    polling.current = true;
    try {
      await pollOnce();
    } finally {
      polling.current = false;
    }
  }

  async function pollOnce() {
    // The exam too: whether it has started.
    void getJson<CentreExam>(`/exams/${encodeURIComponent(examId)}`)
      .then(({ body }) => body?.id && setExam(body))
      .catch(() => {});
    try {
      const { body, serverNow } = await getJson<LiveStatus[]>(`/exams/${encodeURIComponent(examId)}/live`);
      skew.current = serverNow - Date.now();
      const next: Record<string, LiveStatus> = {};
      for (const st of Array.isArray(body) ? body : []) if (st?.studentId) next[st.studentId] = st;
      // Newly locked students go to the top (not those the invigilator locked); an alert goes away once that student is unlocked.
      const fresh: Alert[] = [];
      for (const st of Object.values(next)) {
        if (st.state === 'locked' && last.current[st.studentId] !== 'locked' && st.lockReason !== BOARD_LOCK)
          fresh.push({ studentId: st.studentId, reason: st.lockReason ?? 'left the exam', at: Date.now() });
      }
      last.current = Object.fromEntries(Object.values(next).map((st) => [st.studentId, st.state]));
      setAlerts((old) => [...old.filter((a) => next[a.studentId]?.state === 'locked' && !fresh.some((f) => f.studentId === a.studentId)), ...fresh]);
      const asking = Object.values(next).some((st) => st.help && !lastHelp.current[st.studentId]);
      lastHelp.current = Object.fromEntries(Object.values(next).map((st) => [st.studentId, st.help ?? '']));
      if (fresh.length || asking) earcon('warning');
      setStatuses(next);
      setUnreachable(false);
    } catch {
      setUnreachable(true);
    }
    redraw((n) => n + 1);
  }

  useEffect(() => {
    let alive = true;
    void getJson<Student[]>('/students')
      .then(({ body }) => alive && setStudents(Object.fromEntries((Array.isArray(body) ? body : []).map((s) => [s.id, s]))))
      .catch(() => {});
    void poll();
    void loadLog();
    const t = setInterval(() => void poll(), BOARD_EVERY_MS);
    const l = setInterval(() => void loadLog(), 15_000);
    return () => {
      alive = false;
      clearInterval(t);
      clearInterval(l);
    };
  }, [examId]);

  async function loadLog() {
    await getJson<RoomEntry[]>(`/exams/${encodeURIComponent(examId)}/log`)
      .then(({ body }) => Array.isArray(body) && setEntries(body))
      .catch(() => {});
  }

  /** One line in the room log; the board shows it at once. */
  async function addEntry(studentId: string, kind: RoomEntryKind, done: string, note?: string) {
    setBusy(true);
    try {
      const res = await fetch(`${CENTRE_API}/exams/${encodeURIComponent(examId)}/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, kind, ...(note ? { note } : {}) }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const entry = (await res.json()) as RoomEntry;
      setEntries((old) => [...old, entry]);
      setNote(done);
      return true;
    } catch {
      setNote('That did not reach the centre’s server. Try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send(action: ControlAction, studentId: string | undefined, done: string) {
    setBusy(true);
    try {
      await postJson(`/exams/${encodeURIComponent(examId)}/control`, studentId ? { studentId, do: action } : { do: action });
      setNote(done);
      void poll();
    } catch {
      setNote('That did not reach the centre’s server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function endForAll() {
    setConfirmEnd(false);
    await send({ action: 'end' }, undefined, 'Ending the exam. Each answer sheet is submitted from the student’s laptop.');
    await postJson(`/exams/${encodeURIComponent(examId)}/end`, {}).catch(() => {});
  }

  const serverNow = Date.now() + skew.current;
  const ids = [...new Set([...(exam?.studentIds ?? []), ...Object.keys(statuses)])];
  const nameOf = (id: string) => students[id]?.name ?? id;
  const rows = boardOrder(ids.map((id) => ({ id, student: students[id], status: statuses[id], shown: shownState(statuses[id], serverNow) })));
  const absent = absentNow(entries);
  const counts = rows.reduce<Partial<Record<Shown, number>>>((c, r) => ({ ...c, [r.shown]: (c[r.shown] ?? 0) + 1 }), {});
  const live = rows.filter((r) => r.status && r.shown !== 'submitted');
  const anyPaused = live.some((r) => r.shown === 'paused');
  const anyLocked = live.some((r) => r.status?.state === 'locked');
  const allLocked = live.length > 0 && live.every((r) => r.status?.state === 'locked');
  // Before the start: who is logged in and ready, and only the lock is in use.
  const before = exam?.status === 'scheduled';
  const ready = counts.waiting ?? 0;
  const countsText = rows.length
    ? [
        ...(before ? [`${ready} of ${rows.length} ready`] : []),
        ...(Object.keys(LABEL) as Shown[])
          .filter((k) => counts[k] && !(before && (k === 'waiting' || k === 'not_joined')))
          .map((k) => `${counts[k]} ${LABEL[k].toLowerCase()}`),
      ].join(' · ')
    : 'No students yet';

  useEffect(() => {
    if (exam) onReady?.(ready, rows.length);
  }, [ready, rows.length, !!exam]);

  return (
    <section class="lb" aria-labelledby="board-title" data-testid="live-board">
      <header class="lb-head">
        <div>
          {inRoom ? <h2 id="board-title">Students</h2> : <h1 id="board-title">{exam?.title ?? 'Exam'}</h1>}
          <p class="small muted lb-counts" data-testid="board-counts">
            {countsText}
          </p>
        </div>
        <div class="row lb-all" role="group" aria-label="Everyone">
          {anyLocked && (
            <button
              class="btn primary"
              disabled={busy}
              onClick={() => void send({ action: 'unlock' }, undefined, 'Unlocking every computer.')}
              data-testid="unlock-all"
            >
              Unlock all
            </button>
          )}
          <button
            class="btn"
            disabled={busy || !live.length || allLocked}
            onClick={() => void send({ action: 'lock' }, undefined, 'Locking every computer.')}
            data-testid="lock-all"
          >
            Lock all
          </button>
          {before ? null : anyPaused ? (
            <button
              class="btn"
              disabled={busy || !live.length}
              onClick={() => void send({ action: 'resume' }, undefined, 'Resuming everyone.')}
              data-testid="resume-all"
            >
              Resume all
            </button>
          ) : (
            <button
              class="btn"
              disabled={busy || !live.length}
              onClick={() => void send({ action: 'pause' }, undefined, 'Pausing everyone. Their clocks stop.')}
              data-testid="pause-all"
            >
              Pause all
            </button>
          )}
          {!before && (
            <button
              class="btn"
              disabled={busy || !live.length}
              onClick={() => void send({ action: 'add_time', minutes: 10 }, undefined, 'Adding 10 minutes for everyone.')}
              data-testid="add-all"
            >
              +10 min all
            </button>
          )}
          {!before && (
            <button class="btn danger" disabled={busy || exam?.status === 'ended'} onClick={() => setConfirmEnd(true)} data-testid="end-all">
              End exam for all
            </button>
          )}
        </div>
      </header>

      {confirmEnd && (
        <div class="lb-confirm" role="alertdialog" aria-labelledby="end-title" aria-describedby="end-desc" data-testid="end-confirm">
          <strong id="end-title">End the exam for everyone?</strong>
          <span id="end-desc">Every computer submits now. This cannot be undone.</span>
          <span class="spacer" />
          <button class="btn danger" autoFocus onClick={() => void endForAll()} data-testid="end-yes">
            Yes, end the exam
          </button>
          <button class="btn" onClick={() => setConfirmEnd(false)}>
            Cancel
          </button>
        </div>
      )}

      <div class="lb-alerts" role="alert" data-testid="board-alerts">
        {alerts.map((a) => (
          <div class="lb-alert" key={a.studentId} data-testid="board-alert">
            <strong>{nameOf(a.studentId)}</strong>
            <span>
              locked: {a.reason} · {new Date(a.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span class="spacer" />
            <button class="btn primary" disabled={busy} onClick={() => void send({ action: 'unlock' }, a.studentId, `Unlocking ${nameOf(a.studentId)}.`)}>
              Unlock {nameOf(a.studentId)}
            </button>
            <button class="btn quiet" onClick={() => setAlerts((x) => x.filter((y) => y !== a))} aria-label={`Hide the alert for ${nameOf(a.studentId)}`}>
              Hide
            </button>
          </div>
        ))}
      </div>

      {unreachable && (
        <p class="notice warn" role="status">
          Cannot reach the centre’s server.
        </p>
      )}
      <p class="sr-only" role="status" aria-live="polite">
        {note}
      </p>

      {editing && (
        <BoardSettings
          name={nameOf(editing.id)}
          access={editing.access}
          onCancel={() => setEditing(null)}
          onSave={(access) => {
            const id = editing.id;
            setEditing(null);
            void send({ action: 'settings', access }, id, `Settings sent to ${nameOf(id)}.`);
          }}
        />
      )}

      <ul class="lb-grid" aria-label="Students">
        {rows.map(({ id, student, status: st, shown }) => {
          const name = nameOf(id);
          const usable = !!st && shown !== 'submitted' && shown !== 'not_joined' && !(before && st.state !== 'locked');
          return (
            <li
              key={id}
              class={`lb-card is-${shown}${st?.help ? ' is-help' : ''}${absent.has(id) && shown === 'not_joined' ? ' is-absent' : ''}`}
              data-testid="board-card"
              data-student={id}
              data-state={shown}
            >
              <div class="lb-card-top">
                {st?.snapshot ? (
                  <img class="lb-shot" src={st.snapshot} alt={`Camera picture of ${name}`} data-testid="board-snapshot" />
                ) : st?.cameraOn === false ? (
                  <span class="lb-shot is-off" data-testid="board-camera-off">
                    Camera off
                  </span>
                ) : null}
                <div class="lb-who">
                  <h2 class="lb-name">{name}</h2>
                  {student?.roll && <span class="small muted lb-roll">Roll {student.roll}</span>}
                </div>
                <span class={`lb-state is-${absent.has(id) && shown === 'not_joined' ? 'absent' : shown}`} data-testid="board-state">
                  {absent.has(id) && shown === 'not_joined' ? 'Absent' : LABEL[shown]}
                </span>
              </div>
              {st?.help && shown !== 'submitted' && (
                <div class="lb-help" data-testid="board-help">
                  <strong>Asking for help</strong>
                  <span class="small">
                    since {new Date(st.help).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
                  </span>
                  <span class="spacer" />
                  <button
                    class="btn primary"
                    disabled={busy}
                    onClick={() => {
                      void send({ action: 'help_done' }, id, `${name} helped.`);
                      void addEntry(id, 'help_done', `${name} helped.`);
                    }}
                    aria-label={`Done: helped ${name}`}
                    data-testid="board-help-done"
                  >
                    Done
                  </button>
                </div>
              )}
              {recordNeeds(student, !st).length > 0 && (
                <ul class="lb-needs" aria-label={`What ${name} needs`} data-testid="board-needs">
                  {recordNeeds(student, !st).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
              {st && shown !== 'submitted' && (
                <p class={`lb-seen small${shown === 'not_connected' ? ' is-warn' : ''}`} data-testid="board-seen">
                  {seenText(st.seenAt, serverNow)}
                </p>
              )}
              {st && shown === 'waiting' && (st.leftWindow > 0 || accessSummary(st.access).length > 0) && (
                <ul class="lb-facts">
                  {accessSummary(st.access).map((t) => (
                    <li key={t} data-testid="board-access-fact">
                      {t}
                    </li>
                  ))}
                  {st.leftWindow > 0 && (
                    <li class="is-warn">
                      Left the window {st.leftWindow} {st.leftWindow === 1 ? 'time' : 'times'}
                    </li>
                  )}
                </ul>
              )}
              {st && before && shown === 'waiting' && (
                <div class="row lb-actions">
                  <button
                    class="btn"
                    disabled={busy}
                    onClick={() => setEditing({ id, access: st.access ?? student?.access ?? {} })}
                    aria-label={`Settings for ${name}`}
                    data-testid="board-settings"
                  >
                    Settings
                  </button>
                </div>
              )}
              {st && shown !== 'waiting' && (
                <ul class="lb-facts">
                  <li>
                    Question {st.question} of {st.questions}
                  </li>
                  <li>{st.words} words</li>
                  {shown !== 'submitted' && <li>{fmtLeft(st.secondsLeft)} left</li>}
                  <li class={st.leftWindow ? 'is-warn' : ''}>
                    Left the window {st.leftWindow} {st.leftWindow === 1 ? 'time' : 'times'}
                  </li>
                </ul>
              )}
              {shown === 'locked' && st?.lockReason && st.lockReason !== BOARD_LOCK && <p class="lb-why">Locked: {st.lockReason}</p>}
              {usable && (
                <div class="row lb-actions">
                  {st!.state === 'locked' && (
                    <button
                      class="btn primary"
                      disabled={busy}
                      onClick={() => void send({ action: 'unlock' }, id, `Unlocking ${name}.`)}
                      aria-label={`Unlock ${name}`}
                    >
                      Unlock
                    </button>
                  )}
                  {before ? null : st!.state === 'paused' ? (
                    <button class="btn" disabled={busy} onClick={() => void send({ action: 'resume' }, id, `Resuming ${name}.`)} aria-label={`Resume ${name}`}>
                      Resume
                    </button>
                  ) : (
                    <button class="btn" disabled={busy} onClick={() => void send({ action: 'pause' }, id, `Pausing ${name}.`)} aria-label={`Pause ${name}`}>
                      Pause
                    </button>
                  )}
                  {!before && (
                    <button
                      class="btn"
                      disabled={busy}
                      onClick={() => void send({ action: 'add_time', minutes: 5 }, id, `Adding 5 minutes for ${name}.`)}
                      aria-label={`+5 min for ${name}`}
                    >
                      +5 min
                    </button>
                  )}
                </div>
              )}
              <div class="row lb-room" role="group" aria-label={`Room log for ${name}`}>
                {shown === 'not_joined' &&
                  (absent.has(id) ? (
                    <button
                      class="btn quiet"
                      disabled={busy}
                      onClick={() => void addEntry(id, 'present', `${name} marked present.`)}
                      aria-label={`Mark ${name} present`}
                      data-testid="board-present"
                    >
                      Mark present
                    </button>
                  ) : (
                    <button
                      class="btn quiet"
                      disabled={busy}
                      onClick={() => void addEntry(id, 'absent', `${name} marked absent.`)}
                      aria-label={`Mark ${name} absent`}
                      data-testid="board-absent"
                    >
                      Mark absent
                    </button>
                  ))}
                <button
                  class="btn quiet"
                  aria-expanded={noting === id}
                  onClick={() => {
                    setNoting(noting === id ? null : id);
                    setNoteText('');
                  }}
                  aria-label={`Note an incident for ${name}`}
                  data-testid="board-incident"
                >
                  Note incident
                </button>
              </div>
              {noting === id && (
                <form
                  class="lb-incident"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addEntry(id, 'incident', `Incident noted for ${name}.`, noteText.trim()).then((ok) => ok && setNoting(null));
                  }}
                  data-testid="board-incident-form"
                >
                  <div class="lb-reasons" role="group" aria-label="What happened">
                    {INCIDENT_REASONS.map((r) => (
                      <button type="button" key={r} class="filter-chip" aria-pressed={noteText === r} onClick={() => setNoteText(r)}>
                        {r}
                      </button>
                    ))}
                  </div>
                  <label class="sr-only" for={`incident-${id}`}>
                    What happened, for {name}
                  </label>
                  <input
                    id={`incident-${id}`}
                    type="text"
                    maxLength={MAX_NOTE}
                    placeholder="What happened"
                    value={noteText}
                    onInput={(e) => setNoteText((e.target as HTMLInputElement).value)}
                    data-testid="board-incident-text"
                  />
                  <div class="row">
                    <button class="btn primary" type="submit" disabled={busy || !noteText.trim()} data-testid="board-incident-save">
                      Save
                    </button>
                    <button class="btn quiet" type="button" onClick={() => setNoting(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>

      {entries.length > 0 && (
        <details class="lb-log" data-testid="board-log">
          <summary>Room log ({entries.length})</summary>
          <ol reversed>
            {[...entries].reverse().map((e) => (
              <li key={e.id} data-testid="board-log-entry">
                <span class="mono small muted">
                  {new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
                </span>{' '}
                {entryText(e, nameOf(e.studentId))}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}

/** One waiting candidate's settings, checked and changed by the invigilator; their computer applies them at once. */
function BoardSettings({ name, access, onSave, onCancel }: { name: string; access: AccessProfile; onSave: (a: AccessProfile) => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState<AccessProfile>(access);
  useEffect(() => {
    ref.current?.showModal?.();
  }, []);
  return (
    <dialog ref={ref} class="lb-settings" aria-labelledby="lb-settings-title" onClose={onCancel} data-testid="board-settings-dialog">
      <form
        method="dialog"
        class="stack"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(value);
        }}
      >
        <h2 id="lb-settings-title">Settings for {name}</h2>
        <AccessFields value={value} onChange={setValue} legend="Display and reading" testid="board-access" />
        <div class="row">
          <button class="btn primary" type="submit" data-testid="board-settings-save">
            Apply now
          </button>
          <button class="btn" type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
