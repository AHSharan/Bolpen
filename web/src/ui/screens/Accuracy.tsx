import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { LANGS, type Lang } from '@shared/langs';
import { listenTake, type Listening } from '../../accuracy/listen';
import { AREAS, PHRASES, type Area, type Phrase } from '../../accuracy/phrases';
import { runInTurns, runPhrase, score, type Result, type Score } from '../../accuracy/score';
import { summarise, wordAccuracy, type Recording, type Take } from '../../accuracy/voice-score';
import { hasRecognition, UNSUPPORTED_MESSAGE } from '../../speech/support';
import { engine } from '../../state/exam';
import { AppHeader } from '../components/AppHeader';
import { renderLatex } from '../exam/AnswerView';

// How often Bolpen writes exactly the right thing. Two numbers: Bolpen alone (150 phrases as
// Chrome writes speech, each with the right result worked out by hand), and end to end with a
// real voice through real Chrome, which anyone can run here and save.

const STORE = 'bolpen.accuracy.sessions';

function loadSessions(): Recording[] {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '[]');
  } catch {
    return [];
  }
}

/** "maths: \frac{a}{b}" is shown as maths; anything else as words. */
function Shown({ s }: { s: string }) {
  const m = /^maths: (.*)$/.exec(s);
  if (m) return <span class="acc-math" dangerouslySetInnerHTML={{ __html: renderLatex(m[1], false) }} />;
  return <span>{s}</span>;
}

type VoiceSet = 'en' | Exclude<Lang, 'en'>;
const SET_NAME: Record<VoiceSet, string> = { en: 'English (all areas)', hi: 'Hindi', mr: 'Marathi', te: 'Telugu', gu: 'Gujarati', kn: 'Kannada' };
// A language is offered for a voice session only once it has phrases to say.
const VOICE_SETS = (Object.keys(SET_NAME) as VoiceSet[]).filter((k) => PHRASES.some((p) => (p.lang ?? 'en') === k));

/** Phrases for a voice session: an even spread across the areas, in a fresh order each time. */
function pickPhrases(set: VoiceSet, count: number): Phrase[] {
  const pool = PHRASES.filter((p) => (p.lang ?? 'en') === set);
  const byArea = AREAS.map((a) => pool.filter((p) => p.area === a).sort(() => Math.random() - 0.5)).filter((l) => l.length);
  const out: Phrase[] = [];
  for (let round = 0; out.length < Math.min(count, pool.length); round++) for (const l of byArea) if (l[round] && out.length < count) out.push(l[round]);
  return out;
}

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The score: one line when every phrase is right, else the score with a bar for each area. */
function AreaScore({ s }: { s: Score | null }) {
  const perfect = !!s && s.passed === s.total;
  return (
    <>
      <div class="acc-score" role="status" data-testid="acc-score">
        {!s ? (
          <span class="muted">Checking the phrases…</span>
        ) : perfect ? (
          <p>
            <b>
              {s.passed} of {s.total}
            </b>{' '}
            phrases right
          </p>
        ) : (
          <>
            <b>{s.percent}%</b>
            <span class="muted">
              {s.passed} of {s.total} exactly right
            </span>
          </>
        )}
      </div>
      {s && (
        // All full bars say nothing more than the line above, so then the list is for screen readers only.
        <ul class={perfect ? 'sr-only' : 'acc-areas'} aria-label="Score by area" data-testid="acc-areas">
          {s.byArea.map((a) => (
            <li key={a.area}>
              <span>{a.area}</span>{' '}
              <span class="acc-bar" aria-hidden="true">
                <span style={{ width: `${a.percent}%` }} />
              </span>
              <span class="muted">
                {a.passed}/{a.total}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function Accuracy() {
  const [results, setResults] = useState<Result[] | null>(null);
  const s = useMemo(() => (results ? score(results) : null), [results]);
  // The table, with its maths, is made only when it is opened.
  const [open, setOpen] = useState(false);
  const [area, setArea] = useState<Area | 'misses' | 'all'>('all');
  const shown = open && results ? results.filter((r) => area === 'all' || (area === 'misses' ? !r.pass : r.phrase.area === area)) : [];

  // The page is drawn first; a frame later the phrases run, a few at a time.
  useEffect(() => {
    let stop = () => {};
    const frame = requestAnimationFrame(() => (stop = runInTurns(setResults)));
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, []);

  return (
    <main class="screen accuracy">
      <AppHeader />
      <h1>Accuracy</h1>
      <p class="lede">How often Bolpen writes exactly the right thing. A scribe that is right most of the time is not good enough, so every result here is all or nothing: one wrong word, symbol or command and the phrase fails.</p>

      <section class="card stack" aria-labelledby="acc-bolpen-h">
        <h2 id="acc-bolpen-h">Bolpen's score on 150 phrases</h2>
        <p class="muted">
          150 things students say, written the way Chrome writes speech, across writing, science, maths, diagrams, commands, editing, Hindi, Marathi, Telugu, Gujarati, Kannada and multiple choice. The right result for each was worked out by hand. This measures Bolpen alone: given Chrome's words, does it write the right thing? It runs again on every change to the code.
        </p>
        <AreaScore s={s} />
        <details onToggle={(e) => setOpen(e.currentTarget.open)}>
          <summary>See every phrase</summary>
          <label class="field inline-field">
            <span class="small muted">Show</span>
            <select value={area} onChange={(e) => setArea(e.currentTarget.value as typeof area)} data-testid="acc-filter">
              <option value="all">All 150</option>
              <option value="misses">Only the ones it got wrong</option>
              {AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <table class="acc-table" data-testid="acc-table">
            <thead>
              <tr>
                <th>Said</th>
                <th>Should be</th>
                <th>Bolpen</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={`${r.phrase.lang}|${r.phrase.say}`} class={r.pass ? '' : 'acc-miss'}>
                  <td lang={r.phrase.lang ?? 'en'}>{r.phrase.say}</td>
                  <td lang={r.phrase.lang ?? 'en'}>
                    <Shown s={r.want} />
                  </td>
                  <td lang={r.phrase.lang ?? 'en'}>
                    <span class="acc-mark" aria-label={r.pass ? 'Right' : 'Wrong'}>
                      {r.pass ? '✓' : '✗'}
                    </span>{' '}
                    {!r.pass && <Shown s={r.got} />}
                  </td>
                </tr>
              ))}
              {!shown.length && (
                <tr>
                  <td colSpan={3} class="muted">
                    {results ? 'Nothing to show: every phrase is right.' : 'Checking the phrases…'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </details>
      </section>

      <VoiceTest />
    </main>
  );
}

function VoiceTest() {
  const [set, setSet] = useState<VoiceSet>('en');
  const [count, setCount] = useState(25);
  const [queue, setQueue] = useState<Phrase[]>([]);
  const [index, setIndex] = useState(0);
  const [takes, setTakes] = useState<Take[]>([]);
  const [interim, setInterim] = useState('');
  const [state, setState] = useState<'idle' | 'listening' | 'result' | 'nothing' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [sessions, setSessions] = useState<Recording[]>(loadSessions);
  const listening = useRef<Listening | null>(null);
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);

  const phrase = queue[index];
  const last = takes[takes.length - 1];
  const sum = summarise(takes);

  function clearTimers() {
    if (advance.current) clearTimeout(advance.current);
    advance.current = null;
    listening.current?.stop();
    listening.current = null;
  }

  async function listen(q: Phrase[], i: number, prior: Take[]) {
    clearTimers();
    const p = q[i];
    if (!p) return void setState('done');
    setInterim('');
    setState('listening');
    const l = listenTake(LANGS[p.lang ?? 'en'].bcp47, setInterim);
    listening.current = l;
    let h;
    try {
      h = await l.done;
    } catch (e) {
      setError((e as Error).message === 'not-allowed' ? 'The microphone is blocked. Allow it in the address bar, then start again.' : `Speech stopped: ${(e as Error).message}`);
      return void setState('error');
    }
    if (listening.current !== l) return; // stopped or restarted meanwhile
    listening.current = null;
    if (!h.heard) return void setState('nothing');
    const r = runPhrase(p, h.heard);
    const take: Take = {
      say: p.say,
      lang: p.lang,
      heard: h.heard,
      alternatives: h.alternatives,
      confidence: Math.round(h.confidence * 100) / 100,
      words: wordAccuracy(p.say, h.heard),
      pass: r.pass,
      altPass: !r.pass && h.alternatives.some((a) => runPhrase(p, a).pass),
      ms: h.ms,
    };
    const next = [...prior, take];
    setTakes(next);
    setState('result');
    advance.current = setTimeout(() => {
      setIndex(i + 1);
      void listen(q, i + 1, next);
    }, 1800);
  }

  function start() {
    // The page listens on its own: the app's voice commands pause meanwhile.
    if (engine.state.value !== 'off') engine.stop();
    const q = pickPhrases(set, count);
    setQueue(q);
    setIndex(0);
    setTakes([]);
    setError('');
    void listen(q, 0, []);
  }

  function again() {
    const prior = state === 'result' ? takes.slice(0, -1) : takes;
    setTakes(prior);
    void listen(queue, index, prior);
  }

  function skip() {
    setIndex(index + 1);
    void listen(queue, index + 1, takes);
  }

  function stop() {
    clearTimers();
    setState(takes.length ? 'done' : 'idle');
  }

  function save() {
    const rec: Recording = { recordedAt: new Date().toISOString(), browser: navigator.userAgent.match(/(?:Edg|Chrome)\/[\d.]+/)?.[0] ?? 'unknown', note: note.trim() || undefined, takes };
    const all = [rec, ...sessions];
    setSessions(all);
    localStorage.setItem(STORE, JSON.stringify(all));
    download(`accuracy-${rec.recordedAt.slice(0, 16).replace(/[:T]/g, '-')}.json`, rec);
    setState('idle');
    setTakes([]);
    setQueue([]);
  }

  const res = last && phrase && last.say === phrase.say && state === 'result' ? runPhrase(phrase, last.heard) : null;

  return (
    <section class="card stack" aria-labelledby="acc-voice-h">
      <h2 id="acc-voice-h">Test it with your own voice</h2>
      <p class="muted">
        Read each line aloud. Real Chrome hears you, with no word list (as in an exam), and Bolpen writes what it heard. This scores both together. You also see how many words Chrome heard right, so a miss can be traced to the hearing or to Bolpen. Save a session to add it to the project: it is then replayed on every change, so what once worked keeps working.
      </p>
      {!hasRecognition && <p class="notice warn">{UNSUPPORTED_MESSAGE}</p>}

      {(state === 'idle' || state === 'error') && (
        <div class="row" style={{ gap: '12px', flexWrap: 'wrap', alignItems: 'end' }}>
          <label class="field">
            Language
            <select value={set} onChange={(e) => setSet(e.currentTarget.value as VoiceSet)} data-testid="voice-set">
              {VOICE_SETS.map((k) => (
                <option key={k} value={k}>
                  {SET_NAME[k]} · {PHRASES.filter((p) => (p.lang ?? 'en') === k).length} phrases
                </option>
              ))}
            </select>
          </label>
          <label class="field">
            How many
            <select value={count} onChange={(e) => setCount(Number(e.currentTarget.value))}>
              <option value={10}>10 (about 2 minutes)</option>
              <option value={25}>25</option>
              <option value={150}>All of them</option>
            </select>
          </label>
          <button class="btn primary" onClick={start} disabled={!hasRecognition} data-testid="voice-test-start">
            Start
          </button>
        </div>
      )}
      {state === 'error' && <p class="notice error">{error}</p>}

      {phrase && (state === 'listening' || state === 'result' || state === 'nothing') && (
        <div class="acc-live" aria-live="polite">
          <p class="muted small">
            {index + 1} of {queue.length} · {phrase.area}
          </p>
          <p class="acc-prompt" lang={phrase.lang ?? 'en'} data-testid="voice-prompt">
            {phrase.say}
          </p>
          {state === 'listening' && <p class="muted">{interim ? <span class="interim">{interim}</span> : 'Listening… read the line above.'}</p>}
          {state === 'nothing' && <p class="notice warn">Nothing was heard. Say it again, or skip it.</p>}
          {state === 'result' && last && res && (
            <div class={`acc-result ${last.pass ? 'ok' : 'miss'}`} data-testid="voice-take">
              <p>
                <b>{last.pass ? '✓ Right' : '✗ Not right'}</b> · Chrome heard {last.words}% of the words
                {last.altPass ? ' · one of its other guesses would have been right' : ''}
              </p>
              <p class="small">
                Heard: <span lang={phrase.lang ?? 'en'}>“{last.heard}”</span>
              </p>
              <p class="small">
                Bolpen: <Shown s={res.got} />
              </p>
            </div>
          )}
          <div class="row" style={{ gap: '8px' }}>
            <button class="btn" onClick={again}>
              Say it again
            </button>
            <button class="btn" onClick={skip}>
              Skip
            </button>
            <button class="btn" onClick={stop}>
              Stop
            </button>
          </div>
        </div>
      )}

      {takes.length > 0 && (
        <p data-testid="voice-summary">
          <b>{sum.endToEnd}%</b> right end to end over {sum.takes} {sum.takes === 1 ? 'line' : 'lines'} · Chrome heard {sum.words}% of the words
          {sum.altWouldFix ? ` · Chrome's other guesses would have fixed ${sum.altWouldFix}` : ''}
        </p>
      )}

      {state === 'done' && (
        <div class="stack">
          <label class="field">
            A note for this session (optional): microphone, room, accent
            <input type="text" value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="Laptop microphone, quiet room" />
          </label>
          <div class="row" style={{ gap: '8px' }}>
            <button class="btn primary" onClick={save} data-testid="voice-save">
              Save the session
            </button>
            <button class="btn" onClick={() => setState('idle')}>
              Discard
            </button>
          </div>
          <p class="muted small">Saving keeps it in this browser and downloads a file. Put the file in tests/accuracy/recordings to replay it on every change.</p>
        </div>
      )}

      {sessions.length > 0 && (
        <details>
          <summary>Saved sessions in this browser ({sessions.length})</summary>
          <ul class="acc-sessions">
            {sessions.map((r) => {
              const x = summarise(r.takes);
              return (
                <li key={r.recordedAt}>
                  {new Date(r.recordedAt).toLocaleString()} · {x.takes} lines · <b>{x.endToEnd}%</b> right · words {x.words}%{r.note ? ` · ${r.note}` : ''}{' '}
                  <button class="link-btn" onClick={() => download(`accuracy-${r.recordedAt.slice(0, 16).replace(/[:T]/g, '-')}.json`, r)}>
                    Download
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}
