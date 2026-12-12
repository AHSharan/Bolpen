import { useEffect, useRef, useState } from 'preact/hooks';
import { centreApi } from '../../../api';
import { navigate } from '../../../router';
import { dateTimeInputs, fromInputs, nextQuarter, whenText } from '../../../state/centre';
import { saved, supportNeeds } from '../../../state/teacher';
import { compensatoryMinutes } from '../../../state/setup';
import { findByName, useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { problem, useLoad } from '../../useLoad';
import './teacher.css';

/** Setting an exam: which paper, for whom, when, for how long, and with which allowances. */
export function NewExam() {
  const papers = useLoad(() => centreApi.papers());
  const students = useLoad(() => centreApi.students());
  const start = dateTimeInputs(nextQuarter());
  const [paperId, setPaperId] = useState(() => new URLSearchParams(location.search).get('paper') ?? '');
  const [title, setTitle] = useState('');
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [duration, setDuration] = useState(60);
  const [comp, setComp] = useState(true);
  const [locked, setLocked] = useState(true);
  const [camera, setCamera] = useState(false);
  const [calculator, setCalculator] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const allPapers = papers.data ?? [];
  const all = students.data ?? [];
  const paper = allPapers.find((p) => p.id === paperId);
  // The first paper is chosen when none was asked for; every student is chosen to begin with.
  const touched = useRef(false);
  useEffect(() => {
    if (allPapers.length) setPaperId((cur) => cur || allPapers[0].id);
  }, [allPapers.length]);
  useEffect(() => {
    if (all.length && !touched.current) setChosen(new Set(all.map((s) => s.id)));
  }, [all.length]);

  const groups = [...new Set(all.map((s) => s.group))];
  const allChosen = all.length > 0 && chosen.size === all.length;
  const withComp = all.filter((s) => chosen.has(s.id) && s.compensatory).length;
  const when = fromInputs(date, time);
  const ready = !!paper && chosen.size > 0 && !Number.isNaN(when.getTime()) && duration >= 5 && duration <= 360;

  const choose = (ids: Iterable<string>) => {
    touched.current = true;
    setChosen(new Set(ids));
  };
  const toggle = (id: string, on: boolean) => {
    touched.current = true;
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    setChosen(next);
  };

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const e = await centreApi.addExam({
        paperId: paper!.id,
        title: title.trim() || paper!.title,
        studentIds: all.filter((s) => chosen.has(s.id)).map((s) => s.id),
        startsAt: when.toISOString(),
        durationMin: duration,
        compensatory: comp,
        fullStopsOnPauses: true,
        locked,
        camera,
        calculator,
      });
      saved('exam', e, `Set "${e.title}" for ${whenText(e.startsAt)}.`);
      navigate('/teacher/exams');
    } catch (err) {
      setMsg(problem(err));
      setBusy(false);
    }
  }

  useVoiceNav(
    [
      {
        say: ['set exam', 'set the exam', 'save', 'save exam'],
        hint: 'Set exam',
        run: () => (ready ? void save() : 'Choose a paper and at least one student first.'),
      },
      { say: ['select all', 'choose all', 'everyone', 'all students'], hint: 'Select all', run: () => choose(all.map((s) => s.id)) },
      { say: ['select none', 'clear', 'nobody'], run: () => choose([]) },
      {
        sayWith: ['add', 'select', 'choose'],
        run: (rest) => {
          const f = findByName(all, (s) => s.name, rest);
          if (!f.item) return `"${rest}" is not on the class list.`;
          toggle(f.item.id, true);
          return `${f.item.name} added.`;
        },
      },
      {
        sayWith: ['remove', 'deselect', 'leave out'],
        run: (rest) => {
          const f = findByName(all, (s) => s.name, rest);
          if (!f.item) return `"${rest}" is not on the class list.`;
          toggle(f.item.id, false);
          return `${f.item.name} left out.`;
        },
      },
      { say: ['cancel'], run: () => navigate('/teacher/exams') },
      ...spaceCommands('teacher'),
    ],
    [ready, all, chosen, paperId, title, date, time, duration, comp, locked, camera, calculator],
  );

  return (
    <SpaceShell role="teacher">
      <PageHead title="Set an exam">
        <button class="btn" onClick={() => navigate('/teacher/exams')}>
          Cancel
        </button>
      </PageHead>
      {(papers.error || students.error) && (
        <p class="notice error" role="alert">
          {papers.error ?? students.error}
        </p>
      )}
      <form
        class="exam-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <section class="card stack" aria-labelledby="f-paper">
          <h2 id="f-paper">Paper</h2>
          {papers.data && !allPapers.length ? (
            <p>
              No papers yet.{' '}
              <button class="link-btn" type="button" onClick={() => navigate('/teacher/papers/new')}>
                Make a paper
              </button>
            </p>
          ) : (
            <div class="form-grid">
              <label class="field">
                Question paper
                <select value={paperId} onChange={(e) => setPaperId(e.currentTarget.value)} data-testid="exam-paper">
                  {allPapers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <label class="field">
                Exam name
                <input
                  type="text"
                  value={title}
                  placeholder={paper?.title ?? ''}
                  onInput={(e) => setTitle(e.currentTarget.value)}
                  autocomplete="off"
                  data-testid="exam-title"
                />
              </label>
            </div>
          )}
        </section>

        <section class="card stack" aria-labelledby="f-students">
          <div class="row">
            <h2 id="f-students" style={{ margin: 0 }}>
              Students
            </h2>
            <span class="spacer" />
            <span class="count" data-testid="chosen-count">
              {chosen.size} of {all.length} selected
            </span>
          </div>
          <label class="toggle select-all">
            <input type="checkbox" checked={allChosen} onChange={(e) => choose(e.currentTarget.checked ? all.map((s) => s.id) : [])} data-testid="select-all" />
            Select all
          </label>
          {groups.map((g) => (
            <fieldset key={g} class="pick-students">
              <legend>Class {g}</legend>
              <div class="check-grid">
                {all
                  .filter((s) => s.group === g)
                  .map((s) => (
                    <label key={s.id} class="check-card">
                      <input type="checkbox" checked={chosen.has(s.id)} onChange={(e) => toggle(s.id, e.currentTarget.checked)} data-testid="exam-student" />
                      <span>
                        <span class="check-name">{s.name}</span>
                        <span class="faint small mono"> {s.roll}</span>
                        {/* Every need on the student's record, so nobody's support is a surprise on the day. */}
                        {supportNeeds(s).length > 0 && (
                          <span class="need-tags" data-testid="student-needs">
                            {supportNeeds(s).map((t) => (
                              <span class="tag" key={t}>
                                {t}
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
              </div>
            </fieldset>
          ))}
        </section>

        <section class="card stack" aria-labelledby="f-when">
          <h2 id="f-when">When and how long</h2>
          <div class="form-grid three">
            <label class="field">
              Date
              <input type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} data-testid="exam-date" />
            </label>
            <label class="field">
              Start time
              <input type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)} data-testid="exam-time" />
            </label>
            <label class="field">
              Duration (minutes)
              <input
                type="number"
                min={5}
                max={360}
                value={duration}
                onInput={(e) => setDuration(Number(e.currentTarget.value) || 0)}
                data-testid="exam-duration"
              />
            </label>
          </div>
        </section>

        <section class="card stack" aria-labelledby="f-rules">
          <h2 id="f-rules">Exam settings</h2>
          <label class="toggle">
            <input type="checkbox" checked={comp} onChange={(e) => setComp(e.currentTarget.checked)} data-testid="exam-comp" />
            <span>
              Compensatory time
              <span class="toggle-note">
                +{compensatoryMinutes(duration, true)} min for {withComp} {withComp === 1 ? 'student' : 'students'} whose record says so
              </span>
            </span>
          </label>
          <label class="toggle">
            <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.currentTarget.checked)} data-testid="exam-lock" />
            <span>Lock mode</span>
          </label>
          <label class="toggle">
            <input type="checkbox" checked={camera} onChange={(e) => setCamera(e.currentTarget.checked)} data-testid="exam-camera" />
            <span>Camera</span>
          </label>
          <label class="toggle">
            <input type="checkbox" checked={calculator} onChange={(e) => setCalculator(e.currentTarget.checked)} data-testid="exam-calculator" />
            <span>
              Calculator allowed
              <span class="toggle-note">A scientific calculator on screen, as in GATE. Every sum goes in the record.</span>
            </span>
          </label>
        </section>

        {msg && (
          <p class="notice error" role="alert">
            {msg}
          </p>
        )}
        <div class="form-foot">
          <span class="muted small">
            {chosen.size} {chosen.size === 1 ? 'student' : 'students'} · {paper?.title ?? 'no paper'}
          </span>
          <button class="btn primary big" type="submit" disabled={!ready || busy} data-testid="assign-exam">
            <Icon name="check" /> Set exam
          </button>
        </div>
      </form>
    </SpaceShell>
  );
}
