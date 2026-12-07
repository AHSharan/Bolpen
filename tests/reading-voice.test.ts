import { describe, expect, it } from 'vitest';
import { chooseVoice, rankVoices, voiceLabel } from '../web/src/speech/voices';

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
