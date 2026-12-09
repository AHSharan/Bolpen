import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { engine } from '../../state/exam';
import { getRecognitionCtor } from '../../speech/support';
import { Icon } from './Icon';

// A question picture described in words, by the teacher, for students who cannot see it: a short
// description and a detailed one. Typed, dictated with Wispr Flow (it types into any box), or
// dictated with Bolpen's microphone. Optional fixed templates follow the NCAM/WGBH "Guidelines
// for Describing Images for Assessments". Nothing here is generated.

/** Fixed starting points for a detailed description (never filled in by Bolpen). */
export const TEMPLATES: Record<string, string> = {
  Graph: 'Title: … The x-axis shows … from … to …. The y-axis shows … from … to …. Key points: ….',
  Circuit: 'Parts: …. How they connect: ….',
  Table: 'Rows: …. Columns: …. Values: ….',
  General: 'What it shows: …. Why it is there: ….',
};

/** One microphone at a time: starting another field's dictation stops the last one. */
let current: { stop: () => void } | null = null;

function Dictate({ label, onText }: { label: string; onText: (t: string) => void }) {
  const [on, setOn] = useState(false);
  const rec = useRef<any>(null);
  const me = useRef({ stop: () => {} }).current;
  const stop = () => {
    rec.current?.stop();
    rec.current = null;
    setOn(false);
    if (current === me) current = null;
  };
  me.stop = stop;
  useEffect(() => stop, []);
  if (!getRecognitionCtor()) return null;
  const start = () => {
    if (on) return stop();
    current?.stop();
    const Ctor = getRecognitionCtor()!;
    // The exam's own listener would hear the words as commands, so it rests meanwhile.
    if (engine.state.value !== 'off') engine.stop();
    const r = new Ctor();
    r.lang = 'en-IN';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e: any) => {
      let add = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) add += ` ${e.results[i][0].transcript}`;
      if (add.trim()) onText(add.trim());
    };
    r.onend = () => rec.current === r && stop();
    r.onerror = () => stop();
    rec.current = r;
    current = me;
    r.start();
    setOn(true);
  };
  return (
    <button
      type="button"
      class={`btn small${on ? ' primary' : ''}`}
      onClick={start}
      aria-pressed={on}
      aria-label={on ? `Stop dictating the ${label}` : `Dictate the ${label}`}
    >
      <Icon name={on ? 'micOff' : 'mic'} /> {on ? 'Stop' : 'Dictate'}
    </button>
  );
}

const join = (a: string, b: string) => (a.trim() ? `${a.replace(/\s+$/, '')} ${b}` : b);

/** The two description fields for one picture. */
export function PictureDescription({
  number,
  short,
  detailed,
  onChange,
}: {
  number: number;
  short: string;
  detailed: string;
  onChange: (d: { describe: string; describeMore: string }) => void;
}) {
  // The latest words, so dictation arriving between redraws adds to them, never to an older copy.
  const val = useRef({ s: short, d: detailed });
  const [, redraw] = useState(0);
  const put = (ns: string, nd: string) => {
    val.current = { s: ns, d: nd };
    redraw((n) => n + 1);
    onChange({ describe: ns, describeMore: nd });
  };
  const { s, d } = val.current;
  const id = `desc-${useId()}`;
  return (
    <div class="desc" data-testid="picture-description">
      <div class="desc-head">
        <strong>Picture description</strong>
        <span class="small muted" data-testid="desc-guideline">
          Written by a subject expert. Do not give away the answer.
        </span>
      </div>
      <div class="desc-field">
        <div class="desc-label">
          <label for={`${id}-short`}>Short</label>
          <Dictate label={`short description of picture ${number}`} onText={(t) => put(join(val.current.s, t), val.current.d)} />
        </div>
        <textarea
          id={`${id}-short`}
          class="desc-text"
          rows={2}
          value={s}
          onInput={(e) => put(e.currentTarget.value, d)}
          placeholder="One sentence: what the picture shows"
          data-testid={`desc-short-${number}`}
        />
      </div>
      <div class="desc-field">
        <div class="desc-label">
          <label for={`${id}-more`}>Detailed</label>
          <label class="desc-template">
            <span class="sr-only">Template for the detailed description</span>
            <select
              value=""
              onChange={(e) => {
                const t = TEMPLATES[e.currentTarget.value];
                if (t) put(s, d.trim() ? `${d.replace(/\s+$/, '')} ${t}` : t);
                e.currentTarget.value = '';
              }}
              data-testid={`desc-template-${number}`}
            >
              <option value="">Template…</option>
              {Object.keys(TEMPLATES).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <Dictate label={`detailed description of picture ${number}`} onText={(t) => put(val.current.s, join(val.current.d, t))} />
        </div>
        <textarea id={`${id}-more`} class="desc-text" rows={4} value={d} onInput={(e) => put(s, e.currentTarget.value)} data-testid={`desc-more-${number}`} />
      </div>
    </div>
  );
}
