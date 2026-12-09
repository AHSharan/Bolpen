import { useMemo, useState } from 'preact/hooks';
import { cleanAccess, DISPLAY_KEYS, type AccessProfile } from '@shared/access';
import { centreApi } from '../../../api';
import { hasPicture, parsePaper, setDescriptions } from '../../../paper/parse';
import { SAMPLE_PAPERS } from '../../../paper/sample';
import { navigate } from '../../../router';
import { useVoiceNav } from '../../../state/voice-nav';
import { AccessFields } from '../../components/AccessFields';
import { Icon } from '../../components/Icon';
import { PaperBuilder } from '../../components/PaperBuilder';
import { PictureDescription } from '../../components/PictureDescription';
import { PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { SpeakPaper } from '../../components/SpeakPaper';
import { problem } from '../../useLoad';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;
type Way = 'speak' | 'type' | 'photos';
const WAYS: { id: Way; text: string; icon: 'mic' | 'keyboard' | 'upload' }[] = [
  { id: 'speak', text: 'Speak it', icon: 'mic' },
  { id: 'type', text: 'Type it', icon: 'keyboard' },
  { id: 'photos', text: 'From photos', icon: 'upload' },
];

/** Making a paper: speak it, type it, or cut it out of photos; then save it to the centre. */
export function NewPaper() {
  const [way, setWay] = useState<Way>('speak');
  const [text, setText] = useState('');
  const [images, setImages] = useState<Record<string, string>>({});
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Display defaults for everyone sitting the paper (e.g. large print), unless a student's profile says otherwise.
  const [display, setDisplay] = useState<AccessProfile | undefined>(undefined);

  const parsed = useMemo(() => parsePaper(text), [text]);
  const ready = text.trim() !== '' && parsed.errors.length === 0 && parsed.paper.questions.length > 0;
  const marks = parsed.paper.questions.reduce((n, q) => n + q.marks, 0);

  function use(source: string, imgs: Record<string, string> = {}) {
    setText(source);
    setImages(imgs);
    setTitle('');
    setWay('type');
  }

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    try {
      await centreApi.addPaper({
        title: title.trim() || parsed.paper.title,
        source: text,
        images: Object.keys(images).length ? images : undefined,
        display: cleanAccess(display, DISPLAY_KEYS),
      });
      navigate('/teacher');
    } catch (e) {
      setMsg(problem(e));
      setBusy(false);
    }
  }

  useVoiceNav(
    [
      { say: ['save paper', 'save the paper', 'save'], hint: 'Save paper', run: () => (ready ? void save() : 'The paper is not ready to save yet.') },
      { say: ['speak it', 'speak the paper'], hint: 'Speak it', run: () => setWay('speak') },
      { say: ['type it', 'type the paper'], run: () => setWay('type') },
      { say: ['from photos', 'photos'], run: () => setWay('photos') },
      { say: ['cancel'], run: () => navigate('/teacher') },
      ...spaceCommands('teacher'),
    ],
    [ready, text, title, images, display],
  );
  // Questions with a picture: printed (from photos) or described in the text.
  const pictured = parsed.paper.questions.filter((q) => images[q.id] || hasPicture(q));

  return (
    <SpaceShell role="teacher" wide>
      <PageHead title="New paper" sub="Speak it, type it, or make it from photos of a printed paper.">
        <button class="btn" onClick={() => navigate('/teacher')}>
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
          <div class="grid-2 paper-edit">
            <section class="card stack">
              <h2>Question paper</h2>
              <textarea
                class="paper-text"
                {...noAssist}
                value={text}
                onInput={(e) => setText(e.currentTarget.value)}
                aria-label="Question paper text"
                placeholder={'title: Physics, unit test\nQ1 [3 marks]: Why is the sky blue?\nQ2 [2 marks] [mode: maths]: Solve x² + 2x − 15 = 0.'}
                data-testid="paper-text"
              />
              <div class="row">
                <label class="field inline-field">
                  <span class="small muted">Start from a sample</span>
                  <select
                    value=""
                    onChange={(e) => {
                      const pick = SAMPLE_PAPERS.find((p) => p.id === e.currentTarget.value);
                      if (pick) use(pick.text);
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
              </div>
              <details class="small muted">
                <summary>How to write a paper</summary>
                <pre class="format-example">
                  {
                    "title: the paper's name\nQ1 [3 marks] [lang: en] [mode: text]: question\nvocab: word, word           (optional)\nQ2 [1 marks] [mode: mcq]: question\noptions: A) … | B) … | C) …\ndescribe: the picture, short   (optional)\ndescribe-more: the picture in detail\nModes: text, maths, diagram, mcq. Languages: en, hi, mr, te, gu."
                  }
                </pre>
              </details>
            </section>
            <section class="card stack">
              <h2>Check</h2>
              <label class="field">
                Title
                <input
                  type="text"
                  value={title}
                  placeholder={parsed.paper.title || 'Taken from the paper'}
                  onInput={(e) => setTitle(e.currentTarget.value)}
                  data-testid="paper-title"
                />
              </label>
              <p class="muted small" data-testid="paper-summary" style={{ margin: 0 }}>
                {parsed.paper.questions.length} {parsed.paper.questions.length === 1 ? 'question' : 'questions'}, {marks} marks
                {Object.keys(images).length ? `, ${Object.keys(images).length} with pictures` : ''}
              </p>
              {text.trim() && parsed.errors.length > 0 && (
                <div class="notice error" role="alert">
                  {parsed.errors.map((e) => (
                    <div key={e}>{e}</div>
                  ))}
                </div>
              )}
              <ol class="small q-preview">
                {parsed.paper.questions.map((q) => (
                  <li key={q.id}>
                    <span class="faint">
                      [{q.marks}] [{q.lang}] [{q.mode}]
                    </span>{' '}
                    <span lang={q.lang}>{q.text}</span>
                  </li>
                ))}
              </ol>
              {pictured.length > 0 && (
                <div class="stack" data-testid="paper-pictures">
                  <h3>Pictures</h3>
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
                </div>
              )}
              <AccessFields value={display} onChange={setDisplay} keys={DISPLAY_KEYS} legend="Display for everyone" testid="paper-display" />
            </section>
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
