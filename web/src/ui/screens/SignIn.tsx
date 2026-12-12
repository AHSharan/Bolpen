import { useState } from 'preact/hooks';
import type { Student } from '@shared/centre';
import { centreApi } from '../../api';
import { navigate } from '../../router';
import { DEMO_STAFF, Role, signIn } from '../../state/account';
import { engine } from '../../state/exam';
import { editDistance } from '../../interpreter/fuzzy';
import { findByName, navConfirm, useVoiceNav } from '../../state/voice-nav';
import { AppHeader, SPACES } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { VoiceBar } from '../components/VoiceBar';
import { useLoad } from '../useLoad';

const SUB: Record<Role, string> = {
  student: 'Choose your name to see your exams and notebooks.',
  teacher: 'Papers, students, exams and results.',
  invigilator: 'Runs the exam room.',
};

/** The demo sign-in for each space: students pick their name, staff use the demo account. */
export function SignIn({ role }: { role: Role }) {
  return (
    <div class={`signin accent-${role}`}>
      <main class={`screen narrow signin-main${role === 'student' ? ' has-voicebar' : ''}`}>
        <AppHeader />
        <div class="card signin-card" data-testid={`signin-${role}`}>
          <span class="signin-role">
            <Icon name={SPACES[role].icon} />
            {SPACES[role].name}
          </span>
          {role === 'student' ? <PickStudent /> : <StaffSignIn role={role} />}
        </div>
        {/* Students start voice from the bar; staff see it only while listening. */}
        {(role === 'student' || engine.state.value !== 'off') && (
          <>
            {role !== 'student' && <div class="voicebar-spacer" aria-hidden="true" />}
            <VoiceBar />
          </>
        )}
        <p class="signin-note small muted">
          Demo sign-in: no passwords, and nothing leaves this computer.{' '}
          <button class="link-btn small" onClick={() => navigate('/')}>
            Not you? Go back
          </button>
        </p>
      </main>
    </div>
  );
}

/** The student whose name is within a couple of letters of what was heard, if one is clearly nearest. */
function closest(students: Student[], said: string): Student | null {
  const k = said.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
  if (k.length < 3) return null;
  const scored = students.map((s) => ({ s, d: editDistance([...k], [...s.name.toLowerCase()]) })).sort((a, b) => a.d - b.d);
  const limit = Math.max(2, Math.floor(k.length / 5));
  if (!scored.length || scored[0].d > limit) return null;
  return scored[1] && scored[1].d === scored[0].d ? null : scored[0].s;
}

function PickStudent() {
  const { data: students, error, reload } = useLoad(() => centreApi.students());
  const [filter, setFilter] = useState('');
  const pick = (s: Student) => signIn({ role: 'student', name: s.name, studentId: s.id, roll: s.roll, group: s.group });
  const guest = () => signIn({ role: 'student', name: 'Guest' });

  useVoiceNav(
    [
      // "I am …" goes through the next command, so a name heard slightly off gets a "Did you mean" instead of a wrong sign-in.
      ...(students ?? []).map((s) => ({ say: [s.name], run: () => pick(s) })),
      {
        sayWith: ['i am', "i'm", 'my name is', 'this is', 'sign in as'],
        hint: 'I am …',
        run: (rest: string) => {
          const f = findByName(students ?? [], (s) => s.name, rest);
          if (f.item) return void pick(f.item);
          if (f.many) return `Which one: ${f.many.map((s) => s.name).join(' or ')}? Say your full name.`;
          // A name heard slightly off ("kabeer" for "Kabir"): offer the nearest one, and wait for a yes.
          const close = closest(students ?? [], rest);
          if (close) {
            const text = `Did you mean ${close.name}? Say "yes" or "no".`;
            navConfirm.value = { text, yesWords: ['yes', 'yes it is'], yes: () => pick(close) };
            return text;
          }
          return `"${rest}" is not on the class list. Say your name as the teacher wrote it.`;
        },
      },
      { say: ['guest', 'continue as a guest', 'sign in as a guest'], hint: 'Continue as a guest', run: guest },
    ],
    [students],
  );

  const shown = (students ?? []).filter((s) => !filter || `${s.name} ${s.roll}`.toLowerCase().includes(filter.toLowerCase()));
  const groups = [...new Set(shown.map((s) => s.group))];
  return (
    <>
      <h1>Who are you?</h1>
      <p class="muted">{SUB.student} Say your name, or choose it.</p>
      {error && (
        <div class="notice error" role="alert">
          {error}{' '}
          <button class="link-btn" onClick={reload}>
            Try again
          </button>
        </div>
      )}
      {students && students.length > 8 && (
        <label class="field">
          Find your name
          <input type="text" value={filter} onInput={(e) => setFilter(e.currentTarget.value)} autocomplete="off" />
        </label>
      )}
      {groups.map((g) => (
        <section key={g} class="pick-group" aria-label={`Class ${g}`}>
          <h2 class="pick-group-name">Class {g}</h2>
          <ul class="pick-list">
            {shown
              .filter((s) => s.group === g)
              .map((s) => (
                <li key={s.id}>
                  <button class="pick" onClick={() => pick(s)} data-testid="signin-pick" data-id={s.id}>
                    <span class="avatar" aria-hidden="true">
                      {s.name
                        .split(' ')
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join('')}
                    </span>
                    <span class="pick-name">{s.name}</span>
                    <span class="pick-roll mono">{s.roll}</span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {students && !students.length && <p class="muted">The class list is empty. Ask your teacher to add you.</p>}
      <div>
        <button class="link-btn" onClick={guest} data-testid="signin-guest">
          Not on the list? Continue as a guest
        </button>
      </div>
    </>
  );
}

function StaffSignIn({ role }: { role: Exclude<Role, 'student'> }) {
  const staff = DEMO_STAFF[role];
  const [email, setEmail] = useState(staff.email);
  const go = () => signIn({ role, name: email.trim() === staff.email || !email.trim() ? staff.name : email.trim().split('@')[0], email: email.trim() || staff.email });
  useVoiceNav([{ say: ['sign in', 'log in', 'sign me in', 'continue'], hint: 'Sign in', run: go }], [email]);
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <div>
        <h1>Sign in</h1>
        <p class="muted" style={{ margin: 0 }}>
          {SUB[role]}
        </p>
      </div>
      <label class="field">
        Email
        <input type="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} autocomplete="off" data-testid="signin-email" />
      </label>
      <button class="btn primary big" type="submit" data-testid="signin-submit">
        Sign in
        <Icon name="arrow" />
      </button>
      <p class="small muted" style={{ margin: 0 }}>
        Demo account: {staff.name}
      </p>
    </form>
  );
}
