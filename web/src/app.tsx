import type { JSX } from 'preact';
import { matchRoute, navigate, route } from './router';
import { accounts, Role } from './state/account';
import { Home } from './ui/screens/Home';
import { Start } from './ui/screens/Start';
import {
  Accuracy,
  Calibrate,
  CandidateLogin,
  ComingUp,
  Exam,
  LiveBoardScreen,
  ExamRoom,
  Exams,
  MySheets,
  NewExam,
  ExamDetail,
  NewPaper,
  NotebookPrint,
  Papers,
  Results,
  ResultSheet,
  Review,
  Setup,
  Sheet,
  SignIn,
  StudentHome,
  Students,
  Today,
  TeacherToday,
  Marking,
  Verify,
  Voices,
} from './ui/screens/lazy';
import { AppHeader } from './ui/components/AppHeader';
import { AutoplayBar, Coach } from './ui/components/Coach';
import { OneTabNotice } from './ui/components/OneTabNotice';
import { ScreenVoice } from './ui/components/ScreenVoice';
import { SettingsPanel } from './ui/components/Settings';

/** A screen, and the space it belongs to (whose sign-in it needs). */
type Screen = { pattern: string; render: (p: Record<string, string>) => JSX.Element; role?: Role };

// Screens that handle speech themselves: the writing screens, the ones with their own voice
// commands (home, the three spaces and the exam room's login), and calibration and the accuracy test (which listen on
// their own). Every other screen gets the commands all screens share, so the microphone never
// goes quiet after moving, whether by voice or Back.
const OWN_VOICE =
  /^\/(?:|student(?:\/[a-z]+)?|teacher(?:\/[a-z]+){0,2}|teacher\/(?:results|exams)\/[a-z0-9-]+(?:\/mark)?|invigilator(?:\/exams\/[a-z0-9-]+)?|exam-room\/[a-z0-9-]+|start|notebook|notebook\/print|calibrate|exam|review|accuracy)\/?$/;

const screens: Screen[] = [
  { pattern: '/', render: () => <Home /> },
  // The student's space
  { pattern: '/student', role: 'student', render: () => <ComingUp /> },
  { pattern: '/student/practice', role: 'student', render: () => <StudentHome /> },
  { pattern: '/student/sheets', role: 'student', render: () => <MySheets /> },
  // The teacher's space
  { pattern: '/teacher', role: 'teacher', render: () => <TeacherToday /> },
  { pattern: '/teacher/papers', role: 'teacher', render: () => <Papers /> },
  { pattern: '/teacher/papers/new', role: 'teacher', render: () => <NewPaper /> },
  { pattern: '/teacher/students', role: 'teacher', render: () => <Students /> },
  { pattern: '/teacher/exams', role: 'teacher', render: () => <Exams /> },
  { pattern: '/teacher/exams/new', role: 'teacher', render: () => <NewExam /> },
  { pattern: '/teacher/exams/:id', role: 'teacher', render: (p) => <ExamDetail id={p.id} /> },
  { pattern: '/teacher/results', role: 'teacher', render: () => <Results /> },
  { pattern: '/teacher/results/:id', role: 'teacher', render: (p) => <ResultSheet id={p.id} /> },
  { pattern: '/teacher/results/:id/mark', role: 'teacher', render: (p) => <Marking id={p.id} /> },
  // The invigilator's space
  { pattern: '/invigilator', role: 'invigilator', render: () => <Today /> },
  { pattern: '/invigilator/exams/:id', role: 'invigilator', render: (p) => <ExamRoom id={p.id} /> },
  // A centre computer: the candidate logs in, then waits for the invigilator to start the exam
  { pattern: '/exam-room/:id', render: (p) => <CandidateLogin id={p.id} /> },
  // Writing, on any laptop
  { pattern: '/notebook', render: () => <Exam /> },
  { pattern: '/notebook/print', render: () => <NotebookPrint /> },
  { pattern: '/setup', render: () => <Setup /> },
  { pattern: '/start', render: () => <Start /> },
  { pattern: '/calibrate', render: () => <Calibrate /> },
  { pattern: '/exam', render: () => <Exam /> },
  { pattern: '/review', render: () => <Review /> },
  { pattern: '/sheet', render: () => <Sheet /> },
  { pattern: '/sheet/:id', render: (p) => <Sheet id={p.id} /> },
  { pattern: '/verify', render: () => <Verify /> },
  { pattern: '/verify/:id', render: (p) => <Verify id={p.id} /> },
  { pattern: '/accuracy', render: () => <Accuracy /> },
  { pattern: '/voices', render: () => <Voices /> },
  { pattern: '/board/:id', render: (p) => <LiveBoardScreen id={p.id} /> },
];

export function App() {
  const path = route.value;
  for (const s of screens) {
    const params = matchRoute(s.pattern, path);
    if (params) {
      // A space shows its sign-in first; once signed in, the page asked for.
      const page = s.role && !accounts.value[s.role] ? <SignIn key={`signin-${s.role}`} role={s.role} /> : s.render(params);
      return (
        <>
          {page}
          {!OWN_VOICE.test(path.split('#')[0]) && <ScreenVoice path={path} />}
          <Coach />
          <AutoplayBar />
          <SettingsPanel />
          <OneTabNotice />
        </>
      );
    }
  }
  return (
    <>
      <NotFound />
      <ScreenVoice path={path} />
      <SettingsPanel />
      <OneTabNotice />
    </>
  );
}

function NotFound() {
  return (
    <main class="screen narrow">
      <AppHeader />
      <h1>Page not found</h1>
      <button class="btn primary" onClick={() => navigate('/')}>
        Go home
      </button>
    </main>
  );
}
