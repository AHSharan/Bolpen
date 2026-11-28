import { navigate } from '../router';
import { hasRecognition } from '../speech/support';
import { CalibrationProfile, demoCalibration, loadCalibration } from '../state/calibration-types';
import { startListening, startSession } from '../state/exam';
import { startGuide } from '../state/guide';
import { ensureDemoSetup, loadSetup, serverConfig } from '../state/setup';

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

export async function beginExam(profile?: CalibrationProfile | null) {
  const setup = (serverConfig.value.demoMode ? ensureDemoSetup() : null) ?? loadSetup();
  if (!setup) return navigate('/setup');
  enterFullscreen();
  await startSession(setup, profile === undefined ? defaultProfile(setup.roll) : profile);
  navigate('/exam');
  if (hasRecognition) void startListening();
}

/** The guided demo: a fresh demo exam with the coach on top. */
export async function beginGuidedDemo() {
  startGuide();
  await beginExam();
}
