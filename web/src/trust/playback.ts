import type { Bundle } from '@shared/bundle';
import { api } from '../api';
import { getAudio } from './db';

// Plays the student's own recorded voice for a sentence, maths line or diagram step.
let current: HTMLAudioElement | null = null;

export function audioShaFor(bundle: Pick<Bundle, 'events'>, utteranceIds: string[]): string[] {
  const ids = new Set(utteranceIds);
  return bundle.events.filter((e) => e.type === 'utterance' && e.utteranceId && ids.has(e.utteranceId) && e.audioSha256).map((e) => e.audioSha256!);
}

export async function playUtterances(bundle: Pick<Bundle, 'events' | 'submission'>, utteranceIds: string[], source: 'local' | 'server'): Promise<'played' | 'none'> {
  const shas = audioShaFor(bundle, utteranceIds);
  if (!shas.length) return 'none';
  current?.pause();
  for (const sha of shas) {
    let url: string | null = null;
    let revoke = false;
    if (source === 'local') {
      const a = await getAudio(sha);
      if (a) {
        url = URL.createObjectURL(a.wav);
        revoke = true;
      }
    }
    if (!url && bundle.submission) url = api.audioUrl(bundle.submission.id, sha);
    if (!url) continue;
    const el = new Audio(url);
    current = el;
    await new Promise<void>((res) => {
      el.onended = el.onerror = () => res();
      el.play().catch(() => res());
    });
    if (revoke) URL.revokeObjectURL(url);
  }
  return 'played';
}
