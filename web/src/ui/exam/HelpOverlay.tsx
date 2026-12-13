import { useEffect } from 'preact/hooks';
import { commandPhrases } from '../../interpreter/commands';
import { helpOpen, helpTopic, isNotebook, session } from '../../state/exam';
import { inParts } from '../../state/exam-parts';
import { examLang, scriptOf, stringsFor } from '../i18n';
import { PanelVoice } from '../components/PanelVoice';
import { allHints, helpSections, type HintKey } from './hints';

const GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Moving around', ids: ['next', 'prev', 'read_question', 'scroll_down', 'scroll_up', 'review', 'submit'] },
  { title: 'Multiple choice', ids: [] },
  { title: 'Multiple select', ids: [] },
  { title: 'Numerical answer', ids: [] },
  { title: 'Question palette', ids: ['save_next', 'mark_next', 'clear_response', 'status_counts'] },
  { title: 'Writing', ids: ['new_paragraph', 'new_line', 'new_point', 'spell', 'end_spell', 'language'] },
  { title: 'Fixing', ids: ['undo', 'redo', 'scratch', 'delete_sentence', 'delete_word', 'check_words', 'clear'] },
  { title: 'Listening and reading', ids: ['read_answer', 'read_last', 'describe_picture', 'more_detail', 'pause', 'resume', 'time_left', 'slower', 'faster'] },
  { title: 'Modes and display', ids: ['mode', 'bigger', 'smaller', 'focus', 'settings', 'close_settings', 'help', 'close_help'] },
  { title: 'Editing anywhere', ids: [] },
  { title: 'Maths', ids: ['next_step', 'read_equation', 'delete_term'] },
  { title: 'Diagrams', ids: ['describe_diagram', 'shape_numbers', 'clear_diagram'] },
  { title: 'Notebooks', ids: ['new_page', 'close_notebook', 'export_notebook'] },
];

/** Only on a paper in parts. */
const PARTS_LINE = 'go to part B · go to chemistry · next section · section B · भाग ब पर जाओ';

const EXTRA: Record<string, string[]> = {
  'Multiple choice': ['option B · the answer is C · clear my choice'],
  'Multiple select': ['options A and C · add B · remove A'],
  'Numerical answer': ['2.5 · minus 3 point 7 5 · backspace'],
  Writing: [
    'full stop · comma · question mark · open bracket … close bracket',
    'poorn viram (।) · alpviram (,)',
    'literally full stop (writes the words)',
    'science as words: I is proportional to 1 over lambda to the power 4 → I ∝ 1/λ⁴',
    'lambda is approximately 450 nanometres → λ ≈ 450 nm · CO2 → CO₂',
  ],
  'Moving around': ['go to question 3 · prashn teen par jao · प्रश्न तीन पर जाओ'],
  Fixing: [
    'replace X with Y · change X to Y · X ki jagah Y likho',
    'delete X (the one nearest the cursor) · X hatao',
    'delete the word before · delete the next word · delete that',
  ],
  'Editing anywhere': [
    'move after X · move before X · go to the end · go to sentence 2',
    'insert X after Y · insert X before Y · Y ke baad X likho',
    'after Y insert X · put X after Y',
    'select X · select sentence 2, then: delete that · replace that with Y · correct that',
    'correct X (shows other guesses; say a number)',
    'read sentence 2 · delete sentence 2',
    'when a word appears twice, numbers appear: say the number',
  ],
  Diagrams: [
    'point P at C3 · point at C3',
    'line from A to B · line AB 7 centimetres · dashed line from B2 to F2',
    'arrow from A to B · ray from A to B',
    'circle centre E5 radius 3 · oval from B3 to H7 · semicircle centre E5 radius 3',
    'rectangle from B2 to F6 · square at B2 side 4 · hexagon centre E5 side 2',
    'shapes are numbered: label line 1 as mirror · label it nucleus · label the resistor R',
    'label A nucleus · write aorta at D4 · label all parts · move label nucleus to D4',
    'grid 15 by 15 · bigger grid · hide the grid · hide numbers',
    'draw axes · x from minus 5 to 5 · plot y equals 2 x plus 1 · mark point 1 comma 3',
    'angle PQR 40 degrees · mark angle PQR · triangle PQR with sides 5 6 7',
    'cell at C7 · resistor to the right of the cell · ammeter 2 squares below it · switch between B5 and H5',
    'connect them in series · connect the cell to the resistor · voltmeter across the resistor',
    'diode · LED · rheostat · fuse · capacitor · earth · galvanometer · plus cell, battery, bulb, switch, key, ammeter, voltmeter',
    'box A start · arrow A to B',
    'move P to D5 · move it 2 squares right · make it bigger · turn the bulb · delete line 2 · delete it',
  ],
  Notebooks: ['next page · previous page · go to page 3', 'rename page to photosynthesis', 'export (print or save as PDF) · close notebook'],
  Maths: [
    'y equals 3 x plus 4',
    'words and maths on one line: so the area equals 3 r square',
    'in triangle ABC comma angle B equals 90 degrees',
    'a plus b whole square · under root … end root · … all over 5',
    'sin square theta · F is proportional to m a · H 2 O · gives',
  ],
};

export function HelpOverlay() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      helpOpen.value = false;
      helpTopic.value = null;
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  if (!helpOpen.value) return null;
  const all = commandPhrases();
  const close = () => {
    helpOpen.value = false;
    helpTopic.value = null;
  };
  // Only the sections this paper uses (no diagrams on a paper without any, notebooks only in a
  // notebook); "help drawing" shows just that section.
  const s = session.value;
  const notebook = isNotebook.value;
  const shown = helpSections({ modes: s?.paper.questions.map((q) => q.mode) ?? [], mode: s?.ui.mode, notebook, topic: helpTopic.value });
  const groups = GROUPS.filter((g) => shown.includes(g.title));
  // Headings in the exam's language, and each command's phrases in its script first.
  const lang = notebook ? 'en' : examLang(s?.paper);
  const tr = stringsFor(lang);
  const script = scriptOf(lang);
  const ordered = (phrases: string[]) => (script ? [...phrases.filter((p) => script.test(p)), ...phrases.filter((p) => !script.test(p))] : phrases);
  // The test sections' own phrases in the exam's language, as the hints give them.
  const local = (title: string): string[] => {
    const key = ({ 'Multiple choice': 'mcq', 'Multiple select': 'msq', 'Numerical answer': 'nat' } as Record<string, HintKey>)[title];
    const words = key && script ? allHints(key, { lang }).filter((p) => script.test(p)) : [];
    return words.length ? [words.join(' · ')] : [];
  };
  return (
    <div class="overlay" role="dialog" aria-modal="true" aria-label={tr.helpTitle} onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="panel" data-testid="help" data-topic={helpTopic.value ?? 'all'} lang={lang === 'en' ? undefined : lang}>
        <div class="row" style={{ marginBottom: '14px', gap: '8px' }}>
          <h2 style={{ margin: 0 }}>{helpTopic.value ? tr.helpOn(tr.section[helpTopic.value] ?? helpTopic.value) : tr.helpTitle}</h2>
          <span class="spacer" />
          {helpTopic.value && (
            <button class="btn" onClick={() => (helpTopic.value = null)} data-testid="help-all">
              {tr.showEverything}
            </button>
          )}
          <button class="btn" onClick={close} autoFocus>
            {tr.closeHelp}
          </button>
        </div>
        <PanelVoice panel="help" />
        <p class="small muted">
          {tr.helpIntro}
          {!helpTopic.value && tr.helpTopics}
        </p>
        {/* Calling the invigilator is here, not on the exam screen. */}
        {!notebook && !helpTopic.value && (
          <p class="help-person" data-testid="help-invigilator">
            {tr.rules[2]}
          </p>
        )}
        <div class={`help-grid${helpTopic.value ? ' one' : ''}`}>
          {groups.map((g) => (
            <section key={g.title}>
              <h3>{tr.section[g.title] ?? g.title}</h3>
              <ul>
                {g.ids.flatMap((id) =>
                  all
                    .filter((c) => c.id === id)
                    .map((c) => ordered(c.phrases))
                    .map((p) => (
                      <li key={p[0]}>
                        <strong>{p[0]}</strong>
                        <span class="alt"> · {p.slice(1, 4).join(' · ')}</span>
                      </li>
                    )),
                )}
                {[...local(g.title), ...(EXTRA[g.title] ?? []), ...(g.title === 'Moving around' && session.value && inParts(session.value.paper) ? [PARTS_LINE] : [])].map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
