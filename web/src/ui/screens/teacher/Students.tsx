import { useEffect, useRef, useState } from 'preact/hooks';
import { accessSummary } from '@shared/access';
import type { Student } from '@shared/centre';
import { LANG_CODES, LANGS } from '@shared/langs';
import { centreApi } from '../../../api';
import { dobText } from '../../../state/centre';
import { useVoiceNav } from '../../../state/voice-nav';
import { AccessFields } from '../../components/AccessFields';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { problem, useLoad } from '../../useLoad';

type Draft = Omit<Student, 'id'> & { id?: string };

/** The class list: who sits exams, and which allowances each student has. */
export function Students() {
  const students = useLoad(() => centreApi.students());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = students.data ?? [];
  const groups = [...new Set(list.map((s) => s.group))];

  const blank = (): Draft => ({ name: '', roll: '', group: list.at(-1)?.group ?? '10 A', compensatory: false, lang: 'en' });

  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      if (draft.id) await centreApi.saveStudent(draft as Student);
      else await centreApi.addStudent(draft);
      setDraft(null);
      setMsg(null);
      students.reload();
    } catch (e) {
      setMsg(problem(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(s: Student) {
    if (!confirm(`Remove ${s.name} from the class list? Exams that have not started lose them too.`)) return;
    try {
      await centreApi.deleteStudent(s.id);
      students.reload();
    } catch (e) {
      setMsg(problem(e));
    }
  }

  useVoiceNav([{ say: ['add student', 'add a student', 'new student'], hint: 'Add student', run: () => setDraft(blank()) }, { say: ['cancel'], run: () => setDraft(null) }, ...spaceCommands('teacher')], [list]);

  return (
    <SpaceShell role="teacher">
      <PageHead title="Students" sub={students.data ? `${list.length} ${list.length === 1 ? 'student' : 'students'}${groups.length ? ` in ${groups.join(', ')}` : ''}` : undefined}>
        <button class="btn primary" onClick={() => setDraft(blank())} disabled={!!draft && !draft.id} data-testid="add-student">
          <Icon name="plus" /> Add student
        </button>
      </PageHead>
      {(students.error || msg) && (
        <p class="notice error" role="alert">
          {msg ?? students.error}
        </p>
      )}
      {draft && <StudentForm draft={draft} onChange={setDraft} onSave={() => void save()} onCancel={() => setDraft(null)} busy={busy} />}
      {students.data && !list.length && !draft ? (
        <Empty text="No students yet." testid="no-students">
          <button class="btn primary" onClick={() => setDraft(blank())}>
            Add the first student
          </button>
        </Empty>
      ) : (
        list.length > 0 && (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Class list">
            <table class="table" data-testid="students">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Roll number</th>
                  <th scope="col">Date of birth</th>
                  <th scope="col">Class</th>
                  <th scope="col">Allowances</th>
                  <th scope="col">Language</th>
                  <th scope="col">
                    <span class="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((s) => (
                  <tr key={s.id} data-testid="student-row">
                    <th scope="row">{s.name}</th>
                    <td class="mono">{s.roll}</td>
                    <td>{s.dob ? dobText(s.dob) : <span class="faint">Not set</span>}</td>
                    <td>{s.group}</td>
                    <td data-testid="student-access-summary">
                      {s.compensatory || accessSummary(s.access).length ? (
                        <span class="tags cell-tags">
                          {s.compensatory && <span class="tag">20 min per hour</span>}
                          {accessSummary(s.access).map((t) => (
                            <span class="tag" key={t}>
                              {t}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span class="faint">None</span>
                      )}
                    </td>
                    <td>{LANGS[s.lang]?.name ?? s.lang}</td>
                    <td class="cell-actions">
                      <button class="link-btn" onClick={() => setDraft({ ...s })} aria-label={`Edit ${s.name}`}>
                        Edit
                      </button>
                      <button class="link-btn" onClick={() => void remove(s)} aria-label={`Remove ${s.name}`}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </SpaceShell>
  );
}

function StudentForm({ draft, onChange, onSave, onCancel, busy }: { draft: Draft; onChange: (d: Draft) => void; onSave: () => void; onCancel: () => void; busy: boolean }) {
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), [draft.id]);
  const set = (change: Partial<Draft>) => onChange({ ...draft, ...change });
  return (
    <form
      class="card student-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      data-testid="student-form"
    >
      <h2>{draft.id ? `Edit ${draft.name}` : 'Add a student'}</h2>
      <div class="form-grid">
        <label class="field">
          Name
          <input ref={first} type="text" value={draft.name} onInput={(e) => set({ name: e.currentTarget.value })} autocomplete="off" data-testid="student-name" />
        </label>
        <label class="field">
          Roll number
          <input type="text" value={draft.roll} onInput={(e) => set({ roll: e.currentTarget.value })} autocomplete="off" data-testid="student-roll" />
        </label>
        <label class="field">
          Date of birth
          <input
            type="date"
            value={draft.dob ?? ''}
            max={new Date().toISOString().slice(0, 10)}
            onInput={(e) => set({ dob: e.currentTarget.value })}
            data-testid="student-dob"
          />
        </label>
        <label class="field">
          Class
          <input type="text" value={draft.group} onInput={(e) => set({ group: e.currentTarget.value })} autocomplete="off" />
        </label>
        <label class="field">
          Answer language
          <select value={draft.lang} onChange={(e) => set({ lang: e.currentTarget.value as Student['lang'] })}>
            {LANG_CODES.map((l) => (
              <option key={l} value={l}>
                {LANGS[l].name}
                {l !== 'en' ? ` · ${LANGS[l].native}` : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label class="toggle">
        <input type="checkbox" checked={draft.compensatory} onChange={(e) => set({ compensatory: e.currentTarget.checked })} data-testid="student-comp" />
        Compensatory time (20 minutes per hour)
      </label>
      <AccessFields value={draft.access} onChange={(access) => set({ access })} testid="student-access" />
      <div class="row">
        <button class="btn primary" type="submit" disabled={busy || !draft.name.trim() || !draft.roll.trim() || !draft.group.trim()} data-testid="student-save">
          {draft.id ? 'Save' : 'Add student'}
        </button>
        <button class="btn" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
