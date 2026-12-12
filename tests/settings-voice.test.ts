import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Every setting by voice, and the rule that with Settings or Help open nothing said goes into the
// answer behind it. Through the same steps as speech, with page globals and no IndexedDB.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/exam', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.scrollTo ??= () => {};
  g.cancelAnimationFrame ??= () => {};
  g.document ??= { documentElement: { dataset: {}, style: { setProperty() {} } }, querySelector: () => null, querySelectorAll: () => [] };
  g.innerHeight ??= 768;
  g.window ??= g;
});

vi.mock('../web/src/trust/db', () => ({
  saveSession: async () => {},
  loadSession: async () => null,
  clearSession: async () => {},
  putAudio: async () => {},
  getAudio: async () => undefined,
  allAudio: async () => [],
  outboxStore: { all: async () => [], has: async () => false, put: async () => {}, remove: async () => {} },
}));

import { LANG_CODES } from '../shared/langs';
import { interpret } from '../web/src/interpreter';
import { settingFromSpeech, settingKey, SETTING_PHRASES } from '../web/src/settings/phrases';
import { answerToSpeech } from '../web/src/state/editor';
import { chip, helpOpen, helpTopic, paused, resetExamState, session, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { allowedLangs } from '../web/src/state/languages';
import * as prefs from '../web/src/state/prefs';
import { HELP_HINT, panelSaid, SETTINGS_HINT } from '../web/src/state/settings-voice';
import { defaultSetup } from '../web/src/state/setup';
import { handleNav, navCommands, navHelpOpen, navMessage } from '../web/src/state/voice-nav';
import { parsePaper } from '../web/src/paper/parse';
import { SAMPLE_PAPERS } from '../web/src/paper/sample';
import { route } from '../web/src/router';

const say = async (...lines: string[]) => {
  for (const l of lines) {
    submitTyped(l);
    await whenIdle();
  }
};
const answer = () => answerToSpeech(session.value!.answers.Q1);
const last = () => session.value!.events[session.value!.events.length - 1];

beforeEach(() => {
  prefs.applyAccess(undefined);
  prefs.setTextSize('standard');
  prefs.speechRate.value = 1;
  prefs.focusMode.value = false;
  prefs.settingsOpen.value = false;
  helpOpen.value = false;
  navHelpOpen.value = false;
  paused.value = false;
  panelSaid.value = null;
});

describe('the phrases', () => {
  it('each phrase names one setting only', () => {
    const seen = new Map<string, number>();
    SETTING_PHRASES.forEach(([, phrases], i) =>
      phrases.forEach((p) => {
        const k = settingKey(p);
        expect(seen.get(k) ?? i, p).toBe(i);
        seen.set(k, i);
      }),
    );
    expect(seen.size).toBeGreaterThan(120);
  });

  it('only whole phrases count: a sentence of an answer never changes the screen', () => {
    for (const s of ['the light theme of the poem', 'bigger text books are heavy', 'a faster car', 'increase the font of knowledge', 'dark', 'cream', 'light', 'yellow', 'make it bigger', '24 point']) expect(settingFromSpeech(s), s).toBeNull();
    expect(settingFromSpeech('Increase the font, please.')).toEqual({ do: 'text', by: 1 });
  });

  it('no window of two to four words in any sample paper is one', () => {
    for (const { id, text } of SAMPLE_PAPERS)
      for (const q of parsePaper(text).paper.questions) {
        const w = q.text.split(/\s+/);
        for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= w.length; i++) expect(settingFromSpeech(w.slice(i, i + n).join(' ')), `${id}: ${w.slice(i, i + n).join(' ')}`).toBeNull();
      }
  });

  it('none of them is a drawing command or a line of maths a student would say', () => {
    for (const mode of ['maths', 'diagram'] as const)
      for (const [, phrases] of SETTING_PHRASES)
        for (const p of phrases) {
          const a = interpret(p, { mode, lang: 'en', paused: false, awaiting: null, spelling: false });
          expect(a.type, `${mode}: ${p}`).not.toBe('diagram');
        }
  });
});

describe('in the exam', () => {
  beforeEach(async () => {
    resetExamState({ keepListening: true });
    route.value = '/exam';
    await startSession(defaultSetup(), null);
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it.each([
    ['increase the font', () => prefs.answerSize.value, 28, 'Answer text 28 px'],
    ['bigger text', () => prefs.answerSize.value, 28, 'Answer text 28 px'],
    ['फॉन्ट बढ़ाओ', () => prefs.answerSize.value, 28, 'Answer text 28 px'],
    ['large print', () => prefs.textSize.value, 'large', 'Large print 18 pt'],
    ['बड़े अक्षर', () => prefs.textSize.value, 'large', 'Large print 18 pt'],
    ['dark mode', () => prefs.theme.value, 'dark', 'Theme: Dark'],
    ['डार्क मोड', () => prefs.theme.value, 'dark', 'Theme: Dark'],
    ['high contrast', () => prefs.theme.value, 'contrast', 'High contrast'],
    ['yellow paper', () => prefs.paper.value, 'yellow', 'Paper: Yellow'],
    ['पीला कागज़', () => prefs.paper.value, 'yellow', 'Paper: Yellow'],
    ['more line spacing', () => prefs.lineSpacing.value, 1.5, 'Line spacing: 1.5'],
    ['double line spacing', () => prefs.lineSpacing.value, 2, 'Line spacing: 2'],
    ['easier to read font', () => prefs.font.value, 'legible', 'Easier-to-read font'],
    ['colour blind mode', () => prefs.colourSafe.value, true, 'Colour-blind-safe colours on'],
    ['reduce motion', () => prefs.reduceMotion.value, true, 'Reduce motion on'],
    ['focus mode on', () => prefs.focusMode.value, true, 'Focus mode on'],
    ['read aloud on', () => prefs.readAloud.value, true, 'read aloud'],
    ['slower', () => prefs.speechRate.value, 0.85, 'Reading speed 0.85×'],
    ['जल्दी बोलो', () => prefs.speechRate.value, 1.15, 'Reading speed 1.15×'],
  ] as const)('"%s" changes it, says so, and is in the record', async (phrase, read, value, text) => {
    await say(phrase);
    expect(read()).toBe(value);
    expect(chip.value?.text).toContain(`Heard "${phrase}"`);
    expect(chip.value?.text).toContain(text);
    expect(['settings_applied', 'command']).toContain(last().type);
    expect(answer()).toBe('');
  });

  it('with Settings open everything goes to Settings, and nothing into the answer', async () => {
    await say('the sky is blue full stop', 'settings');
    expect(prefs.settingsOpen.value).toBe(true);
    await say('light bends in water full stop', 'delete last sentence', 'next question', 'submit exam');
    expect(answer()).toBe('The sky is blue.');
    expect(session.value!.ui.current).toBe(0);
    expect(route.value).toBe('/exam');
    expect(panelSaid.value).toMatchObject({ ok: false, text: SETTINGS_HINT });
    // The words on its own buttons are enough here.
    await say('cream', 'dark');
    expect([prefs.paper.value, prefs.theme.value]).toEqual(['cream', 'dark']);
    await say('Hindi');
    expect(session.value!.ui.lang).toBe('hi');
    await say('close settings');
    expect(prefs.settingsOpen.value).toBe(false);
    await say('light bends full stop');
    expect(answer()).toContain('bends');
  });

  it('with Help open too; "help maths" moves it to that topic', async () => {
    await say('help');
    expect(helpOpen.value).toBe(true);
    await say('light bends full stop');
    expect(answer()).toBe('');
    expect(panelSaid.value).toMatchObject({ ok: false, text: HELP_HINT });
    await say('help maths');
    expect(helpTopic.value).toBe('Maths');
    await say('settings');
    expect([helpOpen.value, prefs.settingsOpen.value]).toEqual([false, true]);
    await say('close', 'light bends full stop');
    expect(answer()).toBe('Light bends.');
  });

  it('while listening is paused nothing changes but "start listening"', async () => {
    await say('stop listening', 'dark mode');
    expect(prefs.theme.value).toBe('light');
    prefs.settingsOpen.value = true;
    await say('dark');
    expect(prefs.theme.value).toBe('light');
    await say('start listening', 'dark');
    expect(prefs.theme.value).toBe('dark');
  });

  it('a centre exam keeps its settings, but text size and reading speed can change', async () => {
    session.value = { ...session.value!, centre: { examId: 'e1', studentId: 's1' } };
    await say('dark mode');
    expect(prefs.theme.value).toBe('light');
    expect(chip.value?.text).toContain('set for this exam');
    await say('large print', 'faster');
    expect([prefs.textSize.value, prefs.speechRate.value]).toEqual(['large', 1.15]);
  });

  it('only the languages the exam allows', async () => {
    expect(allowedLangs(session.value)).toEqual(LANG_CODES);
    session.value = { ...session.value!, centre: { examId: 'e1', studentId: 's1', allowedLangs: ['en', 'hi'] } as never };
    expect(allowedLangs(session.value)).toEqual(['en', 'hi']);
    await say('switch to Telugu');
    expect(session.value!.ui.lang).toBe('en');
    prefs.settingsOpen.value = true;
    await say('Telugu');
    expect(session.value!.ui.lang).toBe('en');
    expect(panelSaid.value?.text).toContain('not allowed');
    await say('Hindi');
    expect(session.value!.ui.lang).toBe('hi');
  });

  it('in the waiting room the screen can be set up, and nothing else happens', async () => {
    session.value = { ...session.value!, waiting: true };
    await say('high contrast', 'the sky is blue full stop', 'submit exam');
    expect(prefs.theme.value).toBe('contrast');
    expect(answer()).toBe('');
    expect(session.value!.submitted).toBe(false);
  });
});

describe('on the other screens', () => {
  it('the same phrases work, and an open panel takes everything', async () => {
    resetExamState({ keepListening: true });
    const ran: string[] = [];
    navCommands.value = [{ say: ['student', 'dark mode room'], run: () => void ran.push('student') }];
    await handleNav('dark mode');
    expect(prefs.theme.value).toBe('dark');
    expect(navMessage.value?.text).toContain('Theme: Dark');
    await handleNav('bigger text');
    expect(prefs.textSize.value).toBe('large');
    navHelpOpen.value = true;
    await handleNav('student');
    expect(ran).toEqual([]);
    await handleNav('close help');
    expect(navHelpOpen.value).toBe(false);
    await handleNav('student');
    expect(ran).toEqual(['student']);
    prefs.settingsOpen.value = true;
    await handleNav('student');
    expect(ran).toEqual(['student']);
    await handleNav('close settings');
    expect(prefs.settingsOpen.value).toBe(false);
    navCommands.value = null;
  });
});
