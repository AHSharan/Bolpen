import { render } from 'preact';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/600.css';
import '@fontsource/noto-sans/700.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/700.css';
import '@fontsource/noto-serif/400.css';
import '@fontsource/noto-serif/500.css';
import '@fontsource/noto-serif/600.css';
import '@fontsource/noto-serif/700.css';
import '@fontsource/noto-serif/500-italic.css';
// Each script's own fonts. Their unicode-range subsets mean a page downloads only the scripts
// it shows.
import '@fontsource/noto-serif-devanagari/400.css';
import '@fontsource/noto-serif-devanagari/600.css';
import '@fontsource/noto-sans-telugu/400.css';
import '@fontsource/noto-sans-telugu/600.css';
import '@fontsource/noto-serif-telugu/400.css';
import '@fontsource/noto-serif-telugu/600.css';
import '@fontsource/noto-sans-gujarati/400.css';
import '@fontsource/noto-sans-gujarati/600.css';
import '@fontsource/noto-serif-gujarati/400.css';
import '@fontsource/noto-serif-gujarati/600.css';
import '@fontsource/noto-sans-kannada/400.css';
import '@fontsource/noto-sans-kannada/600.css';
import '@fontsource/noto-serif-kannada/400.css';
import '@fontsource/noto-serif-kannada/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import 'katex/dist/katex.min.css';
import './ui/styles.css';
import './ui/theme-booklet.css';
// Every form field in one booklet look (after the two above, so it wins over their field rules).
import './ui/forms.css';
import './state/prefs';
import { App } from './app';
import { loadServerConfig } from './state/setup';
import { registerServiceWorker } from './state/network';
import { watchOutbox } from './trust/submit';

loadServerConfig().finally(() => render(<App />, document.getElementById('app')!));
registerServiceWorker();
// Answer sheets submitted with no internet are sent now, or as soon as it is back.
watchOutbox();
