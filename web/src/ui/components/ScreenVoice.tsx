import { engine } from '../../state/exam';
import { NavCommand, useVoiceNav } from '../../state/voice-nav';
import { VoiceBar } from './VoiceBar';

/**
 * Voice on a screen that has no voice commands of its own (home, the teacher's screens, the
 * answer sheet). The microphone stays on as the student moves around, so every screen must answer
 * it: here it takes the commands every screen has (go back, home, scrolling, help) plus any given.
 * The bar shows only while listening, so the page looks the same for anyone not using voice.
 */
export function ScreenVoice({ commands = [], path }: { commands?: NavCommand[]; path?: string }) {
  useVoiceNav(commands, [path, commands]);
  if (engine.state.value === 'off') return null;
  return (
    <>
      <div class="voicebar-spacer" aria-hidden="true" />
      <VoiceBar />
    </>
  );
}
