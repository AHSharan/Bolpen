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
  Writing: [
    'full stop · comma · question mark · open bracket … close bracket',
    'poorn viram (।) · alpviram (,)',
    'literally full stop (writes the words)',
    'science as words: I is proportional to 1 over lambda to the power 4 → I ∝ 1/λ⁴',
    'lambda is approximately 450 nanometres → λ ≈ 450 nm · CO2 → CO₂',
  ],
  'Moving around': ['go to question 3 · prashn teen par jao · प्रश्न तीन पर जाओ'],
  Fixing: ['replace X with Y · change X to Y · X ki jagah Y likho', 'delete X (the one nearest the cursor) · X hatao', 'delete the word before · delete the next word · delete that'],
  'Editing anywhere': [
    'move after X · move before X · go to the end · go to sentence 2',
    'insert X after Y · insert X before Y · Y ke baad X likho',
    'after Y insert X · put X after Y',
    'select X · select sentence 2, then: delete that · replace that with Y · correct that',
    'correct X (shows other guesses; say a number)',
    'read sentence 2 · delete sentence 2',
    'when a word appears twice, numbers appear: say the number',
  ],
  Maths: [
    'x square plus 2 x minus 15 equals 0',
    'words and maths on one line: by Pythagoras theorem comma AC square equals AB square plus BC square',
    'in triangle ABC comma angle B equals 90 degrees',
    'a plus b whole square · under root … end root · … all over 2 a',
    'sin square theta · F is proportional to m a · H 2 O · gives',
  ],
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
                'point P at C3 · point at C3',
                'line from A to B · line AB 5 centimetres · dashed line from B2 to F2',
                'arrow from A to B · ray from A to B',
                'circle centre E5 radius 3 · oval from B3 to H7 · semicircle centre E5 radius 3',
                'rectangle from B2 to F6 · square at B2 side 4 · hexagon centre E5 side 2',
                'shapes are numbered: label line 1 as mirror · label it nucleus · label the resistor R',
                'label A nucleus · write aorta at D4 · label all parts · move label nucleus to D4',
                'grid 15 by 15 · bigger grid · hide the grid · hide numbers',
                'describe the diagram (reads it aloud)',
                'draw axes · x from minus 5 to 5 · plot y equals x square minus 4 · mark point 2 comma 0',
                'angle ABC 60 degrees · mark angle ABC · triangle ABC with sides 5 6 7',
                'cell at B2 · resistor at D2 · wire from B2 to F2',
                'box A start · arrow A to B',
                'move P to D5 · delete line 2 · delete it · clear diagram',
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
