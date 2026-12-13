import { useMemo, useState } from 'preact/hooks';
import { cleanAccess, DISPLAY_KEYS, type AccessProfile } from '@shared/access';
import { centreApi } from '../../../api';
import { hasPicture, parsePaper, setDescriptions } from '../../../paper/parse';
import { SAMPLE_PAPERS } from '../../../paper/sample';
import { navigate } from '../../../router';
import { PATTERNS } from '../../../paper/patterns';
import { addPart, addQuestion, addSection } from '../../../paper/parts-edit';
import { saved } from '../../../state/teacher';
import { useVoiceNav } from '../../../state/voice-nav';
import { AccessFields } from '../../components/AccessFields';
import { Icon } from '../../components/Icon';
import { PaperOutline } from '../../components/PaperOutline';
import { PaperPreview } from '../../components/PaperPreview';
import { PaperBuilder } from '../../components/PaperBuilder';
import { PictureDescription } from '../../components/PictureDescription';
import { PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { SpeakPaper } from '../../components/SpeakPaper';
import { problem } from '../../useLoad';
import './teacher.css';
import './new-paper.css';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;
const capital = (t: string) => t.trim().replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase());
type Way = 'speak' | 'type' | 'photos';
// Building it question by question is the way; speaking it or a photo of a printed paper fill it in quickly.
const WAYS: { id: Way; text: string; icon: 'pencil' | 'mic' | 'camera' }[] = [
  { id: 'type', text: 'Build it', icon: 'pencil' },
  { id: 'speak', text: 'Speak the paper', icon: 'mic' },
  { id: 'photos', text: 'Photo of a paper', icon: 'camera' },
];

/** Making a paper: build it card by card (or fill it by speaking it or from photos); then save it to the centre. */
export function NewPaper() {
  const [way, setWay] = useState<Way>('type');
  const [text, setText] = useState('');
  const [images, setImages] = useState<Record<string, string>>({});
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Display defaults for everyone sitting the paper (e.g. large print), unless a student's profile says otherwise.
  const [display, setDisplay] = useState<AccessProfile | undefined>(undefined);
  // The paper's text in Bolpen's format is for those who want it: it stays folded under Advanced,
  // and it always says what the cards say.
  const [showText, setShowText] = useState(false);
  // The question the preview shows: the card being worked on.
  const [viewing, setViewing] = useState<number | null>(null);
  // A new paper put in whole (a sample, a pattern, spoken, from photos) starts its cards afresh.
  const [made, setMade] = useState(0);

  const parsed = useMemo(() => parsePaper(text), [text]);
  const ready = text.trim() !== '' && parsed.errors.length === 0 && parsed.paper.questions.length > 0;
  const marks = parsed.paper.questions.reduce((n, q) => n + q.marks, 0);

  function use(source: string, imgs: Record<string, string> = {}) {
    setText(source);
    setImages(imgs);
    setTitle('');
    setShowText(false);
    setWay('type');
    setViewing(null);
    setMade((n) => n + 1);
  }

  /** Adds to the end of the paper and shows it. */
  function grow(how: (t: string) => string, done: string): string {
    setText(how);
    setWay('type');
    return done;
  }

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const p = await centreApi.addPaper({
        title: title.trim() || parsed.paper.title,
        source: text,
        images: Object.keys(images).length ? images : undefined,
        display: cleanAccess(display, DISPLAY_KEYS),
      });
      saved('paper', p, `Saved "${p.title}".`);
      navigate('/teacher/papers');
    } catch (e) {
      setMsg(problem(e));
      setBusy(false);
    }
  }

  useVoiceNav(
    [
      { say: ['save paper', 'save the paper', 'save'], hint: 'Save paper', run: () => (ready ? void save() : 'The paper is not ready to save yet.') },
      { say: ['speak it', 'speak the paper'], hint: 'Speak it', run: () => setWay('speak') },
      { say: ['build it', 'type it', 'type the paper'], run: () => setWay('type') },
      { say: ['from photos', 'photos', 'photo of a paper'], run: () => setWay('photos') },
      // "Add part" or "add part chemistry": at the end of the paper, with a question to write.
      {
        say: ['add part', 'add a part', 'new part'],
        sayWith: ['add part', 'add a part called', 'new part'],
        hint: 'Add part',
        run: (rest) => grow((t) => addPart(t, capital(rest)), 'Part added.'),
      },
      {
        say: ['add section', 'add a section', 'new section'],
        sayWith: ['add section', 'add a section called', 'new section'],
        hint: 'Add section',
        run: (rest) => grow((t) => addSection(t, capital(rest)), 'Section added.'),
      },
      { say: ['add question', 'add a question', 'new question'], hint: 'Add question', run: () => grow(addQuestion, 'Question added.') },
      ...PATTERNS.map((p) => ({
        say: [`${p.id} pattern`, `start from ${p.id}`],
        run: () => {
          if (text.trim()) return 'This paper already has text. Clear it first.';
          use(p.text);
          return `${p.label}. Now write its questions.`;
        },
      })),
      { say: ['cancel'], run: () => navigate('/teacher/papers') },
      ...spaceCommands('teacher'),
    ],
    [ready, text, title, images, display],
  );
  // Questions with a picture: printed (from photos) or described in the text.
  const pictured = parsed.paper.questions.filter((q) => images[q.id] || hasPicture(q));

  return (
    <SpaceShell role="teacher" wide>
      <PageHead title="New paper">
        <button class="btn" onClick={() => navigate('/teacher/papers')}>
          Cancel
        </button>
        <button class="btn primary" disabled={!ready || busy} onClick={() => void save()} data-testid="save-paper">
          <Icon name="check" /> Save paper
        </button>
      </PageHead>

      <div class="seg" role="tablist" aria-label="How to make the paper">
        {WAYS.map((w) => (
          <button
            key={w.id}
            role="tab"
            aria-selected={way === w.id}
            class={`seg-btn${way === w.id ? ' on' : ''}`}
            onClick={() => setWay(w.id)}
            data-testid={`way-${w.id}`}
          >
            <Icon name={w.icon} />
            {w.text}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {way === 'speak' && <SpeakPaper onUse={(source) => use(source)} />}
        {way === 'photos' && <PaperBuilder onApply={(source, imgs) => use(source, imgs)} />}
        {way === 'type' && (
          <div class="pm" data-testid="paper-maker">
            <div class="pm-build stack">
              <section class="card stack pm-top">
                <label class="field">
                  Title
                  <input
                    type="text"
                    value={title}
                    placeholder={parsed.paper.title === 'Untitled paper' ? 'Physics, unit test' : parsed.paper.title}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                    aria-describedby="paper-title-hint"
                    data-testid="paper-title"
                  />
                  <span class="field-hint" id="paper-title-hint">
                    What teachers and students see it called. Left empty, the paper's own title is used.
                  </span>
                </label>
                <p class="muted small" data-testid="paper-summary" style={{ margin: 0 }}>
                  {parsed.paper.questions.length} {parsed.paper.questions.length === 1 ? 'question' : 'questions'}, {marks} marks
                  {Object.keys(images).length ? `, ${Object.keys(images).length} with pictures` : ''}
                </p>
                <div class="paper-starts pm-starts">
                  <label class="field">
                    Start from a sample
                    <select
                      value=""
                      onChange={(e) => {
                        const pick = SAMPLE_PAPERS.find((p) => p.id === e.currentTarget.value);
                        if (pick && (!text.trim() || confirm('Replace the paper you have here with this sample?'))) use(pick.text);
                      }}
                      data-testid="paper-sample"
                    >
                      <option value="">Choose…</option>
                      {SAMPLE_PAPERS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label class="field">
                    Start from a pattern
                    <select
                      value=""
                      onChange={(e) => {
                        const pick = PATTERNS.find((p) => p.id === e.currentTarget.value);
                        // A paper already being written is not thrown away by one wrong choice.
                        if (pick && (!text.trim() || confirm('Replace the paper you have here with this pattern?'))) use(pick.text);
                      }}
                      aria-describedby="paper-pattern-hint"
                      data-testid="paper-pattern"
                    >
                      <option value="">Choose…</option>
                      {PATTERNS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    <span class="field-hint" id="paper-pattern-hint">
                      Its parts, sections and marks, with every question left to write.
                    </span>
                  </label>
                </div>
              </section>

              {text.trim() && parsed.errors.length > 0 && (
                // Questions left to write are the work ahead, not a mistake.
                <div class={`notice${parsed.errors.every((e) => /still to write\.$/.test(e)) ? '' : ' error'}`} role="status" data-testid="paper-errors">
                  {parsed.errors.map((e) => (
                    <div key={e}>{e}</div>
                  ))}
                </div>
              )}

              <section class="pm-cards" aria-label="The questions">
                <PaperOutline
                  key={made}
                  source={text}
                  parsed={parsed}
                  images={images}
                  onSelect={setViewing}
                  onChange={(source, imgs) => {
                    setText(source);
                    if (imgs) setImages(imgs);
                  }}
                />
              </section>

              {pictured.length > 0 && (
                <section class="card stack" data-testid="paper-pictures">
                  <h2>Pictures</h2>
                  {pictured.map((q) => (
                    <div class="desc-item" key={q.id} data-testid="desc-item">
                      {images[q.id] ? <img src={images[q.id]} alt={q.describe ?? `Question ${q.number} as printed`} /> : <b>Q{q.number}</b>}
                      <PictureDescription
                        number={q.number}
                        short={q.describe ?? ''}
                        detailed={q.describeMore ?? ''}
                        lang={q.lang}
                        onChange={(d) => setText((t) => setDescriptions(t, q.number, d))}
                      />
                    </div>
                  ))}
                </section>
              )}

              <section class="card stack">
                <AccessFields value={display} onChange={setDisplay} keys={DISPLAY_KEYS} legend="Display for everyone" testid="paper-display" />
              </section>

              <section class="card stack pm-advanced">
                <details class="paper-advanced" open={showText} onToggle={(e) => setShowText(e.currentTarget.open)} data-testid="paper-advanced">
                  <summary>
                    <h2>Advanced: the paper as text</h2>
                  </summary>
                  <label class="field">
                    The paper in Bolpen's format
                    <textarea
                      class="paper-text"
                      {...noAssist}
                      value={text}
                      onInput={(e) => setText(e.currentTarget.value)}
                      aria-label="Question paper text"
                      aria-describedby="paper-text-hint"
                      placeholder={'title: Physics, unit test\nQ1 [3 marks]: Why is the sky blue?\nQ2 [2 marks] [mode: maths]: Solve x² + 2x − 15 = 0.'}
                      data-testid="paper-text"
                    />
                    <span class="field-hint" id="paper-text-hint">
                      The same paper as the cards: a change here shows on the cards at once, and the other way round.
                    </span>
                  </label>
                </details>
                <details class="small muted">
                  <summary>What each pattern has</summary>
                  <dl class="pattern-list">
                    {PATTERNS.map((p) => (
                      <div key={p.id}>
                        <dt>{p.label}</dt>
                        <dd>{p.about}</dd>
                      </div>
                    ))}
                  </dl>
                  <p>Exam bodies change their patterns. Check the notice for the year; every number here can be changed.</p>
                </details>
                <details class="small muted">
                  <summary>How to write a paper</summary>
                  <pre class="format-example">
                    {
                      "title: the paper's name\npart: Physics                                  (optional)\nsection: Section A [4 marks] [negative: 1]   (optional; for its questions)\ninstructions: for the part or section above  (optional)\nQ1 [3 marks] [lang: en] [mode: text]: question\nvocab: word, word           (optional)\nQ2 [1 marks] [mode: mcq]: question\noptions: A) … | B) … | C) …\ndescribe: the picture, short   (optional)\ndescribe-more: the picture in detail\nanswer: B   (the key for mcq, msq and nat; students never see it)\nModes: text, maths, diagram, mcq, msq, nat. Languages: en, hi, mr, te, gu, kn."
                    }
                  </pre>
                </details>
              </section>
            </div>
            <PaperPreview parsed={parsed} images={images} title={title} number={viewing} onPick={setViewing} />
          </div>
        )}
      </div>
      {msg && (
        <p class="notice error" role="alert">
          {msg}
        </p>
      )}
    </SpaceShell>
  );
}
