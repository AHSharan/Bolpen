import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Settings and accessibility profiles, and picture descriptions: the profile itself, applying it,
// the invigilator's settings control, the paper format, what is read aloud and the commands. The
// exam state runs without a browser, the same way the lock and live tests run it.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/exam', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.scrollTo ??= () => {};
  g.cancelAnimationFrame ??= () => {};
  g.document ??= { documentElement: { dataset: {}, style: { setProperty() {} } } };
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

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ACCESS_DEFAULTS, accessSummary, cleanAccess, DISPLAY_KEYS, mergeAccess } from '../shared/access';
import type { CentreExam, CentrePaper, Control, Student } from '../shared/centre';
import { CentreStore, sampleCentre } from '../server/centre';
import { interpret } from '../web/src/interpreter';
import type { Ctx } from '../web/src/interpreter/types';
import { hasPicture, paperToText, parsePaper, setDescriptions } from '../web/src/paper/parse';
import { spokenPaper } from '../web/src/paper/spoken';
import { NO_DESCRIPTION, pictureToSpeech, questionToSpeech } from '../web/src/paper/speech';
import { lastSpoken } from '../web/src/speech/speaker';
import { goToQuestion, resetExamState, session, settingsFixed, startSession, submitTyped, whenIdle } from '../web/src/state/exam';
import { applyControls, buildStatus, pushLive } from '../web/src/state/live';
import {
  answerSize,
  applyAccess,
  changeAccess,
  currentAccess,
  font,
  nudgeAnswerSize,
  paper,
  pictureDescriptions,
  readAloud,
  setTextSize,
  settingsOpen,
  textSize,
  theme,
} from '../web/src/state/prefs';
import { defaultSetup, setupFromCentre, type SetupConfig } from '../web/src/state/setup';

const dataset = () => (globalThis as any).document.documentElement.dataset as Record<string, string>;

describe('an accessibility profile', () => {
  it('keeps only known settings with known values, and nothing when nothing is left', () => {
    expect(cleanAccess({ theme: 'contrast', textSize: 'huge', lineSpacing: '1.5', colourSafe: 'yes', readAloud: true, extra: 1 })).toEqual({
      theme: 'contrast',
      lineSpacing: 1.5,
      readAloud: true,
    });
    expect(cleanAccess({ textSize: 'giant' })).toBeUndefined();
    expect(cleanAccess(null)).toBeUndefined();
    expect(cleanAccess(['contrast'])).toBeUndefined();
    // A paper sets display only.
    expect(cleanAccess({ textSize: 'large', theme: 'dark', pictureDescriptions: 'short' }, DISPLAY_KEYS)).toEqual({ textSize: 'large' });
  });

  it('the student’s own profile wins over the paper’s defaults, which win over the everyday settings', () => {
    const paperDefaults = { textSize: 'large' as const, lineSpacing: 1.5 as const };
    expect(mergeAccess(paperDefaults, { textSize: 'standard', theme: 'contrast' })).toEqual({
      ...ACCESS_DEFAULTS,
      textSize: 'standard',
      lineSpacing: 1.5,
      theme: 'contrast',
    });
    expect(mergeAccess(paperDefaults, undefined)).toMatchObject({ textSize: 'large', lineSpacing: 1.5, theme: 'light' });
    expect(mergeAccess()).toEqual(ACCESS_DEFAULTS);
  });

  it('is summed up in a few words, leaving out what is everyday', () => {
    expect(accessSummary({ theme: 'contrast', textSize: 'larger', paper: 'cream', font: 'legible', pictureDescriptions: 'detailed', readAloud: true })).toEqual(
      ['High contrast', 'Large print 24 pt bold', 'Atkinson Hyperlegible', 'Questions read aloud', 'Picture descriptions: detailed'],
    );
    expect(accessSummary(ACCESS_DEFAULTS)).toEqual([]);
    expect(accessSummary(undefined)).toEqual([]);
  });
});

describe('applying a profile on this computer', () => {
  beforeEach(() => applyAccess(undefined));

  it('sets every setting at once; what the profile leaves out goes back to everyday', () => {
    theme.value = 'dark';
    font.value = 'legible';
    const now = applyAccess({ theme: 'contrast', textSize: 'large', pictureDescriptions: 'short', paper: 'yellow' });
    expect(now).toEqual({ ...ACCESS_DEFAULTS, theme: 'contrast', textSize: 'large', pictureDescriptions: 'short', paper: 'yellow' });
    expect(font.value).toBe('standard');
    expect(dataset()).toMatchObject({ theme: 'contrast', text: 'large', paper: 'yellow' });
    expect(dataset().font).toBeUndefined();
    // Large print starts the answer at 28 px.
    expect(answerSize.value).toBe(28);
  });

  it('a change keeps the rest', () => {
    applyAccess({ theme: 'contrast', readAloud: true });
    changeAccess({ textSize: 'larger', lineSpacing: 2 });
    expect(currentAccess()).toMatchObject({ theme: 'contrast', readAloud: true, textSize: 'larger', lineSpacing: 2 });
    expect(dataset()).toMatchObject({ text: 'larger', spacing: '2' });
  });

  it('text size sets the answer’s starting size; bigger and smaller stay within limits', () => {
    setTextSize('larger');
    expect(answerSize.value).toBe(32);
    for (let i = 0; i < 10; i++) nudgeAnswerSize(4);
    expect(answerSize.value).toBe(48);
    setTextSize('standard');
    for (let i = 0; i < 10; i++) nudgeAnswerSize(-4);
    expect(answerSize.value).toBe(18);
  });

  it('a centre login uses the paper’s display defaults and then the student’s profile', () => {
    const c = sampleCentre(new Date(2026, 11, 13, 9));
    const exam = c.exams[0] as CentreExam;
    const p: CentrePaper = { ...c.papers.find((x) => x.id === exam.paperId)!, display: { textSize: 'large', lineSpacing: 1.5 } };
    const priya = c.students.find((s) => s.name === 'Priya Nair') as Student;
    expect(priya.access).toMatchObject({ theme: 'contrast', pictureDescriptions: 'detailed' });
    expect(setupFromCentre(exam, p, priya).access).toEqual({
      ...ACCESS_DEFAULTS,
      theme: 'contrast',
      textSize: 'large',
      lineSpacing: 1.5,
      readAloud: true,
      pictureDescriptions: 'detailed',
    });
    const aarav = c.students.find((s) => s.name === 'Aarav Sharma') as Student;
    expect(setupFromCentre(exam, p, { ...aarav, access: { textSize: 'standard' } }).access).toMatchObject({
      textSize: 'standard',
      lineSpacing: 1.5,
      theme: 'light',
    });
  });
});

describe('picture descriptions in the paper', () => {
  const SOURCE = [
    'title: Motion',
    'Q1 [2 marks]: Find the speed from the graph.',
    'describe: A straight-line graph of distance against time.',
    'describe-more: Title: Distance and time. The x-axis shows time from 0 to 10 s.',
    'describe-more: Key points: it reaches 50 m at 10 s.',
    'Q2 [1 marks] [mode: mcq]: Which is a vector?',
    'options: A) speed | B) velocity',
    'Q3 [1 marks]: Define speed.',
  ].join('\n');

  it('reads describe and describe-more lines after a question, and writes them back', () => {
    const { paper: p, errors } = parsePaper(SOURCE);
    expect(errors).toEqual([]);
    expect(p.questions[0].describe).toBe('A straight-line graph of distance against time.');
    expect(p.questions[0].describeMore).toBe('Title: Distance and time. The x-axis shows time from 0 to 10 s. Key points: it reaches 50 m at 10 s.');
    expect(p.questions[1].describe).toBeUndefined();
    expect(hasPicture(p.questions[0])).toBe(true);
    expect(hasPicture(p.questions[2])).toBe(false);
    expect(hasPicture({ ...p.questions[2], image: 'data:image/jpeg;base64,AA' })).toBe(true);
    expect(parsePaper(paperToText(p)).paper).toEqual(p);
    expect(parsePaper('describe: a graph\nQ1 [1 marks]: x').errors[0]).toBe('Line 1: "describe" must come after a question.');
  });

  it('a description is set, replaced or removed in the text, which is otherwise kept as written', () => {
    let t = setDescriptions(SOURCE, 3, { describe: 'A trolley  on a ramp.\n', describeMore: '' });
    expect(t.split('\n').slice(-2)).toEqual(['Q3 [1 marks]: Define speed.', 'describe: A trolley on a ramp.']);
    t = setDescriptions(t, 1, { describe: 'A graph.', describeMore: '' });
    const lines = t.split('\n');
    expect(lines.slice(1, 3)).toEqual(['Q1 [2 marks]: Find the speed from the graph.', 'describe: A graph.']);
    expect(lines).not.toContain('describe-more: Key points: it reaches 50 m at 10 s.');
    expect(lines[3]).toBe('Q2 [1 marks] [mode: mcq]: Which is a vector?');
    // After the options of a multiple-choice question, before a blank line.
    t = setDescriptions('Q1 [1 marks] [mode: mcq]: Pick one.\noptions: A) a | B) b\n\nQ2 [1 marks]: x', 1, { describe: 'Two arrows.' });
    expect(t).toBe('Q1 [1 marks] [mode: mcq]: Pick one.\noptions: A) a | B) b\ndescribe: Two arrows.\n\nQ2 [1 marks]: x');
    expect(setDescriptions(SOURCE, 9, { describe: 'x' })).toBe(SOURCE);
  });

  it('a spoken paper can carry them too', () => {
    const s = spokenPaper(
      'Question 1, 2 marks. Find the speed from the graph. Picture description, a straight-line graph. Detailed description, time from 0 to 10 seconds.',
    );
    expect(s.source).toContain('describe: A straight-line graph');
    expect(s.source).toContain('describe-more: Time from 0 to 10 seconds');
    expect(parsePaper(s.source).paper.questions[0].text).toBe('Find the speed from the graph.');
  });

  it('reading a question aloud adds its picture for a student who has descriptions on', () => {
    const [q1, q2, q3] = parsePaper(SOURCE).paper.questions;
    expect(questionToSpeech(q1)).toBe('Question 1, 2 marks. Find the speed from the graph.');
    expect(questionToSpeech(q1, 'short')).toBe('Question 1, 2 marks. Find the speed from the graph. Picture: A straight-line graph of distance against time.');
    expect(questionToSpeech(q1, 'detailed')).toContain('Picture: Title: Distance and time.');
    expect(questionToSpeech(q2, 'short')).toBe('Question 2, 1 mark. Which is a vector? Option A: speed. Option B: velocity.');
    // A picture with no description says so plainly; no picture says nothing.
    const pictured = { ...q3, image: 'data:image/jpeg;base64,AA' };
    expect(questionToSpeech(pictured, 'detailed')).toBe(`Question 3, 1 mark. Define speed. ${NO_DESCRIPTION}`);
    expect(pictureToSpeech(q3, 'short')).toBeNull();
    // The detailed one falls back to the short one.
    expect(pictureToSpeech({ ...q1, describeMore: undefined }, 'detailed')).toBe('Picture: A straight-line graph of distance against time.');
  });
});

describe('the picture and settings commands', () => {
  const ctx: Ctx = { mode: 'text', lang: 'en', paused: false, awaiting: null, spelling: false };
  const id = (t: string, c: Partial<Ctx> = {}) => {
    const a = interpret(t, { ...ctx, ...c });
    return a.type === 'command' ? a.id : a.type;
  };

  it('are heard in English and Hindi, and never mixed up with the student’s own drawing', () => {
    for (const t of [
      'describe the picture',
      'Describe the picture.',
      'what is in the picture',
      'चित्र का वर्णन करो',
      'chitra ka varnan karo',
      'tasveer ka varnan karo',
    ])
      expect(id(t), t).toBe('describe_picture');
    for (const t of ['more detail', 'in more detail', 'describe the picture in more detail', 'और विस्तार से', 'aur vistar se', 'vistar se batao'])
      expect(id(t), t).toBe('more_detail');
    expect(id('describe the picture', { mode: 'diagram' })).toBe('describe_picture');
    expect(id('describe the diagram', { mode: 'diagram' })).toBe('describe_diagram');
    for (const t of ['settings', 'open settings', 'सेटिंग्स खोलो']) expect(id(t), t).toBe('settings');
    expect(id('close settings')).toBe('close_settings');
    // Inside a longer answer they are just words.
    expect(id('the picture shows more detail than the text')).toBe('content_text');
  });
});

describe('in the exam', () => {
  const events = (type: string) => session.value!.events.filter((e) => e.type === type);
  const said = async (t: string) => {
    submitTyped(t);
    await whenIdle();
    return lastSpoken.value?.text;
  };
  const PAPER =
    'title: Motion\nQ1 [2 marks]: Find the speed.\ndescribe: A straight-line graph.\ndescribe-more: Time from 0 to 10 s; distance from 0 to 50 m.\nQ2 [1 marks]: Mark where it stops.\nQ3 [1 marks]: Define speed.';
  const setup = (extra: Partial<SetupConfig> = {}): SetupConfig => {
    const p = parsePaper(PAPER).paper;
    p.questions[0].image = 'data:image/jpeg;base64,AA';
    p.questions[1].image = 'data:image/jpeg;base64,AA';
    return { ...defaultSetup(), paperText: PAPER, paper: p, ...extra };
  };

  beforeEach(() => {
    applyAccess(undefined);
    resetExamState({ keepListening: true });
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it('the setup’s profile is in use from the start, and in the record', async () => {
    await startSession(setup({ access: { pictureDescriptions: 'short', textSize: 'large' } }), null);
    expect(pictureDescriptions.value).toBe('short');
    expect(textSize.value).toBe('large');
    expect(events('settings_applied')[0].data).toEqual({ via: 'setup', profile: { ...ACCESS_DEFAULTS, pictureDescriptions: 'short', textSize: 'large' } });
    expect(session.value!.access).toMatchObject({ textSize: 'large' });
    // No profile: nothing applied, nothing logged.
    resetExamState({ keepListening: true });
    await startSession(setup(), null);
    expect(events('settings_applied')).toHaveLength(0);
  });

  it('reads the picture with the question, repeats it, gives the detail, and says plainly when there is none', async () => {
    await startSession(setup({ access: { pictureDescriptions: 'short' } }), null);
    expect(await said('read the question')).toBe('Question 1, 2 marks. Find the speed. Picture: A straight-line graph.');
    expect(await said('describe the picture')).toBe('Picture: A straight-line graph.');
    expect(await said('more detail')).toBe('Picture: Time from 0 to 10 s; distance from 0 to 50 m.');
    expect(await said('चित्र का वर्णन करो')).toBe('Picture: A straight-line graph.');
    await goToQuestion(1);
    expect(await said('describe the picture')).toBe(NO_DESCRIPTION);
    expect(await said('read the question')).toBe(`Question 2, 1 mark. Mark where it stops. ${NO_DESCRIPTION}`);
    await goToQuestion(2);
    expect(await said('describe the picture')).toBe('This question has no picture.');
    expect(await said('read the question')).toBe('Question 3, 1 mark. Define speed.');
    expect(events('command').filter((e) => e.data.command === 'describe_picture')).toHaveLength(4);
  });

  it('with picture descriptions off, the question is read without its picture; asking still works', async () => {
    await startSession(setup(), null);
    expect(await said('read the question')).toBe('Question 1, 2 marks. Find the speed.');
    expect(await said('describe the picture')).toBe('Picture: A straight-line graph.');
  });

  it('reads each question as it appears when reading aloud is on', async () => {
    await startSession(setup({ access: { readAloud: true, pictureDescriptions: 'detailed' } }), null);
    expect(readAloud.value).toBe(true);
    await goToQuestion(0 + 1);
    expect(lastSpoken.value?.text).toBe(`Question 2, 1 mark. Mark where it stops. ${NO_DESCRIPTION}`);
  });

  it('"settings" opens the panel and "close" closes it', async () => {
    await startSession(setup(), null);
    await said('settings');
    expect(settingsOpen.value).toBe(true);
    await said('close');
    expect(settingsOpen.value).toBe(false);
  });

  it('a started centre exam keeps its settings; text size can still change', async () => {
    await startSession(setup({ centre: { examId: 'E1', studentId: 'S1' }, access: { theme: 'contrast' } }), null);
    expect(settingsFixed()).toBe(true);
    await said('dark mode');
    expect(theme.value).toBe('contrast');
    await said('yellow paper');
    expect(paper.value).toBe('cream');
    const before = answerSize.value;
    await said('bigger text');
    expect(answerSize.value).toBe(before + 4);
    // A single-laptop exam is the student's own: the voice changes the theme, and the record says so.
    resetExamState({ keepListening: true });
    await startSession(setup(), null);
    expect(settingsFixed()).toBe(false);
    await said('yellow paper');
    expect(paper.value).toBe('yellow');
    expect(events('settings_applied').at(-1)!.data).toMatchObject({ via: 'student', change: { paper: 'yellow' } });
  });
});

describe('the invigilator’s settings control', () => {
  const me = { examId: 'E1', studentId: 'S7' };
  const control = (id: string, access: unknown, at = 1000): Control => ({
    id,
    examId: 'E1',
    at: new Date(at).toISOString(),
    by: 'invigilator',
    do: { action: 'settings', access } as never,
  });
  let reply: unknown = {};
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(reply), { status: 200 }));
  const send = () => pushLive(fetchMock as unknown as typeof fetch);
  const events = (type: string) => session.value!.events.filter((e) => e.type === type);

  beforeEach(() => {
    applyAccess(undefined);
    resetExamState({ keepListening: true });
  });
  afterEach(() => resetExamState({ keepListening: true }));

  it('passes on only a profile it can read', async () => {
    const got: string[] = [];
    const h = {
      lock() {},
      unlock() {},
      pause() {},
      resume() {},
      addTime() {},
      end() {},
      settings: (c: Control, a: unknown) => void got.push(`${c.id} ${JSON.stringify(a)}`),
    };
    await applyControls([control('c1', { textSize: 'larger', junk: 1 }), control('c2', { textSize: 'enormous' }, 2000)], me, [], h);
    expect(got).toEqual(['c1 {"textSize":"larger"}']);
  });

  it('applies at once in the waiting room, is in the record, and the board sees it', async () => {
    await startSession({ ...defaultSetup(), code: '', centre: { ...me }, access: mergeAccess({ theme: 'contrast' }) }, null, { waiting: true });
    reply = { controls: [control('c1', { textSize: 'larger' })], exam: { status: 'scheduled' }, serverNow: Date.now() };
    await send();
    expect(textSize.value).toBe('larger');
    expect(theme.value).toBe('contrast');
    expect(events('settings_applied').map((e) => e.data.via)).toEqual(['login', 'invigilator']);
    expect(events('settings_applied')[1].data).toMatchObject({
      controlId: 'c1',
      change: { textSize: 'larger' },
      profile: { theme: 'contrast', textSize: 'larger' },
    });
    expect(buildStatus(session.value!, Date.now())!.access).toMatchObject({ theme: 'contrast', textSize: 'larger' });
    expect(dataset()).toMatchObject({ text: 'larger' });
  });

  it('once the exam has started, a late one changes nothing', async () => {
    await startSession({ ...defaultSetup(), code: '', centre: { ...me } }, null, { startedAtMs: Date.now(), startedAt: new Date().toISOString() });
    reply = {
      controls: [control('c9', { theme: 'dark', textSize: 'larger' })],
      exam: { status: 'live', startedAt: new Date().toISOString() },
      serverNow: Date.now(),
    };
    await send();
    expect(theme.value).toBe('light');
    expect(textSize.value).toBe('standard');
    expect(events('settings_applied')).toHaveLength(0);
  });
});

describe('the centre stores profiles and display defaults', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-access-'));
  afterEach(() => {});
  const store = new CentreStore(dir);

  it('a student’s profile is checked, kept on other edits and cleared with an empty one', () => {
    const s = store.addStudent({
      name: 'Asha Rao',
      roll: 'A-1',
      group: '10 B',
      access: { theme: 'contrast', textSize: 'massive', pictureDescriptions: 'short' },
    });
    expect(s.access).toEqual({ theme: 'contrast', pictureDescriptions: 'short' });
    expect(store.updateStudent(s.id, { compensatory: true }).access).toEqual({ theme: 'contrast', pictureDescriptions: 'short' });
    expect(store.updateStudent(s.id, { access: {} }).access).toBeUndefined();
    expect(store.updateStudent(s.id, { access: { lineSpacing: 2 } }).access).toEqual({ lineSpacing: 2 });
    expect(store.updateStudent(s.id, { access: null }).access).toBeUndefined();
  });

  it('a paper keeps display defaults only', () => {
    const p = store.addPaper({ title: 'T', source: 'Q1 [1 marks]: x\ndescribe: a graph', display: { textSize: 'large', theme: 'dark', readAloud: true } });
    expect(p.display).toEqual({ textSize: 'large' });
    expect(parsePaper(p.source).paper.questions[0].describe).toBe('a graph');
    expect(store.addPaper({ title: 'U', source: 'Q1 [1 marks]: x', display: { textSize: 'tiny' } }).display).toBeUndefined();
  });
});
