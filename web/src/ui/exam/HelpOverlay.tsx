import { useEffect } from 'preact/hooks';
import { commandPhrases } from '../../interpreter/commands';
import { helpOpen } from '../../state/exam';

const GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Moving around', ids: ['next', 'prev', 'read_question', 'review', 'submit'] },
  { title: 'Writing', ids: ['new_paragraph', 'new_line', 'spell', 'end_spell', 'language'] },
  { title: 'Fixing', ids: ['undo', 'redo', 'scratch', 'delete_sentence', 'delete_word', 'check_words', 'clear'] },
  { title: 'Listening and reading', ids: ['read_answer', 'read_last', 'pause', 'resume', 'time_left', 'slower', 'faster'] },
  { title: 'Modes and display', ids: ['mode', 'bigger', 'smaller', 'focus', 'help', 'close_help'] },
  { title: 'Editing anywhere', ids: [] },
  { title: 'Maths', ids: ['next_step', 'read_equation', 'delete_term'] },
];

const EXTRA: Record<string, string[]> = {
  Writing: ['full stop · comma · question mark · open bracket … close bracket', 'poorn viram (।) · alpviram (,)', 'literally full stop (writes the words)'],
  'Moving around': ['go to question 3 · prashn teen par jao · प्रश्न तीन पर जाओ'],
  Fixing: ['replace X with Y · X ki jagah Y likho', 'delete X · X hatao'],
  'Editing anywhere': [
    'move after X · move before X · go to the end · go to sentence 2',
    'insert X after Y · insert X before Y · Y ke baad X likho',
    'select X, then: delete that · replace that with Y · correct that',
    'correct X (shows other guesses; say a number)',
    'read sentence 2 · delete sentence 2',
    'when a word appears twice, numbers appear: say the number',
  ],
  Maths: ['x square plus 2 x minus 15 equals 0', 'a plus b whole square', 'under root … end root', '… all over 2 a', 'sin square theta', 'H 2 O · gives'],
};

export function HelpOverlay() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (helpOpen.value = false);
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  if (!helpOpen.value) return null;
  const all = commandPhrases();
  return (
    <div class="overlay" role="dialog" aria-modal="true" aria-label="What you can say" onClick={(e) => e.target === e.currentTarget && (helpOpen.value = false)}>
      <div class="panel">
        <div class="row" style={{ marginBottom: '14px' }}>
          <h2 style={{ margin: 0 }}>What you can say</h2>
          <span class="spacer" />
          <button class="btn" onClick={() => (helpOpen.value = false)} autoFocus>
            Close (say "close help")
          </button>
        </div>
        <p class="small muted">Commands work only when said on their own. Start with "Bolpen" if you like. Anything else is written as your answer.</p>
        <div class="help-grid">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3>{g.title}</h3>
              <ul>
                {g.ids.flatMap((id) =>
                  all
                    .filter((c) => c.id === id)
                    .map((c) => (
                      <li key={c.phrases[0]}>
                        <strong>{c.phrases[0]}</strong>
                        <span class="alt"> · {c.phrases.slice(1, 4).join(' · ')}</span>
                      </li>
                    )),
                )}
                {(EXTRA[g.title] ?? []).map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          ))}
          <section>
            <h3>Diagrams</h3>
            <ul>
              {[
                'point P at C3',
                'line from A to B · line AB 5 centimetres',
                'arrow from A to B · ray from A to B',
                'circle centre O radius 3',
                'rectangle from B2 to F6',
                'label A nucleus · label at D4 aorta',
                'draw axes · x from minus 5 to 5',
                'plot y equals x square minus 4',
                'mark point 2 comma 0',
                'angle ABC 60 degrees · triangle ABC with sides 5 6 7',
                'cell at B2 · resistor at D2 · wire from B2 to F2',
                'box A start · arrow A to B',
                'move P to D5 · delete line AB · clear diagram',
              ].map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
