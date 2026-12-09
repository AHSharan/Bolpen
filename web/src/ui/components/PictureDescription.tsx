import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { LANGS, speechLangFor, type Lang } from '@shared/langs';
import type { Question } from '@shared/paper';
import { pictureToSpeech } from '../../paper/speech';
import { engine } from '../../state/exam';
import { speak, stopSpeaking } from '../../speech/speaker';
import { getRecognitionCtor } from '../../speech/support';
import { Icon } from './Icon';

// A question picture described in words, by the teacher, for students who cannot see it: a short
// description and a detailed one. Said aloud with Bolpen's microphone (the first time it fills
// the short one, the next time the detailed one), typed, or dictated with Wispr Flow (it types
// into any box). "Hear it" plays it the way the student will hear it. Optional fixed templates
// follow the NCAM/WGBH "Guidelines for Describing Images for Assessments". Nothing here is generated.

/** Fixed starting points for a detailed description (never filled in by Bolpen). */
export const TEMPLATES: Record<string, string> = {
  Graph: 'Title: … The x-axis shows … from … to …. The y-axis shows … from … to …. Key points: ….',
  Circuit: 'Parts: …. How they connect: ….',
  Table: 'Rows: …. Columns: …. Values: ….',
  General: 'What it shows: …. Why it is there: ….',
};

/** After the teacher stops speaking for this long, listening ends by itself. */
export const PAUSE_MS = 2500;
/** Nothing heard at all: listening ends after this long. */
const NOTHING_MS = 10_000;

/** Spoken words as a description: a capital letter first, and a full stop at the end. */
export function asDescription(words: string, lang: Lang): string {
  const t = words.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const first = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?।]$/.test(first) ? first : `${first}${LANGS[lang].fullStop}`;
}

const join = (a: string, b: string) => (a.trim() ? `${a.replace(/\s+$/, '')} ${b}` : b);

/** One microphone at a time: starting another picture's stops the last one. */
let current: { stop: () => void } | null = null;

/** The two description fields for one picture. */
export function PictureDescription({
  number,
  short,
  detailed,
  lang = 'en',
  onChange,
}: {
  number: number;
  short: string;
  detailed: string;
  /** The question's language: what the microphone listens for and the voice reads in. */
  lang?: Lang;
  onChange: (d: { describe: string; describeMore: string }) => void;
}) {
  // The latest words, so speech arriving between redraws adds to them, never to an older copy.
  const val = useRef({ s: short, d: detailed });
  const [, redraw] = useState(0);
  const [listening, setListening] = useState<'short' | 'detailed' | null>(null);
  const rec = useRef<any>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const me = useRef({ stop: () => {} }).current;
  const put = (ns: string, nd: string) => {
    val.current = { s: ns, d: nd };
    redraw((n) => n + 1);
    onChange({ describe: ns, describeMore: nd });
  };
  const { s, d } = val.current;
  const id = `desc-${useId()}`;

  const stop = () => {
    clearTimeout(timer.current);
    rec.current?.stop();
    rec.current = null;
    setListening(null);
    if (current === me) current = null;
  };
  me.stop = stop;
  useEffect(() => stop, []);

  /** First the short description, then the detailed one: each time, the words go in as said. */
  function say() {
    if (listening) return stop();
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    current?.stop();
    stopSpeaking();
    // The exam's own listener would hear the words as commands, so it rests meanwhile.
    if (engine.state.value !== 'off') engine.stop();
    const into = val.current.s.trim() ? 'detailed' : 'short';
    const r = new Ctor();
    r.lang = LANGS[lang].bcp47;
    r.continuous = true;
    r.interimResults = false;
    const wait = (ms: number) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => rec.current === r && stop(), ms);
    };
    r.onresult = (e: any) => {
      let add = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) add += ` ${e.results[i][0].transcript}`;
      const words = asDescription(add, lang);
      if (words) {
        if (into === 'short') put(join(val.current.s, words), val.current.d);
        else put(val.current.s, join(val.current.d, words));
      }
      wait(PAUSE_MS);
    };
    r.onend = () => rec.current === r && stop();
    r.onerror = () => rec.current === r && stop();
    rec.current = r;
    current = me;
    r.start();
    wait(NOTHING_MS);
    setListening(into);
  }

  /** Plays a description exactly as the student hears it: the reading layer, the chosen voice. */
  function hear(level: 'short' | 'detailed') {
    const q: Question = { id: `Q${number}`, number, marks: 1, lang, mode: 'text', text: '', vocab: [], image: 'picture' };
    if (level === 'short') q.describe = val.current.s.trim() || undefined;
    else q.describeMore = val.current.d.trim() || undefined;
    const text = pictureToSpeech(q, level);
    if (text) void speak(text, speechLangFor(text, lang));
  }

  const next = s.trim() ? 'detailed' : 'short';
  const canListen = !!getRecognitionCtor();
  return (
    <div class="desc" data-testid="picture-description">
      <div class="desc-head">
        <strong>Picture description</strong>
        <span class="small muted" data-testid="desc-guideline">
          Written by a subject expert. Do not give away the answer.
        </span>
      </div>
      {canListen && (
        <div class="desc-say">
          <button type="button" class={`btn${listening ? ' primary' : ''}`} onClick={say} aria-pressed={!!listening} data-testid={`desc-say-${number}`}>
            <Icon name={listening ? 'micOff' : 'mic'} />
            {listening ? 'Stop' : next === 'short' ? 'Say what the picture shows' : 'Say the detail'}
          </button>
          <span class="small muted" role="status" data-testid={`desc-listening-${number}`}>
            {listening ? `Listening for the ${listening} description…` : ''}
          </span>
        </div>
      )}
      <div class="desc-field">
        <div class="desc-label">
          <label for={`${id}-short`}>Short</label>
          <button
            type="button"
            class="btn small"
            onClick={() => hear('short')}
            disabled={!s.trim()}
            aria-label={`Hear it: the short description of picture ${number}`}
            data-testid={`desc-hear-short-${number}`}
          >
            <Icon name="speaker" /> Hear it
          </button>
        </div>
        <textarea
          id={`${id}-short`}
          class="desc-text"
          rows={2}
          lang={lang}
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
          <button
            type="button"
            class="btn small"
            onClick={() => hear('detailed')}
            disabled={!d.trim()}
            aria-label={`Hear it: the detailed description of picture ${number}`}
            data-testid={`desc-hear-more-${number}`}
          >
            <Icon name="speaker" /> Hear it
          </button>
        </div>
        <textarea
          id={`${id}-more`}
          class="desc-text"
          rows={4}
          lang={lang}
          value={d}
          onInput={(e) => put(s, e.currentTarget.value)}
          data-testid={`desc-more-${number}`}
        />
      </div>
    </div>
  );
}
