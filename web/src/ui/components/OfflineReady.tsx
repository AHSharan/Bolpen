import { Fragment, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { LANGS, type Lang } from '@shared/langs';
import type { Paper } from '@shared/paper';
import { installOnDevice, onDeviceAvailability, type OnDeviceState } from '../../speech/engine';
import { offlineVoice } from '../../speech/speaker';
import { appCached, isDevBuild, serviceWorkerSupported } from '../../state/network';
import { loadSetup, saveSetup } from '../../state/setup';
import { Icon } from './Icon';

// "Get ready for offline": what on this laptop keeps working if the internet drops during the
// exam. Checked live when opened, because it differs from laptop to laptop.

interface LangReport {
  lang: Lang;
  speech: OnDeviceState | 'installing';
  voice: string | null;
}

const SPEECH_TEXT: Record<LangReport['speech'], (name: string) => string> = {
  available: (n) => `${n} speech works on this laptop with no internet.`,
  downloadable: (n) => `${n} speech needs the internet. Download it to this laptop while you are online.`,
  downloading: (n) => `${n} speech is downloading to this laptop. Check again in a minute.`,
  installing: (n) => `Downloading ${n} speech to this laptop…`,
  unavailable: (n) => `This laptop has no offline speech for ${n}. If the internet drops, the student types instead.`,
  unsupported: (n) => `This browser has no offline speech for ${n}. It needs desktop Chrome 139 or newer.`,
};

function Item({ ok, children, testid }: { ok: boolean; children: ComponentChildren; testid?: string }) {
  return (
    <li class={`ready-item ${ok ? 'ok' : 'bad'}`} data-testid={testid} data-ok={ok}>
      <span class="dot" aria-hidden="true">
        {ok ? <Icon name="check" size={14} /> : '!'}
      </span>
      <span class="ready-text">{children}</span>
    </li>
  );
}

/** The languages a paper is answered in, in the order they first appear. */
export const paperLangs = (paper: Paper): Lang[] => [...new Set(paper.questions.map((q) => q.lang))];

/** For the invigilator: the paper's languages, checked on this laptop. */
export function OfflineReady({ langs }: { langs: Lang[] }) {
  const [reports, setReports] = useState<LangReport[] | null>(null);
  const [checking, setChecking] = useState(false);

  async function check() {
    setChecking(true);
    const out: LangReport[] = [];
    for (const lang of langs) {
      const voice = await offlineVoice(lang);
      out.push({ lang, speech: await onDeviceAvailability(LANGS[lang].bcp47), voice: voice ? voice.name : null });
    }
    // The exam's menu offers on-device speech once it is known to be here.
    const setup = loadSetup();
    if (setup && out[0]) saveSetup({ ...setup, onDeviceStatus: out[0].speech });
    setReports(out);
    setChecking(false);
  }

  async function install(lang: Lang) {
    setReports((r) => r && r.map((x) => (x.lang === lang ? { ...x, speech: 'installing' } : x)));
    await installOnDevice(LANGS[lang].bcp47);
    await check();
  }

  const app = isDevBuild()
    ? { ok: false, text: 'Saving the app for offline works in the built app only (npm run build, then npm start).' }
    : !serviceWorkerSupported()
      ? { ok: false, text: 'This browser cannot save Bolpen for offline use.' }
      : appCached.value
        ? { ok: true, text: 'Bolpen is saved on this laptop. It opens with no internet.' }
        : { ok: false, text: 'Bolpen is not saved on this laptop yet. Keep this page open with internet for a minute, then check again.' };

  return (
    <details
      class="offline-ready"
      data-testid="offline-ready"
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open && !reports && !checking) void check();
      }}
    >
      <summary>
        Get ready for offline <span class="small muted">· for the invigilator</span>
      </summary>
      <p class="small muted">If the internet drops, answers are always saved on this laptop. Here is what else keeps working.</p>
      <ul class="ready-list">
        <Item ok={app.ok} testid="ready-app">
          {app.text}
        </Item>
        {checking && !reports && <li class="small muted">Checking this laptop…</li>}
        {reports?.map((r) => {
          const name = LANGS[r.lang].name;
          return (
            <Fragment key={r.lang}>
              <Item ok={r.speech === 'available'} testid={`ready-speech-${r.lang}`}>
                {SPEECH_TEXT[r.speech](name)}
                {r.speech === 'downloadable' && (
                  <button class="btn ready-btn" onClick={() => void install(r.lang)} data-testid={`install-${r.lang}`}>
                    Download {name} speech
                  </button>
                )}
              </Item>
              <Item ok={!!r.voice} testid={`ready-voice-${r.lang}`}>
                {r.voice
                  ? `${name} is read aloud by a voice on this laptop (${r.voice}).`
                  : `No ${name} reading voice on this laptop. With no internet, Bolpen shows its words on screen instead.`}
              </Item>
            </Fragment>
          );
        })}
      </ul>
      {reports && (
        <button class="link-btn" onClick={() => void check()} disabled={checking}>
          Check again
        </button>
      )}
    </details>
  );
}
