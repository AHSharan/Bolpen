import { useRef, useState } from 'preact/hooks';
import type { Lang, QuestionMode } from '@shared/paper';
import { LANG_CODES, LANGS } from '@shared/langs';
import { oneLine } from '../../paper/parse';
import { PictureDescription } from './PictureDescription';

// Turns photos or scans of a printed question paper into a Bolpen paper. The invigilator draws
// a box around each question; that piece of the page becomes the question's picture, and they
// type or paste its words so Bolpen can read it aloud. Nothing is recognised automatically:
// there is no OCR and no AI, so the paper is exactly what the invigilator checked.

export interface BuiltQuestion {
  key: string;
  image: string;
  text: string;
  marks: number;
  mode: QuestionMode;
  lang: Lang;
  /** Multiple choice: one option per line. */
  options?: string;
  /** The picture in words for students who cannot see it: short, and detailed. */
  describe?: string;
  describeMore?: string;
}

interface Page {
  name: string;
  url: string;
  width: number;
  height: number;
}

type Box = { x: number; y: number; w: number; h: number };

const MAX_SIDE = 1100;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This file is not a picture Bolpen can open. Use a JPG or PNG photo or scan.'));
    img.src = url;
  });
}

/** The box (in the picture's own pixels) as a small JPEG. */
async function crop(page: Page, box: Box): Promise<string> {
  const img = await loadImage(page.url);
  const scale = Math.min(1, MAX_SIDE / Math.max(box.w, box.h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(box.w * scale));
  canvas.height = Math.max(1, Math.round(box.h * scale));
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function questionsToPaperText(title: string, qs: BuiltQuestion[]): string {
  const lines = [`title: ${title.trim() || 'Question paper'}`];
  qs.forEach((q, i) => {
    const words = q.text.replace(/\s+/g, ' ').trim() || `Question ${i + 1}: see the picture of the question.`;
    lines.push(`Q${i + 1} [${q.marks} marks] [lang: ${q.lang}] [mode: ${q.mode}]: ${words}`);
    const options = (q.options ?? '')
      .split(/\r?\n/)
      .map((o) => o.replace(/\|/g, '/').trim())
      .filter(Boolean);
    if (q.mode === 'mcq') lines.push(`options: ${options.join(' | ')}`);
    if (q.describe?.trim()) lines.push(`describe: ${oneLine(q.describe)}`);
    if (q.describeMore?.trim()) lines.push(`describe-more: ${oneLine(q.describeMore)}`);
  });
  return lines.join('\n');
}

export function PaperBuilder({ onApply }: { onApply: (paperText: string, images: Record<string, string>) => void }) {
  const [pages, setPages] = useState<Page[]>([]);
  const [current, setCurrent] = useState(0);
  const [questions, setQuestions] = useState<BuiltQuestion[]>([]);
  const [title, setTitle] = useState('');
  const [drag, setDrag] = useState<{ x0: number; y0: number; box: Box } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const page = pages[current];

  async function addFiles(files: FileList | null) {
    setError(null);
    const added: Page[] = [];
    for (const f of Array.from(files ?? [])) {
      if (!f.type.startsWith('image/')) {
        setError(`"${f.name}" is not a picture. Use JPG or PNG photos or scans (save each PDF page as a picture first).`);
        continue;
      }
      const url = URL.createObjectURL(f);
      try {
        const img = await loadImage(url);
        added.push({ name: f.name, url, width: img.naturalWidth, height: img.naturalHeight });
      } catch (e: any) {
        setError(e.message);
      }
    }
    if (added.length) {
      setPages((p) => [...p, ...added]);
      setCurrent(pages.length);
    }
  }

  // Pointer position in the picture's own pixels.
  function point(e: PointerEvent) {
    const r = stage.current!.getBoundingClientRect();
    const sx = page.width / r.width;
    const sy = page.height / r.height;
    return { x: Math.max(0, Math.min(page.width, (e.clientX - r.left) * sx)), y: Math.max(0, Math.min(page.height, (e.clientY - r.top) * sy)) };
  }

  // The drag lives in a ref, so quick pointer events never see an older copy; state only draws it.
  const dragRef = useRef<{ x0: number; y0: number; box: Box } | null>(null);
  function setDragBoth(d: { x0: number; y0: number; box: Box } | null) {
    dragRef.current = d;
    setDrag(d);
  }

  function down(e: PointerEvent) {
    if (!page) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const p = point(e);
    setDragBoth({ x0: p.x, y0: p.y, box: { x: p.x, y: p.y, w: 0, h: 0 } });
  }

  function move(e: PointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const p = point(e);
    setDragBoth({ ...d, box: { x: Math.min(d.x0, p.x), y: Math.min(d.y0, p.y), w: Math.abs(p.x - d.x0), h: Math.abs(p.y - d.y0) } });
  }

  async function up(e: PointerEvent) {
    const d = dragRef.current;
    if (!d || !page) return;
    move(e);
    const box = dragRef.current!.box;
    setDragBoth(null);
    if (box.w < 20 || box.h < 20) return;
    await addQuestion(box);
  }

  async function addQuestion(box: Box) {
    const image = await crop(page, box);
    const prev = questions[questions.length - 1];
    setQuestions((qs) => [...qs, { key: `${Date.now()}-${qs.length}`, image, text: '', marks: prev?.marks ?? 2, mode: 'text', lang: prev?.lang ?? 'en' }]);
    setApplied(false);
  }

  const update = (key: string, patch: Partial<BuiltQuestion>) => {
    setQuestions((qs) => qs.map((q) => (q.key === key ? { ...q, ...patch } : q)));
    setApplied(false);
  };
  const remove = (key: string) => {
    setQuestions((qs) => qs.filter((q) => q.key !== key));
    setApplied(false);
  };
  const shift = (i: number, d: number) => {
    setQuestions((qs) => {
      const j = i + d;
      if (j < 0 || j >= qs.length) return qs;
      const out = [...qs];
      [out[i], out[j]] = [out[j], out[i]];
      return out;
    });
    setApplied(false);
  };

  function apply() {
    const images: Record<string, string> = {};
    questions.forEach((q, i) => (images[`Q${i + 1}`] = q.image));
    onApply(questionsToPaperText(title, questions), images);
    setApplied(true);
  }

  const missingText = questions.filter((q) => !q.text.trim()).length;
  const sel = drag?.box;

  return (
    <section class="card stack builder" data-testid="paper-builder">
      <div>
        <h2>Make the paper from photos</h2>
        <p class="small muted" style={{ margin: '4px 0 0' }}>
          Upload a photo or scan of each page. Draw a box around each question: that piece of the page is shown to the student exactly as printed. Type or paste
          the question’s words too, so Bolpen can read it aloud. Bolpen does not read the picture itself: no OCR and no AI.
        </p>
      </div>
      <label class="btn builder-upload">
        Add pages
        <input type="file" accept="image/*" multiple class="sr-only" onChange={(e) => void addFiles(e.currentTarget.files)} data-testid="builder-files" />
      </label>
      {error && (
        <p class="notice error" role="alert">
          {error}
        </p>
      )}

      {pages.length > 0 && (
        <>
          {pages.length > 1 && (
            <div class="row" role="tablist" aria-label="Pages">
              {pages.map((p, i) => (
                <button
                  key={p.url}
                  role="tab"
                  aria-selected={i === current}
                  class={`btn small${i === current ? ' primary' : ''}`}
                  onClick={() => setCurrent(i)}
                >
                  Page {i + 1}
                </button>
              ))}
            </div>
          )}
          <p class="small muted" style={{ margin: 0 }}>
            Drag across a question to cut it out. Each box becomes the next question.
          </p>
          <div
            class="builder-stage"
            ref={stage}
            style={{ aspectRatio: `${page.width} / ${page.height}`, width: `min(100%, 760px, calc(78vh * ${(page.width / page.height).toFixed(4)}))` }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={(e) => void up(e)}
            data-testid="builder-stage"
          >
            <img src={page.url} alt={`Page ${current + 1} of the question paper`} draggable={false} />
            {sel && sel.w > 0 && (
              <div
                class="builder-box"
                style={{
                  left: `${(sel.x / page.width) * 100}%`,
                  top: `${(sel.y / page.height) * 100}%`,
                  width: `${(sel.w / page.width) * 100}%`,
                  height: `${(sel.h / page.height) * 100}%`,
                }}
              />
            )}
          </div>
          <div class="row">
            <button class="btn small" onClick={() => void addQuestion({ x: 0, y: 0, w: page.width, h: page.height })}>
              Use the whole page as one question
            </button>
          </div>
        </>
      )}

      {questions.length > 0 && (
        <>
          <label class="field">
            Paper title
            <input type="text" value={title} placeholder="For example: Class X Science, Term 1" onInput={(e) => setTitle(e.currentTarget.value)} />
          </label>
          <ol class="builder-list">
            {questions.map((q, i) => (
              <li key={q.key} class="builder-q" data-testid="builder-question">
                <div class="builder-q-head">
                  <b>Q{i + 1}</b>
                  <span class="spacer" />
                  <button class="link-btn" onClick={() => shift(i, -1)} disabled={i === 0} aria-label={`Move question ${i + 1} up`}>
                    Up
                  </button>
                  <button class="link-btn" onClick={() => shift(i, 1)} disabled={i === questions.length - 1} aria-label={`Move question ${i + 1} down`}>
                    Down
                  </button>
                  <button class="link-btn" onClick={() => remove(q.key)} aria-label={`Remove question ${i + 1}`}>
                    Remove
                  </button>
                </div>
                <img class="builder-crop" src={q.image} alt={q.describe?.trim() || `Question ${i + 1} as printed`} />
                <PictureDescription number={i + 1} short={q.describe ?? ''} detailed={q.describeMore ?? ''} lang={q.lang} onChange={(d) => update(q.key, d)} />
                <label class="field">
                  Question words (read aloud to the student)
                  <textarea
                    rows={3}
                    value={q.text}
                    placeholder="Type or paste the question exactly as printed"
                    onInput={(e) => update(q.key, { text: e.currentTarget.value })}
                    data-testid="builder-words"
                  />
                </label>
                <div class="row builder-opts">
                  <label class="field">
                    Marks
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={q.marks}
                      onInput={(e) => update(q.key, { marks: Math.max(1, Number(e.currentTarget.value) || 1) })}
                    />
                  </label>
                  <label class="field">
                    Answer by
                    <select value={q.mode} onChange={(e) => update(q.key, { mode: e.currentTarget.value as QuestionMode })}>
                      <option value="text">Writing</option>
                      <option value="maths">Maths working</option>
                      <option value="diagram">Drawing</option>
                      <option value="mcq">Multiple choice</option>
                    </select>
                  </label>
                  <label class="field">
                    Language
                    <select value={q.lang} onChange={(e) => update(q.key, { lang: e.currentTarget.value as Lang })}>
                      {LANG_CODES.map((l) => (
                        <option key={l} value={l}>
                          {LANGS[l].name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {q.mode === 'mcq' && (
                  <label class="field">
                    Options, one per line (A, B, C … in this order)
                    <textarea
                      rows={4}
                      value={q.options ?? ''}
                      placeholder={'2 ohm\n4 ohm\n6 ohm\n8 ohm'}
                      onInput={(e) => update(q.key, { options: e.currentTarget.value })}
                    />
                  </label>
                )}
              </li>
            ))}
          </ol>
          {missingText > 0 && (
            <p class="notice warn">
              {missingText === 1 ? '1 question has' : `${missingText} questions have`} no words yet. The student will see the picture, but Bolpen cannot read it
              aloud.
            </p>
          )}
          <div class="row">
            <button class="btn primary" onClick={apply} data-testid="builder-apply">
              Use these {questions.length} {questions.length === 1 ? 'question' : 'questions'}
            </button>
            {applied && (
              <span class="small" role="status">
                Done. The paper on the left now has these questions; check it, then start the session.
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
