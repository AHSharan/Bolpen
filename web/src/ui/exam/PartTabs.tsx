import { partsOf, placeOf, tabsOf } from '@shared/parts';
import type { Paper } from '@shared/paper';
import { hasAnswer } from '../../state/editor';
import { goToQuestion, session } from '../../state/exam';
import { examLang, stringsFor } from '../i18n';
import './parts.css';

/**
 * The paper's parts under the header, as in JEE Main: Physics, Chemistry, Mathematics, with how
 * many questions of each are answered, and the section the student is in. Nothing on a paper
 * without parts. "Go to chemistry" and "part B" do the same.
 */
export function PartTabs() {
  const s = session.value;
  if (!s) return null;
  const tabs = tabsOf(s.paper);
  if (tabs.length < 2) return null;
  const tr = stringsFor(examLang(s.paper));
  const q = s.paper.questions[s.ui.current];
  const place = placeOf(s.paper, q.id);
  const parts = partsOf(s.paper);
  const here = parts.length > 1 ? parts[place.part].sections[place.section].title : '';
  return (
    <nav class="part-tabs" aria-label={tr.partsLabel} data-testid="part-tabs">
      <ul>
        {tabs.map((t, i) => {
          const on = t.questions.includes(q.id);
          const done = t.questions.filter((id) => hasAnswer(s.paper.questions.find((x) => x.id === id)!, s.answers[id])).length;
          return (
            <li key={i}>
              <button
                class={on ? 'on' : ''}
                aria-current={on ? 'true' : undefined}
                // Its name is what it shows, "Physics 2/6"; what the numbers mean is said after it.
                title={tr.answeredOf(done, t.questions.length)}
                onClick={() => void goToQuestion(s.paper.questions.findIndex((x) => x.id === t.questions[0]))}
                data-testid={`part-tab-${i + 1}`}
              >
                <span class="part-tab-name">{t.title}</span>{' '}
                <span class="part-tab-count">
                  {done}/{t.questions.length}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {here && (
        <p class="part-here" data-testid="section-name">
          {here}
        </p>
      )}
    </nav>
  );
}

/** The printed instructions, before the first question of the part or section they are for. */
export function SectionNote({ paper, questionId }: { paper: Paper; questionId: string }) {
  const { part, section } = placeOf(paper, questionId);
  const p = paper.parts?.[part];
  const s = p?.sections[section];
  if (!p || s?.questions[0] !== questionId) return null;
  const notes = [section === 0 ? p.instructions : undefined, s.instructions].filter(Boolean);
  if (!notes.length) return null;
  return (
    <p class="section-note" data-testid="section-note">
      {notes.join(' ')}
    </p>
  );
}
