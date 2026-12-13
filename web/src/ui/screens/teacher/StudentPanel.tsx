import { useEffect, useRef, useState } from 'preact/hooks';
import { accessSummary } from '@shared/access';
import type { Student } from '@shared/centre';
import { LANG_CODES, LANGS, type Lang } from '@shared/langs';
import { centreApi } from '../../../api';
import { compensatoryMinutes } from '../../../state/setup';
import { answerLangs } from '../../../state/students-filter';
import { problem } from '../../useLoad';

// One student's exam support, beside the class list: extra time, a scribe, reading help, the
// languages they may answer in, and the certificate it rests on. Large print, colours and the
// other display settings stay in the student's Edit form (AccessFields).

type Scribe = NonNullable<Student['scribe']>;
type CertificateKind = NonNullable<Student['certificate']>['kind'];

/** The support as the panel edits it. */
interface Support {
  compensatory: boolean;
  scribe: Scribe | '';
  readingHelp: boolean;
  /** Ticked languages, the preferred one first. */
  langs: Lang[];
  certificate: CertificateKind | '';
  note: string;
}

const fromStudent = (s: Student): Support => ({
  compensatory: s.compensatory,
  scribe: s.scribe ?? '',
  readingHelp: !!s.readingHelp,
  langs: answerLangs(s),
  certificate: s.certificate?.kind ?? '',
  note: s.certificate?.note ?? '',
});

const SCRIBES: { value: Scribe | ''; label: string; hint?: string }[] = [
  { value: '', label: 'No scribe' },
  { value: 'person', label: 'A scribe writes for the student', hint: 'A person in the room writes what the student says.' },
  { value: 'bolpen', label: 'Bolpen is the scribe', hint: 'The student speaks; Bolpen writes exactly what they say.' },
];

const CERTIFICATES: { value: CertificateKind; label: string }[] = [
  { value: 'udid', label: 'UDID card' },
  { value: 'medical', label: 'Medical certificate' },
  { value: 'other', label: 'Other' },
];

const NOTE_MAX = 60;

/** The extra-time rule in words, the worked minutes from the same sum the exam computer uses. */
function extraTimeRule(): string {
  const m = (min: number) => compensatoryMinutes(min, true);
  return `20 minutes for every hour of the exam, at least 5 minutes: 30 min exam → ${m(30)} min, 1 hour → ${m(60)} min, 3 hours → ${m(180)} min.`;
}

export function StudentPanel({
  student,
  onSaved,
  onClose,
  onEditDisplay,
}: {
  student: Student;
  onSaved: (s: Student) => void;
  onClose: () => void;
  onEditDisplay: () => void;
}) {
  const [v, setV] = useState<Support>(() => fromStudent(student));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const id = student.id;
  const display = accessSummary(student.access);

  // Opened: focus moves into the panel. Escape anywhere on the page closes it (not inside another dialog).
  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || (e.target instanceof Element && e.target.closest('[aria-modal="true"]'))) return;
      e.preventDefault();
      close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const set = (change: Partial<Support>) => {
    setV({ ...v, ...change });
    setSaved(false);
  };
  const tick = (l: Lang, on: boolean) => set({ langs: on ? [...v.langs, l] : v.langs.filter((x) => x !== l) });

  async function save(e: Event) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      // The whole record, with null for support taken away: a missing field keeps what is stored (shared/centre.ts).
      const body = {
        ...student,
        compensatory: v.compensatory,
        lang: v.langs[0],
        answerLangs: v.langs,
        scribe: v.scribe || null,
        readingHelp: v.readingHelp,
        certificate: v.certificate ? { kind: v.certificate, note: v.note.trim() || undefined } : null,
      };
      const next = await centreApi.saveStudent(body as unknown as Student);
      onSaved(next);
      setV(fromStudent(next));
      setSaved(true);
    } catch (err) {
      setError(problem(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section class="st-panel" role="dialog" aria-labelledby={`st-panel-title-${id}`} tabIndex={-1} ref={box} data-testid="student-panel">
      <header class="st-panel-head">
        <div>
          <p class="st-label">Exam support</p>
          <h2 id={`st-panel-title-${id}`}>{student.name}</h2>
          <p class="st-panel-sub mono">
            {student.roll} · {student.group}
          </p>
        </div>
        <button type="button" class="btn quiet st-close" onClick={onClose} data-testid="student-panel-close">
          Close
        </button>
      </header>

      <form class="st-panel-form" onSubmit={(e) => void save(e)}>
        <section class="st-sec" aria-labelledby={`st-extra-${id}`}>
          <h3 class="st-label" id={`st-extra-${id}`}>
            Extra time
          </h3>
          <label class="toggle">
            <input
              type="checkbox"
              checked={v.compensatory}
              onChange={(e) => set({ compensatory: e.currentTarget.checked })}
              data-testid="student-panel-extra"
            />
            Give extra time
          </label>
          <p class="st-rule" data-testid="student-panel-rule">
            {extraTimeRule()}
          </p>
        </section>

        <fieldset class="st-sec">
          <legend class="st-label">Scribe</legend>
          <div class="st-options">
            {SCRIBES.map((o) => (
              <label class="st-radio" key={o.value}>
                <input
                  type="radio"
                  name={`st-scribe-${id}`}
                  value={o.value}
                  checked={v.scribe === o.value}
                  onChange={() => set({ scribe: o.value })}
                  data-testid={`student-panel-scribe-${o.value || 'none'}`}
                />
                <span>
                  {o.label}
                  {o.hint && <small>{o.hint}</small>}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <section class="st-sec" aria-labelledby={`st-reading-${id}`}>
          <h3 class="st-label" id={`st-reading-${id}`}>
            Reading help
          </h3>
          <label class="toggle">
            <input
              type="checkbox"
              checked={v.readingHelp}
              onChange={(e) => set({ readingHelp: e.currentTarget.checked })}
              data-testid="student-panel-reading"
            />
            Read the paper aloud
          </label>
          <p class="st-hint">
            Large print, colours and Bolpen reading each question aloud are display settings
            {display.length ? ` (now: ${display.join(', ')})` : ''}.{' '}
            <button type="button" class="link-btn st-inline" onClick={onEditDisplay} data-testid="student-panel-display">
              Change display settings
            </button>
          </p>
        </section>

        <fieldset class="st-sec">
          <legend class="st-label">Answer languages</legend>
          <ul class="st-langs">
            {LANG_CODES.map((l) => {
              const on = v.langs.includes(l);
              const preferred = v.langs[0] === l;
              return (
                <li class="st-lang" key={l}>
                  <label>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={on && v.langs.length === 1}
                      onChange={(e) => tick(l, e.currentTarget.checked)}
                      data-testid={`student-panel-lang-${l}`}
                    />
                    <span lang={l}>{LANGS[l].native}</span>
                    {l !== 'en' && <span class="st-lang-en">{LANGS[l].name}</span>}
                  </label>
                  {preferred ? (
                    <span class="st-pref">Preferred</span>
                  ) : (
                    on && (
                      <button
                        type="button"
                        class="link-btn st-inline"
                        onClick={() => set({ langs: [l, ...v.langs.filter((x) => x !== l)] })}
                        aria-label={`Make preferred: ${LANGS[l].name}`}
                      >
                        Make preferred
                      </button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        </fieldset>

        <fieldset class="st-sec">
          <legend class="st-label">Certificate</legend>
          <div class="st-cert">
            <label class="field">
              Kind
              <select
                value={v.certificate}
                onChange={(e) => set({ certificate: e.currentTarget.value as CertificateKind | '' })}
                data-testid="student-panel-cert"
              >
                <option value="">No certificate</option>
                {CERTIFICATES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            {v.certificate && (
              <label class="field">
                Reference
                <input
                  type="text"
                  value={v.note}
                  maxLength={NOTE_MAX}
                  placeholder="UDID on file"
                  autocomplete="off"
                  onInput={(e) => set({ note: e.currentTarget.value })}
                  aria-describedby={`st-cert-hint-${id}`}
                  data-testid="student-panel-cert-note"
                />
              </label>
            )}
          </div>
          <p class="st-hint" id={`st-cert-hint-${id}`}>
            A short reference only, such as “UDID on file” (at most {NOTE_MAX} characters). The certificate itself stays in the school office.
          </p>
        </fieldset>

        {error && (
          <p class="notice error" role="alert">
            {error}
          </p>
        )}
        <div class="st-panel-foot">
          <button class="btn primary" type="submit" disabled={busy} data-testid="student-panel-save">
            Save
          </button>
          <span class="st-saved" role="status" data-testid="student-panel-status">
            {saved ? 'Saved' : ''}
          </span>
        </div>
      </form>
    </section>
  );
}
