import type { JSX } from 'preact';
import { matchRoute, navigate, route } from './router';
import { Home } from './ui/screens/Home';
import { Start } from './ui/screens/Start';
import { Accuracy, Calibrate, Exam, LiveBoardScreen, NotebookPrint, Review, Setup, Sheet, StudentHome, TeacherHome, Verify } from './ui/screens/lazy';
import { AppHeader } from './ui/components/AppHeader';
import { AutoplayBar, Coach } from './ui/components/Coach';
import { ScreenVoice } from './ui/components/ScreenVoice';

type Screen = { pattern: string; render: (p: Record<string, string>) => JSX.Element };

// Screens that handle speech themselves: the writing screens, the ones with their own voice
// commands, and calibration and the accuracy test (which listen on their own). Every other screen gets the commands all
// screens share, so the microphone never goes quiet after moving, whether by voice or Back.
const OWN_VOICE = /^\/(?:|student|start|notebook|notebook\/print|calibrate|exam|review|accuracy)\/?$/;

const screens: Screen[] = [
  { pattern: '/', render: () => <Home /> },
  { pattern: '/student', render: () => <StudentHome /> },
  { pattern: '/teacher', render: () => <TeacherHome /> },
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
  { pattern: '/board/:id', render: (p) => <LiveBoardScreen id={p.id} /> },
];

export function App() {
  const path = route.value;
  for (const s of screens) {
    const params = matchRoute(s.pattern, path);
    if (params)
      return (
        <>
          {s.render(params)}
          {!OWN_VOICE.test(path.split('#')[0]) && <ScreenVoice path={path} />}
          <Coach />
          <AutoplayBar />
        </>
      );
  }
  return (
    <>
      <NotFound />
      <ScreenVoice path={path} />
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
