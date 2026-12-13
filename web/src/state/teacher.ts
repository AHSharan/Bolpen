import { signal } from '@preact/signals';
import { accessSummary } from '@shared/access';
import type { CentreExam, CentrePaper, Student } from '@shared/centre';
import { LANGS } from '@shared/langs';
import type { Question } from '@shared/paper';
import { answerLangs } from './students-filter';

// The teacher's lists stay on screen after Save: the last list is kept, the saved item added
// to it straight away, and a short message says it was saved.

type Kind = 'paper' | 'exam';
type Item<K extends Kind> = K extends 'paper' ? CentrePaper : CentreExam;
const lists: { paper: CentrePaper[] | null; exam: CentreExam[] | null } = { paper: null, exam: null };

/** "Saved …", once, for the list the teacher returns to. */
export const savedFlash = signal<{ kind: Kind; id: string; text: string } | null>(null);

export function keptList<K extends Kind>(kind: K): Item<K>[] | null {
  return lists[kind] as Item<K>[] | null;
}

export function keepList<K extends Kind>(kind: K, list: Item<K>[]) {
  (lists as Record<Kind, unknown>)[kind] = list;
}

export function saved<K extends Kind>(kind: K, item: Item<K>, text: string) {
  const before = (lists[kind] ?? []) as Item<K>[];
  keepList(kind, [...before.filter((x) => x.id !== item.id), item]);
  savedFlash.value = { kind, id: item.id, text };
}

export const MODE_NAME = { text: 'Written', maths: 'Maths', diagram: 'Diagram', mcq: 'Multiple choice', msq: 'Multiple select', nat: 'Numerical answer' } as const;

/** "2 marks · Multiple choice · हिन्दी · answer B": a question as the teacher reads it. */
export function questionLine(q: Question, key?: string): string {
  return [
    `${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}`,
    MODE_NAME[q.mode],
    LANGS[q.lang].native,
    ...(key ? [`answer ${key.replace(/,/g, ', ')}`] : []),
  ].join(' · ');
}

const SCRIBE_WORDS = { person: 'Scribe', bolpen: 'Bolpen as scribe' } as const;
const CERTIFICATE_NAME = { udid: 'UDID', medical: 'Medical', other: 'Other' } as const;

/**
 * Everything a student's record gives them at an exam, a few plain words each: for the class
 * list and the student cards in Set an exam. The certificate only when asked (the class list).
 */
export function supportNeeds(s: Student, { certificate = false } = {}): string[] {
  const langs = answerLangs(s);
  return [
    ...(s.compensatory ? ['Extra time 20 min per hour'] : []),
    ...(s.scribe ? [SCRIBE_WORDS[s.scribe]] : []),
    ...(s.readingHelp ? ['Paper read aloud'] : []),
    ...accessSummary(s.access),
    ...(langs.some((l) => l !== 'en') ? [`Answers in ${langs.map((l) => LANGS[l].native).join(', ')}`] : []),
    ...(certificate && s.certificate ? [`Certificate: ${s.certificate.note || CERTIFICATE_NAME[s.certificate.kind]}`] : []),
  ];
}
