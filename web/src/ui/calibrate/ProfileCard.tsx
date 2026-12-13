import type { ComponentChildren } from 'preact';
import { PITCH_MAX, PITCH_MIN, toDb, type VoiceSummary } from '../../speech/voice-measure';
import type { Misheard } from '../../state/calibration';
import { Icon } from '../components/Icon';

/** Everything measured so far; null is "not measured yet" and is shown as that. */
export interface Measured extends VoiceSummary {
  wordsPerMinute: number | null;
  /** 0 to 1. */
  accuracy: number | null;
  learned: Misheard[] | null;
  engine: string | null;
}

export const NOTHING: Measured = { room: null, voice: null, pitch: null, pitchLow: null, pitchHigh: null, speechMs: 0, wordsPerMinute: null, accuracy: null, learned: null, engine: null };

const db = (level: number) => `${Math.round(toDb(level)).toString().replace('-', '−')} dB`;
const along = (hz: number) => `${((hz - PITCH_MIN) / (PITCH_MAX - PITCH_MIN)) * 100}%`;

/** "Your voice profile": a row for each thing measured, ticked as soon as it is known. */
export function ProfileCard({ m, finished, shared }: { m: Measured; finished: boolean; shared: boolean }) {
  const rows: { id: string; name: string; value: ComponentChildren | null; more?: ComponentChildren; mic?: boolean }[] = [
    { id: 'noise', name: 'Noise floor', value: m.room === null ? null : db(m.room), mic: true },
    { id: 'loudness', name: 'Loudness', value: m.voice === null ? null : db(m.voice), mic: true },
    {
      id: 'pitch',
      name: 'Pitch',
      value: m.pitch === null ? null : `${m.pitch} Hz`,
      mic: true,
      more: m.pitch !== null && m.pitchLow !== null && m.pitchHigh !== null && (
        <span class="tune-range" role="img" aria-label={`From ${m.pitchLow} to ${m.pitchHigh} hertz`}>
          <span style={{ left: along(m.pitchLow), right: `calc(100% - ${along(m.pitchHigh)})` }} />
          <i style={{ left: along(m.pitch) }} />
        </span>
      ),
    },
    { id: 'rate', name: 'Speaking rate', value: m.wordsPerMinute === null ? null : `${m.wordsPerMinute} words/min`, mic: true },
    { id: 'accuracy', name: 'Accuracy', value: m.accuracy === null ? null : `${Math.round(m.accuracy * 100)}%` },
    {
      id: 'learned',
      name: 'Words learned',
      value: m.learned === null ? null : m.learned.length ? m.learned.length : 'None needed',
      more: !!m.learned?.length && (
        <span class="tune-words">
          {m.learned.map((w) => (
            <span key={w.word}>
              <b>{w.word}</b> <span aria-hidden="true">←</span>
              <span class="sr-only">was heard as</span> {w.heard}
            </span>
          ))}
        </span>
      ),
    },
    { id: 'engine', name: 'Speech engine', value: m.engine },
  ];
  return (
    <section class={`tune-card${finished ? ' finished' : ''}`} aria-labelledby="tune-card-h" data-testid="voice-profile">
      <h2 id="tune-card-h">Your voice profile</h2>
      <ul>
        {rows.map((r, i) => {
          const known = r.value !== null;
          return (
            <li key={r.id} class={known ? 'known' : ''} style={{ '--i': i }} data-testid={`profile-${r.id}`} data-known={known}>
              <span class="tune-tick" aria-hidden="true">
                {known && <Icon name="check" size={14} />}
              </span>
              <span class="tune-name">{r.name}</span>
              <span class="tune-value">{known ? r.value : finished || (shared && r.mic) ? 'Not measured' : <span class="tune-wait">…</span>}</span>
              {r.more && <span class="tune-more">{r.more}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
