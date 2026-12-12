import { render } from 'preact';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/600.css';
import '@fontsource/noto-sans/700.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/700.css';
import '@fontsource/noto-serif/500.css';
import '@fontsource/noto-serif/600.css';
import '@fontsource/noto-serif/500-italic.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import 'katex/dist/katex.min.css';
import './ui/styles.css';
import './ui/theme-booklet.css';
import './state/prefs';
import { App } from './app';
import { loadServerConfig } from './state/setup';
import { registerServiceWorker } from './state/network';
import { watchOutbox } from './trust/submit';

loadServerConfig().finally(() => render(<App />, document.getElementById('app')!));
registerServiceWorker();
// Answer sheets submitted with no internet are sent now, or as soon as it is back.
watchOutbox();
