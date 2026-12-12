import type { Answers } from '@shared/answers';
import type { Lang, Question } from '@shared/paper';
import { hasAnswer } from './editor';

// The question palette of a computer-based test (GATE, JEE): every question is in one of five
// states. A question is visited once it has been on screen, answered once it has an answer (Bolpen
// saves every word as it is said, so there is nothing to "save" first), and marked for review when
// the student says so. Each state has its own shape, colour and name, so colour is never the only
// sign.

export type Status = 'not_visited' | 'not_answered' | 'answered' | 'marked' | 'answered_marked';

/** In the order GATE lists them. */
export const STATUSES: Status[] = ['answered', 'not_answered', 'not_visited', 'marked', 'answered_marked'];

export const STATUS_LABEL: Record<Status, string> = {
  not_visited: 'Not visited',
  not_answered: 'Not answered',
  answered: 'Answered',
  marked: 'Marked for review',
  answered_marked: 'Answered and marked for review',
};

/** The names as Bolpen says them, in each language. */
const SPOKEN: Record<Lang, Record<Status, string>> = {
  en: STATUS_LABEL,
  hi: {
    answered: 'उत्तर दिए गए',
    not_answered: 'उत्तर नहीं दिए गए',
    not_visited: 'नहीं देखे गए',
    marked: 'समीक्षा के लिए चिह्नित',
    answered_marked: 'उत्तर दिए गए और समीक्षा के लिए चिह्नित',
  },
  mr: {
    answered: 'उत्तर दिलेले',
    not_answered: 'उत्तर न दिलेले',
    not_visited: 'न पाहिलेले',
    marked: 'पुनरावलोकनासाठी चिन्हांकित',
    answered_marked: 'उत्तर दिलेले आणि पुनरावलोकनासाठी चिन्हांकित',
  },
  te: {
    answered: 'సమాధానం ఇచ్చినవి',
    not_answered: 'సమాధానం ఇవ్వనివి',
    not_visited: 'చూడనివి',
    marked: 'సమీక్ష కోసం గుర్తించినవి',
    answered_marked: 'సమాధానం ఇచ్చి సమీక్ష కోసం గుర్తించినవి',
  },
  gu: {
    answered: 'જવાબ આપેલા',
    not_answered: 'જવાબ ન આપેલા',
    not_visited: 'ન જોયેલા',
    marked: 'સમીક્ષા માટે ચિહ્નિત',
    answered_marked: 'જવાબ આપેલા અને સમીક્ષા માટે ચિહ્નિત',
  },
  kn: {
    answered: 'ಉತ್ತರಿಸಿದವು',
    not_answered: 'ಉತ್ತರಿಸದವು',
    not_visited: 'ನೋಡದವು',
    marked: 'ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಿದವು',
    answered_marked: 'ಉತ್ತರಿಸಿ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಿದವು',
  },
};

export interface PaletteState {
  answers: Answers;
  /** Questions that have been on screen. */
  visited?: string[];
  /** Questions marked for review. */
  marked?: string[];
}

export function statusOf(q: Question, s: PaletteState): Status {
  const answered = hasAnswer(q, s.answers[q.id]);
  const marked = !!s.marked?.includes(q.id);
  if (marked) return answered ? 'answered_marked' : 'marked';
  if (answered) return 'answered';
  // An answer means the question was visited, even in a session saved before visits were kept.
  return s.visited?.includes(q.id) ? 'not_answered' : 'not_visited';
}

export function statusCounts(questions: Question[], s: PaletteState): Record<Status, number> {
  const counts: Record<Status, number> = { not_visited: 0, not_answered: 0, answered: 0, marked: 0, answered_marked: 0 };
  for (const q of questions) counts[statusOf(q, s)]++;
  return counts;
}

/** "Answered: 3. Not answered: 1. Not visited: 2. Marked for review: 0. Answered and marked for review: 1." */
export function countsToSpeech(counts: Record<Status, number>, lang: Lang = 'en'): string {
  const words = SPOKEN[lang] ?? STATUS_LABEL;
  const end = lang === 'hi' ? '।' : '.';
  return STATUSES.map((st) => `${words[st]}: ${counts[st]}${end}`).join(' ');
}
