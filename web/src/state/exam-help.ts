import { computed, signal } from '@preact/signals';
import { earcon } from '../speech/earcons';
import { speak } from '../speech/speaker';
import type { Utterance } from '../speech/types';
import { normalise } from '../interpreter/normalise';
import { currentQuestion, log, session, showChip } from './exam';

// Asking for the invigilator by voice, in a centre exam: "call the invigilator". The request is
// in the record, goes to the live board with the next status (the card moves to the top with a
// red border), and stays until the invigilator presses Done there.

export const HELP_PHRASES = [
  'call the invigilator',
  'call invigilator',
  'i need the invigilator',
  'i need an invigilator',
  'i need help from the invigilator',
  'invigilator please',
  'raise my hand',
  'raise hand',
  'sir please come',
  "ma'am please come",
  'madam please come',
];

const asked = signal<{ sessionId: string; at: string } | null>(null);

/** When this exam's student asked for the invigilator (ISO time), until it is answered. */
export const helpAskedAt = computed(() => {
  const a = asked.value;
  return a && a.sessionId === session.value?.id ? a.at : null;
});

export function isHelpRequest(said: string): boolean {
  const t = normalise(said)
    .replace(/[.?!,]/g, '')
    .trim();
  return HELP_PHRASES.includes(t);
}

/** Asks for the invigilator; true when the exam is a centre exam with someone to ask. */
export async function askForHelp(via: 'voice' | 'key' = 'voice'): Promise<boolean> {
  const s = session.value;
  if (!s || s.submitted) return false;
  if (!s.centre) {
    showChip('There is no invigilator in practice.', 'info');
    void speak('There is no invigilator in practice.', 'en');
    return true;
  }
  if (helpAskedAt.value) {
    showChip('The invigilator already knows. They are coming.', 'info');
    void speak('The invigilator already knows. They are coming.', 'en');
    return true;
  }
  const at = new Date().toISOString();
  asked.value = { sessionId: s.id, at };
  await log({ type: 'help_request', questionId: currentQuestion.value?.id ?? null, data: { asked: true, via } });
  // Sent now rather than with the next status (live.ts is loaded here only when used: it reads the exam as it loads).
  void import('./live').then((m) => m.kickLive());
  earcon('recognised');
  showChip('The invigilator has been called. Keep writing if you can.', 'ok');
  void speak('The invigilator has been called. Keep writing if you can.', 'en');
  return true;
}

/** The invigilator pressed Done on the board. */
export async function helpAnswered(controlId: string): Promise<void> {
  if (!helpAskedAt.value) return;
  asked.value = null;
  await log({ type: 'help_request', questionId: currentQuestion.value?.id ?? null, data: { answered: true, control: controlId } });
}

/** Heard first in the exam (after Settings and the calculator): a request for the invigilator. */
export async function helpHears(u: Utterance): Promise<boolean> {
  if (!isHelpRequest(u.transcript)) return false;
  return askForHelp('voice');
}
