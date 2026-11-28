import { matchRoute, navigate, route } from './router';
import { Home } from './ui/screens/Home';
import { Setup } from './ui/screens/Setup';
import { Start } from './ui/screens/Start';
import { Exam } from './ui/screens/Exam';
import { Review } from './ui/screens/Review';
import { Wordmark } from './ui/components/Wordmark';

type Screen = { pattern: string; render: (p: Record<string, string>) => preact.JSX.Element };

const screens: Screen[] = [
  { pattern: '/', render: () => <Home /> },
  { pattern: '/setup', render: () => <Setup /> },
  { pattern: '/start', render: () => <Start /> },
  { pattern: '/exam', render: () => <Exam /> },
  { pattern: '/review', render: () => <Review /> },
];

export function App() {
  const path = route.value;
  for (const s of screens) {
    const params = matchRoute(s.pattern, path);
    if (params) return s.render(params);
  }
  return <NotFound />;
}

function NotFound() {
  return (
    <main class="screen narrow">
      <div class="header">
        <Wordmark />
      </div>
      <h1>Page not found</h1>
      <button class="btn primary" onClick={() => navigate('/')}>
        Go home
      </button>
    </main>
  );
}
