import { currentQuestion, engine, log, session, startListening } from '../../state/exam';
import { elevenFailed, elevenOffered, FELL_BACK, speechChoice, type SpeechChoice } from '../../state/speech-engine';

/**
 * Settings → Voice → Speech engine: Chrome's own, or ElevenLabs. Shown only when this server can
 * offer ElevenLabs. A change takes effect at once, and during an exam it goes in the record.
 */
export function SpeechEngineChoice({ disabled }: { disabled?: boolean }) {
  if (!elevenOffered()) return null;
  async function choose(next: SpeechChoice) {
    speechChoice.value = next;
    elevenFailed.value = false;
    // Listening already: start again with the other one, with the microphone opened the way it needs.
    if (engine.listening) await startListening();
    const s = session.value;
    if (s && !s.submitted) await log({ type: 'command', questionId: currentQuestion.value?.id ?? null, data: { command: 'engine', engine: next === 'eleven' ? 'elevenlabs' : 'chrome', via: 'settings' } });
  }
  const eleven = speechChoice.value === 'eleven';
  return (
    <>
      <label class="field">
        Speech engine
        <select value={speechChoice.value} disabled={disabled} onChange={(e) => void choose(e.currentTarget.value as SpeechChoice)} data-testid="set-speech-engine">
          <option value="chrome">Chrome</option>
          <option value="eleven">ElevenLabs</option>
        </select>
      </label>
      {eleven && (
        <p class="small muted" style={{ margin: 0 }} role="status" data-testid="set-speech-engine-note">
          {elevenFailed.value ? FELL_BACK : 'Your voice is sent to ElevenLabs to be turned into words. If it stops working, Chrome takes over.'}
        </p>
      )}
    </>
  );
}
