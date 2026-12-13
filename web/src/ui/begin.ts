import { centreApi } from '../api';
import { navigate } from '../router';
import { hasRecognition } from '../speech/support';
import { CalibrationProfile, demoCalibration, loadCalibration } from '../state/calibration-types';
import { accounts, asSignedIn, signIn } from '../state/account';
import { resetExamState, startListening, startSession } from '../state/exam';
import { playWholeDemo, startGuide } from '../state/guide';
import { defaultSetup, demoSetup, ensureDemoSetup, loadSetup, saveSetup, serverConfig, SetupConfig, setupFromCentre } from '../state/setup';

// One way into the exam from every screen. It must run inside a click: the browser
// only allows fullscreen and the microphone after a user gesture.

export function enterFullscreen() {
  try {
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.()?.catch(() => {});
  } catch {
    /* not allowed here: fine */
  }
}

/** No question asked: the student's saved calibration, else sensible demo defaults. */
export function defaultProfile(roll: string): CalibrationProfile | null {
  return loadCalibration(roll) ?? (serverConfig.value.demoMode ? demoCalibration(roll) : null);
}

export async function beginExam(profile?: CalibrationProfile | null, opts: { listen?: boolean; demoPaper?: boolean; setup?: SetupConfig } = {}) {
  const listen = opts.listen ?? true;
  // The guided and self-playing demos always use the demo paper (a teacher's saved paper is left as it is).
  const chosen = opts.setup ?? (opts.demoPaper ? demoSetup() : ((serverConfig.value.demoMode ? ensureDemoSetup() : null) ?? loadSetup()));
  if (!chosen) return navigate('/setup');
  const setup = asSignedIn(chosen);
  if (listen) enterFullscreen();
  await startSession(setup, profile === undefined ? defaultProfile(setup.roll) : profile);
  navigate('/exam');
  if (hasRecognition && listen) void startListening();
}

/** A finished, signed answer sheet in about half a minute: the demo script plays itself (no microphone). */
export async function beginFinishedDemo() {
  await beginExam(undefined, { listen: false, demoPaper: true });
  await playWholeDemo();
}

/** The guided demo: a fresh demo exam with the coach on top. */
export async function beginGuidedDemo() {
  startGuide();
  await beginExam(undefined, { demoPaper: true });
}

/**
 * A candidate logs in at a centre computer (roll number and date of birth, checked by the
 * server). Before the start the computer goes to the waiting room, in full screen and locked,
 * until the invigilator starts the exam; after the start the exam opens at once, its clock
 * counting from the server's start time. Runs inside the click, for full screen.
 */
export async function loginToCentreExam(examId: string, roll: string, dob: string) {
  const sentAt = Date.now();
  const { exam, paper, student, serverNow } = await centreApi.login(examId, roll, dob);
  // The server's clock minus this computer's (half the round trip either way is close enough).
  const skew = Number.isFinite(serverNow) ? serverNow - (sentAt + Date.now()) / 2 : 0;
  const setup = setupFromCentre(exam, paper, student);
  saveSetup(setup);
  // The roll number and date of birth say who is here now: a different student signed in on this
  // computer is signed out, so the exam is never taken for theirs.
  const was = accounts.value.student;
  if (was && was.studentId !== student.id) signIn({ role: 'student', name: student.name, studentId: student.id, roll: student.roll, group: student.group });
  resetExamState();
  enterFullscreen();
  const started = exam.status === 'live' && exam.startedAt;
  await startSession(setup, defaultProfile(setup.roll), started ? { startedAtMs: Math.min(Date.now(), Date.parse(started) - skew), startedAt: started } : { waiting: true });
  navigate('/exam');
  if (started && hasRecognition) void startListening();
}