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
export const Voices = lazy(() => import('./Voices').then((m) => m.Voices));
export const StudentHome = lazy(() => import('./StudentHome').then((m) => m.StudentHome));
export const NotebookPrint = lazy(() => import('./NotebookPrint').then((m) => m.NotebookPrint));
export const SignIn = lazy<{ role: 'student' | 'teacher' | 'invigilator' }>(() => import('./SignIn').then((m) => m.SignIn));
export const ComingUp = lazy(() => import('./student/ComingUp').then((m) => m.ComingUp));
export const MySheets = lazy(() => import('./student/MySheets').then((m) => m.MySheets));
export const Papers = lazy(() => import('./teacher/Papers').then((m) => m.Papers));
export const NewPaper = lazy(() => import('./teacher/NewPaper').then((m) => m.NewPaper));
export const Students = lazy(() => import('./teacher/Students').then((m) => m.Students));
export const Exams = lazy(() => import('./teacher/Exams').then((m) => m.Exams));
export const NewExam = lazy(() => import('./teacher/NewExam').then((m) => m.NewExam));
export const ExamDetail = lazy<{ id: string }>(() => import('./teacher/ExamDetail').then((m) => m.ExamDetail));
export const Results = lazy(() => import('./teacher/Results').then((m) => m.Results));
export const ResultSheet = lazy<{ id: string }>(() => import('./teacher/ResultSheet').then((m) => m.ResultSheet));
export const TeacherToday = lazy(() => import('./teacher/TeacherToday').then((m) => m.TeacherToday));
export const Marking = lazy<{ id: string }>(() => import('./teacher/Marking').then((m) => m.Marking));
export const Today = lazy(() => import('./invigilator/Today').then((m) => m.Today));
export const ExamRoom = lazy<{ id: string }>(() => import('./invigilator/ExamRoom').then((m) => m.ExamRoom));
export const CandidateLogin = lazy<{ id: string }>(() => import('./CandidateLogin').then((m) => m.CandidateLogin));
export const LiveBoardScreen = lazy<{ id: string }>(() => import('../invigilator/LiveBoard').then((m) => m.LiveBoardScreen));

/** Fetches the exam screen while the student reads the home page. */
export function preloadExam() {
  const idle = (cb: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(cb) : setTimeout(cb, 300));
  idle(() => {
    void Exam.preload();
    void Review.preload();
  });
}
