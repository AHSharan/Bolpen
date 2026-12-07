import { describe, expect, it } from 'vitest';
import { chooseVoice } from '../web/src/speech/voices';

// Reading aloud with no internet: only voices on this laptop can speak.

const v = (lang: string, name: string, localService: boolean) => ({ lang, name, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice;

const voices = [
  v('en-IN', 'Google English India', false),
  v('en-IN', 'Microsoft Heera - English (India)', true),
  v('en-US', 'Microsoft Zira', true),
  v('hi-IN', 'Google Hindi', false),
  v('mr-IN', 'Microsoft Marathi Online (Natural)', false),
];

describe('reading voice', () => {
  it('online: the clearest Indian English voice, even one that needs the internet', () => {
    expect(chooseVoice(voices, 'en', false)?.name).toBe('Google English India');
    expect(chooseVoice(voices, 'hi', false)?.name).toBe('Google Hindi');
  });

  it('offline: a voice on this laptop', () => {
    expect(chooseVoice(voices, 'en', true)?.name).toBe('Microsoft Heera - English (India)');
    expect(chooseVoice([voices[0], voices[2]], 'en', true)?.name).toBe('Microsoft Zira');
  });

  it('offline with no voice on this laptop for the language: none, so the words are shown instead', () => {
    expect(chooseVoice(voices, 'hi', true)).toBeNull();
    expect(chooseVoice(voices, 'mr', true)).toBeNull();
  });

  it('a local Hindi voice reads Marathi offline', () => {
    expect(chooseVoice([...voices, v('hi-IN', 'Microsoft Kalpana', true)], 'mr', true)?.name).toBe('Microsoft Kalpana');
  });
});
