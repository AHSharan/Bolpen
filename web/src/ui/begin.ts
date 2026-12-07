import type { Student } from '@shared/centre';
import { centreApi } from '../api';
import { navigate } from '../router';
import { hasRecognition } from '../speech/support';
import { CalibrationProfile, demoCalibration, loadCalibration } from '../state/calibration-types';
import { resetExamState, startListening, startSession } from '../state/exam';
import { playWholeDemo, startGuide } from '../state/guide';
import { defaultSetup, ensureDemoSetup, loadSetup, saveSetup, serverConfig, SetupConfig, setupFromCentre } from '../state/setup';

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
  const setup = opts.setup ?? (opts.demoPaper ? defaultSetup() : ((serverConfig.value.demoMode ? ensureDemoSetup() : null) ?? loadSetup()));
  if (!setup) return navigate('/setup');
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
 * Joins an exam set in the centre: the server checks the start code, then the exam starts on this
 * laptop the same way as a single-laptop exam (the setup saved here, then the exam screen).
 */
export async function joinCentreExam(examId: string, student: Student, code: string) {
  const { exam, paper } = await centreApi.join(examId, student.id, code);
  const setup = setupFromCentre(exam, paper, student, code);
  saveSetup(setup);
  resetExamState();
  await beginExam(undefined, { setup });
}