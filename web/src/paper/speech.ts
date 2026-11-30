import { OPTION_LETTERS } from '@shared/paper';
import type { Question } from '@shared/paper';

/** What Bolpen says when it reads a question aloud, with the options of a multiple-choice question. */
export function questionToSpeech(q: Question): string {
  const options = q.options?.length ? ` ${q.options.map((o, i) => `Option ${OPTION_LETTERS[i]}: ${o}.`).join(' ')}` : '';
  return `Question ${q.number}. ${q.text}${options}`;
}
