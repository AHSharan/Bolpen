import { matchRoute, navigate, route } from './router';
import { Home } from './ui/screens/Home';
import { Setup } from './ui/screens/Setup';
import { Start } from './ui/screens/Start';
import { Exam } from './ui/screens/Exam';
import { Review } from './ui/screens/Review';
import { Calibrate } from './ui/screens/Calibrate';
import { Sheet } from './ui/screens/Sheet';
import { Verify } from './ui/screens/Verify';
import { AppHeader } from './ui/components/AppHeader';
import { AutoplayBar, Coach } from './ui/components/Coach';

type Screen = { pattern: string; render: (p: Record<string, string>) => preact.JSX.Element };

const screens: Screen[] = [
  { pattern: '/', render: () => <Home /> },
  { pattern: '/setup', render: () => <Setup /> },
  { pattern: '/start', render: () => <Start /> },
  { pattern: '/calibrate', render: () => <Calibrate /> },
  { pattern: '/exam', render: () => <Exam /> },
  { pattern: '/review', render: () => <Review /> },
  { pattern: '/sheet', render: () => <Sheet /> },
  { pattern: '/sheet/:id', render: (p) => <Sheet id={p.id} /> },
  { pattern: '/verify', render: () => <Verify /> },
  { pattern: '/verify/:id', render: (p) => <Verify id={p.id} /> },
];

export function App() {
  const path = route.value;
  for (const s of screens) {
    const params = matchRoute(s.pattern, path);
    if (params)
      return (
        <>
          {s.render(params)}
          <Coach />
          <AutoplayBar />
        </>
      );
  }
  return <NotFound />;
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
