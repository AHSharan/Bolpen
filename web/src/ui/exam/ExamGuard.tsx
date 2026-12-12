import { signal } from '@preact/signals';
import { createPortal } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { navigate } from '../../router';
import {
  askCamera,
  cameraNote,
  cameraState,
  cameraStream,
  declineCamera,
  noteCamera,
  reopenCameraIfAllowed,
  snapshotNow,
  startSnapshots,
} from '../../state/camera';
import { currentQuestion, log, remainingMs, session, showChip } from '../../state/exam';
import { startLive } from '../../state/live';
import { backAtExam, blocked, BOARD_LOCK, CODE_WAIT_MS, codeTries, copyBlocked, leaveBlocked, leftExam, lockMode, REASONS, unlockWithCode } from '../../state/lock';
import { loadSetup, serverConfig } from '../../state/setup';
import { earcon } from '../../speech/earcons';
import { enterFullscreen } from '../begin';
import { Icon } from '../components/Icon';
import './guard.css';

// Everything around an exam that is not the answer: noticing the student leave, lock mode's lock
// screen, the invigilator's pause, the camera, and the live status to the invigilator's board.

const fullscreen = signal(typeof document !== 'undefined' && !!document.fullscreenElement);
const canFullscreen = () => typeof document !== 'undefined' && document.fullscreenEnabled !== false && !!document.documentElement.requestFullscreen;

/** The screens a student may move between during the exam (Back between them is fine). */
const EXAM_SCREENS = /^\/(?:exam|review)\/?$/;

function fmtClock(ms: number) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

const timeOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Shown on the exam and review screens of an exam (never a notebook). Drawn outside the exam's own page, which is inert while it is covered. */
export function ExamGuard() {
  const s = session.value;
  useLeaveWatch(!!s && !s.submitted && s.header.kind !== 'notebook');
  useLockWatch(lockMode.value);
  useExtras();
  if (!s || s.submitted || s.header.kind === 'notebook') return null;
  return createPortal(
    <>
      <SelfView />
      {lockMode.value && !blocked.value && !fullscreen.value && canFullscreen() && <FullscreenBar />}
      {s.locked ? <LockScreen /> : s.held ? <HoldScreen /> : s.camera ? <CameraConsent /> : null}
    </>,
    document.body,
  );
}

/** Leaving the window or the tab is recorded in every exam (and locks in lock mode); pasting is blocked. */
function useLeaveWatch(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const onBlur = () => void leftExam(REASONS.window);
    // A function of this screen's own: the waiting room's clean-up must not remove the exam's.
    const onFocus = () => backAtExam();
    const onVis = () => (document.visibilityState === 'hidden' ? void leftExam(REASONS.tab) : document.hasFocus() && backAtExam());
    // Tab past the last control (or Shift+Tab before the first) would take the focus out of the
    // page, into the browser, and that is leaving the exam window: a keyboard user would lock
    // their own exam. During the exam the focus goes round instead.
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
      const all = focusable();
      if (!all.length) return;
      const first = all[0];
      const last = all[all.length - 1];
      const at = document.activeElement;
      // With the focus on nothing (the body), the browser starts from where the focus last was:
      // after a closed dialog, such as the camera question drawn after the page, that is past the
      // last control, and Tab would leave the page. Start from the first control instead.
      if (!e.shiftKey && (at === last || !at || at === document.body)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && (at === first || !at || at === document.body)) {
        e.preventDefault();
        last.focus();
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      void log({ type: 'paste_blocked', questionId: currentQuestion.value?.id ?? null, data: { length: e.clipboardData?.getData('text').length ?? 0 } });
      showChip('Pasting is blocked during the exam. This was recorded.', 'blocked');
      earcon('blocked');
    };
    addEventListener('blur', onBlur);
    addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('paste', onPaste, true);
    document.addEventListener('keydown', onTab);
    return () => {
      removeEventListener('blur', onBlur);
      removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('paste', onPaste, true);
      document.removeEventListener('keydown', onTab);
    };
  }, [on]);
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** What Tab can reach now, in order: shown, and not behind an open dialog or a lock (inert). */
function focusable(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[inert]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
}

/** Where text may be selected in lock mode: the answer, and boxes to type in. */
const SELECTABLE = '.answer, input, textarea, select, [contenteditable="true"]';

/** Lock mode: full screen, no copying, no right-click menu, no dragging, and Back and closing are caught. */
function useLockWatch(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const here = location.pathname;
    let wasFull = !!document.fullscreenElement;
    fullscreen.value = wasFull;
    const onFullscreen = () => {
      const now = !!document.fullscreenElement;
      fullscreen.value = now;
      if (wasFull && !now) void leftExam(REASONS.fullscreen);
      wasFull = now;
    };
    // Any key or click brings full screen back (the browser allows it only then).
    const onGesture = () => {
      if (!document.fullscreenElement && !blocked.value && canFullscreen()) enterFullscreen();
    };
    const block = (what: 'copy' | 'cut' | 'drop') => (e: Event) => {
      e.preventDefault();
      copyBlocked(what);
    };
    const onCopy = block('copy');
    const onCut = block('cut');
    const onDrop = block('drop');
    const prevent = (e: Event) => e.preventDefault();
    const onSelect = (e: Event) => {
      const t = e.target as Node | null;
      const el = t && (t.nodeType === 1 ? (t as Element) : t.parentElement);
      if (!el?.closest(SELECTABLE)) e.preventDefault();
    };
    const onPop = () => {
      if (EXAM_SCREENS.test(location.pathname)) return;
      leaveBlocked('back');
      navigate(here);
      showChip('Going back is blocked during the exam. This was recorded.', 'blocked');
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      leaveBlocked('close');
      e.preventDefault();
      e.returnValue = '';
    };
    document.addEventListener('fullscreenchange', onFullscreen);
    document.addEventListener('pointerdown', onGesture, true);
    document.addEventListener('keydown', onGesture, true);
    document.addEventListener('copy', onCopy, true);
    document.addEventListener('cut', onCut, true);
    document.addEventListener('drop', onDrop, true);
    document.addEventListener('dragstart', prevent, true);
    document.addEventListener('dragover', prevent, true);
    document.addEventListener('contextmenu', prevent, true);
    document.addEventListener('selectstart', onSelect, true);
    document.documentElement.classList.add('lock-mode');
    addEventListener('popstate', onPop);
    addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.removeEventListener('pointerdown', onGesture, true);
      document.removeEventListener('keydown', onGesture, true);
      document.removeEventListener('copy', onCopy, true);
      document.removeEventListener('cut', onCut, true);
      document.removeEventListener('drop', onDrop, true);
      document.removeEventListener('dragstart', prevent, true);
      document.removeEventListener('dragover', prevent, true);
      document.removeEventListener('contextmenu', prevent, true);
      document.removeEventListener('selectstart', onSelect, true);
      document.documentElement.classList.remove('lock-mode');
      removeEventListener('popstate', onPop);
      removeEventListener('beforeunload', onUnload);
    };
  }, [on]);
}

/** The live status (an exam set by the exam centre) and the camera. */
function useExtras() {
  const s = session.value;
  const id = s && !s.submitted ? s.id : null;
  const centre = !!s?.centre;
  const camera = !!s?.camera;
  useEffect(() => {
    if (!id) return;
    if (centre) startLive();
    if (camera) {
      // Only after a refresh, when the student turned it on in this exam (even under a lock screen).
      void reopenCameraIfAllowed();
      startSnapshots();
    }
    // Submitted or put away, the camera goes off with the exam (see state/camera.ts).
  }, [id, centre, camera]);
  const state = cameraState.value;
  useEffect(() => {
    if (!id || !camera) return;
    void noteCamera(state);
    // Turned on during the exam: the invigilator gets a picture straight away.
    if (state === 'on') void snapshotNow();
  }, [id, camera, state]);
}

function FullscreenBar() {
  return (
    <div class="guard-bar" role="status" data-testid="fullscreen-bar">
      <span>Full screen is off.</span>
      <button class="btn small-btn" onClick={() => enterFullscreen()}>
        Back to full screen
      </button>
    </div>
  );
}

function LockScreen() {
  // A centre exam is unlocked only from the invigilator's board: no code here.
  return session.value!.centre ? <CentreLockScreen /> : <CodeLockScreen />;
}

function CentreLockScreen() {
  const s = session.value!;
  const lock = s.locked!;
  const byInvigilator = lock.reason === BOARD_LOCK;
  return (
    <div class="guard-overlay is-locked" role="dialog" aria-modal="true" aria-labelledby="lock-title" aria-describedby="lock-why" data-testid="lock-screen">
      <div class="guard-panel">
        <span class="guard-icon" aria-hidden="true">
          <Icon name="shield" />
        </span>
        <h1 id="lock-title">Exam paused</h1>
        <p class="guard-lead">{byInvigilator ? 'Your invigilator locked this computer.' : 'Your invigilator has been told.'}</p>
        <p class="small muted" id="lock-why" data-testid="lock-reason">
          {byInvigilator ? '' : `You ${lock.reason} at ${timeOf(lock.at)}`}
          {!byInvigilator && !s.waiting ? ' · ' : ''}
          {!s.waiting && (
            <>
              <span class="mono">{fmtClock(remainingMs.value)}</span> left
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function CodeLockScreen() {
  const s = session.value!;
  const lock = s.locked!;
  const [code, setCode] = useState('');
  const [extra, setExtra] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const tries = codeTries.value;
  const demoCode = serverConfig.value.demoMode ? loadSetup()?.code : null;

  useEffect(() => {
    input.current?.focus();
  }, []);

  async function submit(e: Event) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    // Inside the click: the browser allows full screen only now.
    enterFullscreen();
    const r = await unlockWithCode(code, extra);
    setBusy(false);
    if (r === 'unlocked' || r === 'not_locked') return;
    setCode('');
    setMsg(
      r === 'wait' || codeTries.value.waitUntil > Date.now()
        ? `Too many wrong codes. Wait ${Math.round(CODE_WAIT_MS / 1000)} seconds, then try again.`
        : 'That is not the start code for this exam.',
    );
    input.current?.focus();
  }

  return (
    <div class="guard-overlay is-locked" role="dialog" aria-modal="true" aria-labelledby="lock-title" aria-describedby="lock-why" data-testid="lock-screen">
      <div class="guard-panel">
        <span class="guard-icon" aria-hidden="true">
          <Icon name="shield" />
        </span>
        <h1 id="lock-title">Exam paused</h1>
        <p class="guard-lead">Your invigilator can unlock it.</p>
        <p class="small muted" id="lock-why" data-testid="lock-reason">
          You {lock.reason} at {timeOf(lock.at)}. The exam clock keeps running: <span class="mono">{fmtClock(remainingMs.value)}</span> left.
        </p>
        <form class="guard-form" onSubmit={submit}>
          <h2 class="guard-for">For the invigilator</h2>
          <label class="field" htmlFor="unlock-code">
            Start code
          </label>
          <input
            id="unlock-code"
            ref={input}
            class="code-input"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            value={code}
            onInput={(e) => setCode(e.currentTarget.value)}
            data-testid="unlock-code"
          />
          <label class="field">
            Add time
            <select value={String(extra)} onChange={(e) => setExtra(Number(e.currentTarget.value))} data-testid="unlock-add-time">
              <option value="0">No extra time</option>
              <option value="5">5 minutes</option>
              <option value="10">10 minutes</option>
              <option value="15">15 minutes</option>
            </select>
          </label>
          <button class="btn primary big" type="submit" disabled={busy || !code.trim() || tries.waitUntil > Date.now()} data-testid="unlock">
            Unlock
          </button>
          {msg && (
            <p class="notice error" role="alert" data-testid="unlock-msg">
              {msg}
            </p>
          )}
          {demoCode && (
            <p class="small faint" style={{ margin: 0 }}>
              Demo code: <strong class="mono">{demoCode}</strong>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}

function HoldScreen() {
  return (
    <div class="guard-overlay is-held" role="dialog" aria-modal="true" aria-labelledby="hold-title" data-testid="hold-screen">
      <div class="guard-panel">
        <span class="guard-icon" aria-hidden="true">
          <Icon name="micOff" />
        </span>
        <h1 id="hold-title">Your invigilator paused the exam</h1>
        <p class="guard-lead">The clock is stopped.</p>
        <p class="small muted">
          <span class="mono">{fmtClock(remainingMs.value)}</span> left
        </p>
      </div>
    </div>
  );
}

/**
 * Asked before the paper, once in each exam that uses the camera, unless it was turned on before
 * the start: in the waiting room, or as the exam opens for a student who logs in after the start.
 * After a refresh it asks only if the camera did not come back.
 */
function CameraConsent() {
  const s = session.value!;
  const state = cameraState.value;
  const [ready, setReady] = useState(false);
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // After a refresh the camera comes back by itself only if the student turned it on in this exam.
    void reopenCameraIfAllowed().finally(() => setReady(true));
  }, []);
  const asking = ready && s.cameraConsent !== false && (state === 'off' || state === 'asking');
  useEffect(() => {
    if (!asking) return;
    // The page behind waits for the answer: nothing on it can be reached or read until then.
    const page = document.getElementById('app');
    page?.setAttribute('inert', '');
    yes.current?.focus();
    return () => page?.removeAttribute('inert');
  }, [asking]);
  if (!asking) return null;
  return (
    <div class="guard-overlay" role="dialog" aria-modal="true" aria-labelledby="camera-title" aria-describedby="camera-why" data-testid="camera-consent">
      <div class="guard-panel">
        <h1 id="camera-title">This exam uses your camera</h1>
        <p class="guard-lead" id="camera-why">
          {cameraNote(!!s.centre)}
        </p>
        <p class="small muted" data-testid="camera-without">
          If you choose No thanks, you can still write the exam. {s.centre ? 'Your invigilator sees that the camera is off.' : 'Your answer sheet says the camera was off.'}
        </p>
        {state === 'asking' ? (
          <p class="small muted" role="status">
            Choose Allow in the browser prompt.
          </p>
        ) : (
          <div class="row" style={{ justifyContent: 'center' }}>
            <button ref={yes} class="btn primary big" onClick={() => void askCamera()} data-testid="camera-on">
              Turn on the camera
            </button>
            <button class="btn" onClick={declineCamera} data-testid="camera-decline">
              No thanks
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SelfView() {
  const s = session.value!;
  const stream = cameraStream.value;
  const state = cameraState.value;
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = video.current;
    if (!v || v.srcObject === stream) return;
    v.srcObject = stream;
    if (stream) void v.play().catch(() => {});
  }, [stream]);
  if (!s.camera) return null;
  if (!stream) {
    if (state === 'off' || state === 'asking') return null;
    return (
      <div class="selfview is-off" data-testid="selfview-off">
        Camera off
      </div>
    );
  }
  return (
    <div class="selfview" data-testid="selfview">
      <video ref={video} muted playsInline autoPlay aria-hidden="true" />
      <span>Camera on</span>
    </div>
  );
}
