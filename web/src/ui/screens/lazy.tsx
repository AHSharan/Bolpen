import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';

// Screens other than home load when first needed. The exam screen is fetched in the
// background while the home page is showing, so starting is instant.
function lazy<P extends object = Record<string, never>>(load: () => Promise<unknown>) {
  let Loaded: ((p: P) => JSX.Element) | null = null;
  let pending: Promise<void> | null = null;
  const fetch = () => (pending ??= load().then((c) => void (Loaded = c as (p: P) => JSX.Element)));
  function LazyScreen(p: P) {
    const [, rerender] = useState(0);
    useEffect(() => {
      let alive = true;
      if (!Loaded) void fetch().then(() => alive && rerender((n) => n + 1));
      return () => {
        alive = false;
      };
    }, []);
    return Loaded ? <Loaded {...p} /> : <main class="screen" aria-busy="true" />;
  }
  LazyScreen.preload = fetch;
  return LazyScreen;
}

export const Exam = lazy(() => import('./Exam').then((m) => m.Exam));
export const Review = lazy(() => import('./Review').then((m) => m.Review));
export const Sheet = lazy<{ id?: string }>(() => import('./Sheet').then((m) => m.Sheet));
export const Verify = lazy<{ id?: string }>(() => import('./Verify').then((m) => m.Verify));
export const Setup = lazy(() => import('./Setup').then((m) => m.Setup));
export const Calibrate = lazy(() => import('./Calibrate').then((m) => m.Calibrate));
export const Accuracy = lazy(() => import('./Accuracy').then((m) => m.Accuracy));
export const StudentHome = lazy(() => import('./StudentHome').then((m) => m.StudentHome));
export const TeacherHome = lazy(() => import('./TeacherHome').then((m) => m.TeacherHome));
export const NotebookPrint = lazy(() => import('./NotebookPrint').then((m) => m.NotebookPrint));
export const LiveBoardScreen = lazy<{ id: string }>(() => import('../invigilator/LiveBoard').then((m) => m.LiveBoardScreen));

/** Fetches the exam screen while the student reads the home page. */
export function preloadExam() {
  const idle = (cb: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(cb) : setTimeout(cb, 300));
  idle(() => {
    void Exam.preload();
    void Review.preload();
  });
}
