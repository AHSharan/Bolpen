import { useEffect, useRef, useState } from 'preact/hooks';
import type { Student } from '@shared/centre';
import { LANG_CODES, LANGS } from '@shared/langs';
import { centreApi } from '../../../api';
import { dobText } from '../../../state/centre';
import { countText, filterStudents, STUDENT_FILTERS, type StudentFilter } from '../../../state/students-filter';
import { supportNeeds } from '../../../state/teacher';
import { useVoiceNav } from '../../../state/voice-nav';
import { AccessFields } from '../../components/AccessFields';
import { Icon } from '../../components/Icon';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { problem, useLoad } from '../../useLoad';
import { StudentPanel } from './StudentPanel';
import './students.css';

type Draft = Omit<Student, 'id'> & { id?: string };

/** The class list: who sits exams, and the support each student has. One student's support opens in a panel beside it. */
export function Students() {
  const students = useLoad(() => centreApi.students());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<ReadonlySet<StudentFilter>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const supportButtons = useRef(new Map<string, HTMLButtonElement>());
  const list = students.data ?? [];
  const groups = [...new Set(list.map((s) => s.group))];
  const shown = filterStudents(list, query, chosen);
  const open = (openId && list.find((s) => s.id === openId)) || null;

  const blank = (): Draft => ({ name: '', roll: '', group: list.at(-1)?.group ?? '10 A', compensatory: false, lang: 'en' });

  /** Closes the panel and puts focus back on that student's Support button. */
  function closePanel() {
    const id = openId;
    setOpenId(null);
    if (id) supportButtons.current.get(id)?.focus();
  }

  function toggle(f: StudentFilter) {
    const next = new Set(chosen);
    if (next.has(f)) next.delete(f);
    else next.add(f);
    setChosen(next);
  }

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
      if (openId === s.id) setOpenId(null);
      students.reload();
    } catch (e) {
      setMsg(problem(e));
    }
  }

  // A student taken off the list (by another computer) closes their panel.
  useEffect(() => {
    if (openId && students.data && !open) setOpenId(null);
  }, [students.data, openId]);

  useVoiceNav(
    [
      { say: ['add student', 'add a student', 'new student'], hint: 'Add student', run: () => setDraft(blank()) },
      { say: ['cancel'], run: () => setDraft(null) },
      { say: ['close the panel', 'close support'], run: closePanel },
      ...spaceCommands('teacher'),
    ],
    [list, openId],
  );

  return (
    <SpaceShell role="teacher">
      <PageHead
        title="Students"
        sub={students.data ? `${list.length} ${list.length === 1 ? 'student' : 'students'}${groups.length ? ` in ${groups.join(', ')}` : ''}` : undefined}
      >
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
          <div class={`st-body${open ? ' has-panel' : ''}`}>
            <div class="st-list">
              <div class="st-tools">
                <label class="st-search">
                  <span class="st-label">Find a student</span>
                  <input
                    type="search"
                    value={query}
                    onInput={(e) => setQuery(e.currentTarget.value)}
                    placeholder="Name, roll number or class"
                    autocomplete="off"
                    spellcheck={false}
                    data-testid="student-search"
                  />
                </label>
                <div class="st-chips" role="group" aria-labelledby="st-show">
                  <span class="st-label" id="st-show">
                    Show
                  </span>
                  <button type="button" class="st-chip" aria-pressed={chosen.size === 0} onClick={() => setChosen(new Set())} data-testid="student-filter-all">
                    All
                  </button>
                  {STUDENT_FILTERS.map((f) => (
                    <button
                      type="button"
                      class="st-chip"
                      key={f.slug}
                      aria-pressed={chosen.has(f.slug)}
                      onClick={() => toggle(f.slug)}
                      data-testid={`student-filter-${f.slug}`}
                    >
                      {f.label}
                      <span class="st-chip-n">{list.filter(f.has).length}</span>
                    </button>
                  ))}
                </div>
                <p class="st-count" role="status" data-testid="student-count">
                  {countText(shown.length, list.length)}
                </p>
              </div>

              {shown.length ? (
                <div class="table-wrap" tabIndex={0} role="region" aria-label="Class list">
                  <table class="table st-table" data-testid="students">
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col">Roll number</th>
                        <th scope="col" class="st-opt">
                          Class
                        </th>
                        <th scope="col" class="st-opt">
                          Date of birth
                        </th>
                        <th scope="col">Support</th>
                        <th scope="col">
                          <span class="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((s) => {
                        const needs = supportNeeds(s, { certificate: true });
                        const isOpen = s.id === openId;
                        return (
                          <tr
                            key={s.id}
                            class={`st-row${isOpen ? ' is-open' : ''}`}
                            onClick={(e) => {
                              if (!(e.target as Element).closest('button, a, input, select, label')) setOpenId(s.id);
                            }}
                            data-testid="student-row"
                          >
                            <th scope="row">{s.name}</th>
                            <td class="mono">{s.roll}</td>
                            <td class="st-opt">{s.group}</td>
                            <td class="st-opt">{s.dob ? dobText(s.dob) : <span class="st-warn">Not set, cannot log in</span>}</td>
                            <td data-testid="student-access-summary">
                              {needs.length ? (
                                <ul class="st-needs">
                                  {needs.map((t) => (
                                    <li class="st-need" key={t}>
                                      {t}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <span class="faint">None</span>
                              )}
                            </td>
                            <td class="cell-actions">
                              <button
                                class="link-btn st-support"
                                onClick={() => setOpenId(isOpen ? null : s.id)}
                                ref={(el) => {
                                  if (el) supportButtons.current.set(s.id, el);
                                  else supportButtons.current.delete(s.id);
                                }}
                                aria-haspopup="dialog"
                                aria-expanded={isOpen}
                                aria-label={`Support for ${s.name}`}
                                data-testid="student-support"
                              >
                                Support
                              </button>
                              <button class="link-btn" onClick={() => setDraft({ ...s })} aria-label={`Edit ${s.name}`}>
                                Edit
                              </button>
                              <button class="link-btn" onClick={() => void remove(s)} aria-label={`Remove ${s.name}`}>
                                Remove
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p class="st-none" data-testid="students-none">
                  No student matches.{' '}
                  <button
                    type="button"
                    class="link-btn st-inline"
                    onClick={() => {
                      setQuery('');
                      setChosen(new Set());
                    }}
                  >
                    Show everyone
                  </button>
                </p>
              )}
            </div>
            {open && (
              <StudentPanel
                key={open.id}
                student={open}
                onSaved={(next) => students.setData(list.map((x) => (x.id === next.id ? next : x)))}
                onClose={closePanel}
                onEditDisplay={() => {
                  setOpenId(null);
                  setDraft({ ...open });
                }}
              />
            )}
          </div>
        )
      )}
    </SpaceShell>
  );
}

function StudentForm({
  draft,
  onChange,
  onSave,
  onCancel,
  busy,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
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
          <input
            ref={first}
            type="text"
            value={draft.name}
            onInput={(e) => set({ name: e.currentTarget.value })}
            autocomplete="off"
            data-testid="student-name"
          />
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
          Preferred answer language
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
        Extra time (20 minutes per hour of the exam, at least 5 minutes)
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
