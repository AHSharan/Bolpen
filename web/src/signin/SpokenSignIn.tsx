import { useEffect, useRef, useState } from 'preact/hooks';
import type { Lang } from '@shared/langs';
import { centreApi } from '../api';
import { hasRecognition } from '../speech/support';
import { speak, stopSpeaking } from '../speech/speaker';
import { dobSlashes } from '../state/centre';
import { engine, recogniserLang, startListening } from '../state/exam';
import { navTake } from '../state/voice-nav';
import { Icon } from '../ui/components/Icon';
import { begin, hear, retry, type Conversation } from './spoken';
import { SIGN_IN_WORDS } from './words';
import './signin.css';

const NAME_KEY = 'bolpen.computer';
/** This computer's short name in the hall ("K7P2"), made once and kept: letters and digits that are not mistaken for each other. */
export function computerName(): string {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => 'ACDEFHJKMNPQRTUVWXY34679'[b % 24]).join('');
  try {
    const saved = localStorage.getItem(NAME_KEY);
    if (saved && /^[A-Z0-9]{3,8}$/.test(saved)) return saved;
    const name = make();
    localStorage.setItem(NAME_KEY, name);
    return name;
  } catch {
    return make();
  }
}

/** Tells the centre this computer is at the exam's login page, and who the board put here. */
export function useSeat(examId: string, on: boolean) {
  const [computer] = useState(computerName);
  const [student, setStudent] = useState<{ name: string; roll: string } | null>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    const ask = () =>
      centreApi
        .seatHere(examId, computer)
        .then((r) => alive && setStudent((was) => (r.student?.roll === was?.roll ? was : (r.student ?? null))))
        .catch(() => {});
    void ask();
    const t = setInterval(() => void ask(), 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [examId, computer, on]);
  return { computer, student };
}

/**
 * "Sign in by voice": Bolpen asks for the roll number and the date of birth, reads each back and
 * waits for yes. The boxes fill in as it goes and typing still works. `submit` signs in and
 * answers with what went wrong, if anything.
 */
export function SpokenSignIn({
  lang,
  roll,
  seat,
  fill,
  submit,
}: {
  lang: Lang;
  roll: string;
  /** The student the board put here, name and roll number together. */
  seat: { name: string; roll: string } | null;
  fill: (f: { roll?: string; dob?: string }) => void;
  submit: (roll: string, dob: string) => Promise<string | void>;
}) {
  const w = SIGN_IN_WORDS[lang];
  const [on, setOn] = useState(false);
  const talk = useRef<Conversation | null>(null);

  function ask(text: string) {
    if (navTake.peek()) navTake.value = { ...navTake.peek()!, text };
    void speak(text, lang);
  }

  function stop(said?: string) {
    talk.current = null;
    navTake.value = null;
    setOn(false);
    // The page's own commands are in English, as before.
    engine.setLang(recogniserLang('en'));
    if (said) void speak(said, lang);
  }

  async function turn(said: string[]): Promise<{ text: string; ok: boolean }> {
    const was = talk.current;
    if (!was) return { text: '', ok: false };
    const r = hear(was, said, w, lang);
    talk.current = r.state;
    // Only what changed: something typed meanwhile stays.
    if (r.state.roll !== was.roll) fill({ roll: r.state.roll });
    if (r.state.dob !== was.dob) fill({ dob: r.state.dob ? dobSlashes(r.state.dob) : '' });
    if (r.state.step === 'off') {
      stop(r.say);
      return { text: r.say, ok: true };
    }
    ask(r.say);
    if (r.state.step === 'done') {
      const wrong = await submit(r.state.roll, r.state.dob);
      if (!wrong) {
        // In the exam now: the conversation is over.
        talk.current = null;
        navTake.value = null;
        stopSpeaking();
        return { text: r.say, ok: true };
      }
      // Only wrong details are worth asking for again. After too many tries, or with no network, the
      // boxes keep what was said and the student needs the invigilator or the Sign in button.
      if (!/is wrong\.$/.test(wrong)) {
        const why = /^Too many/.test(wrong) ? w.tooMany : wrong;
        stop(why);
        return { text: why, ok: false };
      }
      const again = retry(r.state, w.wrong, w);
      talk.current = again.state;
      fill({ roll: again.state.roll, dob: '' });
      ask(again.say);
      return { text: again.say, ok: false };
    }
    return { text: r.say, ok: r.state.step !== was.step || r.state.roll !== was.roll || r.state.dob !== was.dob };
  }

  async function start() {
    const b = begin(w, { roll: seat?.roll ?? roll, seat: seat?.name });
    talk.current = b.state;
    setOn(true);
    navTake.value = { text: b.say, take: turn };
    if (engine.state.value === 'off') await startListening();
    // The question is in the exam's language, so the answer is listened for in it.
    engine.setLang(recogniserLang(lang));
    if (talk.current === b.state) void speak(b.say, lang);
  }

  // The board gave this computer its candidate: with voice already on, Bolpen asks for the date of
  // birth by itself; a conversation about the roll number is over.
  useEffect(() => {
    if (seat && (on || engine.state.value !== 'off')) void start();
  }, [seat?.roll]);
  useEffect(() => () => void (navTake.value = null), []);

  if (!hasRecognition) return null;
  return (
    <div class="spoken-signin">
      <button type="button" class={`btn${on ? '' : ' primary'} big`} onClick={() => (on ? stop(w.stopped) : void start())} aria-pressed={on} data-testid="signin-voice">
        <Icon name={on ? 'micOff' : 'mic'} /> {on ? w.stop : w.button}
      </button>
      {on && (
        <p class="spoken-signin-ask" role="status" data-testid="signin-voice-ask">
          {navTake.value?.text}
        </p>
      )}
    </div>
  );
}
