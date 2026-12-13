import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { LANGS } from '@shared/langs';
import { spokenPaper } from '../../paper/spoken';
import { engine } from '../../state/exam';
import { getRecognitionCtor } from '../../speech/support';

// Speak the paper: the teacher dictates the whole question paper, with Wispr Flow (it types into
// this box like any text field) or with Bolpen's microphone, and sees the questions appear.

const EXAMPLE =
  'Question 1, 3 marks. Why do we see lightning before we hear thunder? Question 2, 1 mark, multiple choice. Which gas do plants take in to make their food? Option A, oxygen. Option B, carbon dioxide. Question 3, 3 marks. Draw a right-angled triangle ABC with the right angle at B.';

const MODE_NAME = { text: 'Written', maths: 'Maths', diagram: 'Diagram', mcq: 'Multiple choice', msq: 'Multiple select', nat: 'Numerical answer' } as const;

export function SpeakPaper({ onUse }: { onUse: (source: string) => void }) {
  const [said, setSaid] = useState('');
  const [listening, setListening] = useState(false);
  const [used, setUsed] = useState(false);
  const rec = useRef<any>(null);
  const paper = useMemo(() => spokenPaper(said), [said]);
  const marks = paper.questions.reduce((n, q) => n + q.marks, 0);
  const canListen = !!getRecognitionCtor();

  const stop = () => {
    rec.current?.stop();
    rec.current = null;
    setListening(false);
  };
  useEffect(() => stop, []);

  const listen = () => {
    if (listening) return stop();
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    // The exam's own listener would hear "next question" as a command, so it rests meanwhile.
    if (engine.state.value !== 'off') engine.stop();
    const r = new Ctor();
    r.lang = 'en-IN';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e: any) => {
      let add = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) add += ` ${e.results[i][0].transcript}`;
      if (add.trim()) setSaid((s) => `${s}${s && !s.endsWith(' ') ? ' ' : ''}${add.trim()}`);
    };
    r.onend = () => {
      if (rec.current === r) setListening(false);
    };
    r.onerror = () => setListening(false);
    rec.current = r;
    r.start();
    setListening(true);
    setUsed(false);
  };

  return (
    <section class="card stack speak-paper" data-testid="speak-paper">
      <div class="speak-paper-head">
        <h2>Speak the paper</h2>
        <span class="badge neutral">Works with Wispr Flow</span>
      </div>
      <div class="speak-paper-body">
        <div class="stack">
          <textarea
            class="paper-text"
            data-testid="speak-paper-input"
            value={said}
            placeholder={EXAMPLE}
            onInput={(e) => {
              setSaid(e.currentTarget.value);
              setUsed(false);
            }}
            aria-label="The question paper, as you would read it out"
          />
          <div class="row">
            {canListen && (
              <button class={`btn${listening ? ' primary' : ''}`} onClick={listen} aria-pressed={listening} data-testid="speak-paper-mic">
                {listening ? 'Stop listening' : 'Dictate with Bolpen'}
              </button>
            )}
            {!said && (
              <button class="btn" onClick={() => setSaid(EXAMPLE)} data-testid="speak-paper-example">
                Try the example
              </button>
            )}
            {said && (
              <button class="btn" onClick={() => setSaid('')}>
                Clear
              </button>
            )}
          </div>
        </div>
        <div class="stack">
          <ol class="speak-paper-list" data-testid="speak-paper-list" aria-live="polite">
            {paper.questions.map((q, k) => (
              <li key={k}>
                <div class="small muted">
                  {q.marks} {q.marks === 1 ? 'mark' : 'marks'} · {MODE_NAME[q.mode]} · {LANGS[q.lang].native}
                </div>
                <div lang={q.lang}>{q.text}</div>
                {q.options.length > 0 && (
                  <ol class="speak-paper-options" type="A">
                    {q.options.map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ol>
          {paper.title && <div class="small muted">Title: {paper.title}</div>}
          {paper.notes.map((n) => (
            <div key={n} class="small notice">
              {n}
            </div>
          ))}
          <button
            class="btn primary"
            disabled={!paper.questions.length}
            data-testid="speak-paper-use"
            onClick={() => {
              stop();
              onUse(paper.source);
              setUsed(true);
            }}
          >
            {used ? 'Paper loaded' : paper.questions.length ? `Use this paper · ${paper.questions.length} ${paper.questions.length === 1 ? 'question' : 'questions'}, ${marks} marks` : 'Use this paper'}
          </button>
        </div>
      </div>
    </section>
  );
}
