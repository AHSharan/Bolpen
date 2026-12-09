import { describe, expect, it } from 'vitest';
import { chooseReader, chooseVoice, nextChoice, rankVoices, readingChoices, voiceLabel, type ReaderInput } from '../web/src/speech/voices';

// The reading voice: the most natural one the browser has, or the one the student chose.

const v = (name: string, lang: string, localService = true) => ({ name, lang, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice;

// What Chrome on Windows offers: the computer's own robotic voices, and Google's online ones.
const CHROME = [
  v('Microsoft Heera - English (India)', 'en-IN'),
  v('Microsoft Ravi - English (India)', 'en-IN'),
  v('Microsoft Kalpana - Hindi (India)', 'hi-IN'),
  v('Google US English', 'en-US', false),
  v('Google UK English Female', 'en-GB', false),
  v('Google हिन्दी', 'hi-IN', false),
];
// What Edge offers on top: neural "Online (Natural)" voices with an Indian accent.
const EDGE = [...CHROME, v('Microsoft Neerja Online (Natural) - English (India)', 'en-IN', false), v('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN', false)];

describe('the reading voice', () => {
  it('prefers natural voices over the computer\'s robotic ones', () => {
    expect(chooseVoice(CHROME, 'en', false)?.name).toBe('Google UK English Female');
    expect(chooseVoice(CHROME, 'hi', false)?.name).toBe('Google हिन्दी');
    expect(chooseVoice(EDGE, 'en', false)?.name).toBe('Microsoft Neerja Online (Natural) - English (India)');
    expect(chooseVoice(EDGE, 'hi', false)?.name).toBe('Microsoft Swara Online (Natural) - Hindi (India)');
  });
  it('with no internet, only voices on this laptop', () => {
    expect(chooseVoice(EDGE, 'en', true)?.name).toBe('Microsoft Heera - English (India)');
    expect(chooseVoice(EDGE, 'hi', true)?.name).toBe('Microsoft Kalpana - Hindi (India)');
  });
  it('the student\'s choice wins when it can read the language here', () => {
    expect(chooseVoice(EDGE, 'en', false, 'Microsoft Ravi - English (India)')?.name).toBe('Microsoft Ravi - English (India)');
    // A Hindi voice chosen for Hindi does not read English.
    expect(chooseVoice(EDGE, 'en', false, 'Google हिन्दी')?.name).toBe('Microsoft Neerja Online (Natural) - English (India)');
  });
  it('Marathi falls back to a Hindi voice; Telugu without a voice has none', () => {
    expect(chooseVoice(CHROME, 'mr', false)?.name).toBe('Google हिन्दी');
    expect(chooseVoice(CHROME, 'te', false)).toBeNull();
    expect(rankVoices(CHROME, 'en', false).map((x) => x.name)).toEqual([
      'Google UK English Female',
      'Google US English',
      'Microsoft Heera - English (India)',
      'Microsoft Ravi - English (India)',
    ]);
  });
  it('short names for the menu', () => {
    expect(voiceLabel(EDGE[6])).toBe('Neerja (natural)');
    expect(voiceLabel(CHROME[4])).toBe('UK English Female');
    expect(voiceLabel(CHROME[0])).toBe('Heera');
    expect(voiceLabel(null)).toBe('None');
  });
});

// With Piper: a voice saved on this laptop reads first; the browser's voice is the fallback.
describe('Piper or the browser', () => {
  const base = (over: Partial<ReaderInput>): ReaderInput => ({
    lang: 'en',
    browser: CHROME,
    offline: false,
    stored: new Set(),
    piper: true,
    autoDownload: true,
    ...over,
  });
  const pick = (over: Partial<ReaderInput>) => {
    const { reader, download } = chooseReader(base(over));
    return {
      reader: reader.kind === 'none' ? 'none' : `${reader.kind}:${reader.kind === 'piper' ? reader.voice.id : reader.voice.name}`,
      download: download?.id ?? null,
    };
  };

  it('a Piper voice saved on this laptop reads before the browser voice', () => {
    expect(pick({ stored: new Set(['en_GB-cori-medium']) }).reader).toBe('piper:en_GB-cori-medium');
    expect(pick({ lang: 'hi', stored: new Set(['hi_IN-rohan-medium']) }).reader).toBe('piper:hi_IN-rohan-medium');
    // Marathi: its own Piper voice, not the Hindi browser voice.
    expect(pick({ lang: 'mr', stored: new Set(['mr_IN-google-medium']) }).reader).toBe('piper:mr_IN-google-medium');
  });

  it('not saved yet: the browser voice as before, and nothing is downloaded', () => {
    expect(pick({})).toEqual({ reader: 'browser:Google UK English Female', download: null });
    expect(pick({ lang: 'hi' })).toEqual({ reader: 'browser:Google हिन्दी', download: null });
  });

  it("the student's choice wins: a browser voice over a saved Piper voice, and the other way round", () => {
    expect(pick({ stored: new Set(['en_GB-cori-medium']), chosen: 'Microsoft Ravi - English (India)' }).reader).toBe(
      'browser:Microsoft Ravi - English (India)',
    );
    expect(pick({ lang: 'te', stored: new Set(['te_IN-padmavathi-medium', 'te_IN-venkatesh-medium']), chosen: 'piper:te_IN-venkatesh-medium' }).reader).toBe(
      'piper:te_IN-venkatesh-medium',
    );
    // A chosen Piper voice that is not saved yet: the browser voice reads meanwhile.
    expect(pick({ chosen: 'piper:en_GB-cori-medium' }).reader).toBe('browser:Google UK English Female');
  });

  it('Telugu and Gujarati: no browser voice, so the words are shown and the Piper voice downloads on first use', () => {
    expect(pick({ lang: 'te' })).toEqual({ reader: 'none', download: 'te_IN-padmavathi-medium' });
    expect(pick({ lang: 'gu' })).toEqual({ reader: 'none', download: 'gu_IN-google-medium' });
    expect(pick({ lang: 'te', chosen: 'piper:te_IN-venkatesh-medium' }).download).toBe('te_IN-venkatesh-medium');
    expect(pick({ lang: 'te', stored: new Set(['te_IN-padmavathi-medium']) })).toEqual({ reader: 'piper:te_IN-padmavathi-medium', download: null });
  });

  it('downloads never start by themselves offline, in an automated browser, or where Piper cannot run', () => {
    expect(pick({ lang: 'te', offline: true }).download).toBeNull();
    expect(pick({ lang: 'te', autoDownload: false }).download).toBeNull();
    expect(pick({ lang: 'te', piper: false })).toEqual({ reader: 'none', download: null });
    // Saved, but this browser cannot run it: the browser voice.
    expect(pick({ piper: false, stored: new Set(['en_GB-cori-medium']) }).reader).toBe('browser:Google UK English Female');
  });

  it('a Piper voice that failed falls back to the browser voice, or to the words on screen, and nothing more is downloaded', () => {
    expect(pick({ stored: new Set(['en_GB-cori-medium']), broken: new Set(['en_GB-cori-medium']) }).reader).toBe('browser:Google UK English Female');
    expect(pick({ lang: 'te', stored: new Set(['te_IN-padmavathi-medium']), broken: new Set(['te_IN-padmavathi-medium']) })).toEqual({
      reader: 'none',
      download: null,
    });
  });

  it('offline, a saved Piper voice still reads, where the browser has only online voices', () => {
    const online = [v('Google हिन्दी', 'hi-IN', false)];
    expect(pick({ lang: 'hi', browser: online, offline: true, stored: new Set(['hi_IN-rohan-medium']) }).reader).toBe('piper:hi_IN-rohan-medium');
    expect(pick({ lang: 'hi', browser: online, offline: true }).reader).toBe('none');
  });

  it('"Reading voice" goes through the Piper voices, then the browser voices, and round again', () => {
    const choices = readingChoices({ lang: 'te', browser: CHROME, offline: false, piper: true });
    expect(choices).toEqual(['piper:te_IN-padmavathi-medium', 'piper:te_IN-venkatesh-medium']);
    const en = readingChoices({ lang: 'en', browser: CHROME, offline: false, piper: true });
    expect(en[0]).toBe('piper:en_GB-cori-medium');
    expect(en.slice(1)).toEqual(rankVoices(CHROME, 'en', false).map((x) => x.name));
    expect(readingChoices({ lang: 'en', browser: CHROME, offline: false, piper: false })[0]).toBe('Google UK English Female');
    expect(nextChoice(choices, undefined)).toBe('piper:te_IN-padmavathi-medium');
    expect(nextChoice(choices, 'piper:te_IN-padmavathi-medium')).toBe('piper:te_IN-venkatesh-medium');
    expect(nextChoice(choices, 'piper:te_IN-venkatesh-medium')).toBe('piper:te_IN-padmavathi-medium');
    expect(nextChoice([], undefined)).toBeNull();
  });
});
