import type { PictureDescriptions } from '@shared/access';
import { speechLangFor } from '@shared/langs';
import { OPTION_LETTERS } from '@shared/paper';
import type { Question } from '@shared/paper';
import { QUESTION_WORDS } from '../speech/reading-words';
import { hasPicture } from './parse';

export const NO_DESCRIPTION = 'This picture has no description.';
export const NO_DETAIL = 'This picture has no detailed description.';
export const NO_PICTURE = 'This question has no picture.';

/**
 * What Bolpen says about a question's picture: its short or detailed description (the detailed
 * one falls back to the short one), or that it has none. Null when the question has no picture.
 * "Picture:" is said in the description's language.
 */
export function pictureToSpeech(q: Question, level: Exclude<PictureDescriptions, 'off'>): string | null {
  if (!hasPicture(q)) return null;
  const text = level === 'detailed' ? (q.describeMore ?? q.describe) : (q.describe ?? q.describeMore);
  const words = QUESTION_WORDS[speechLangFor(text ?? q.text, q.lang)];
  if (!text) return words.noDescription;
  return `${words.picture}: ${/[.!?।]$/.test(text) ? text : `${text}.`}`;
}

/**
 * What Bolpen says when it reads a question aloud, in the question's language: its number and
 * marks, the text, the options of a multiple-choice question, and the picture's description for
 * a student who has picture descriptions on.
 */
export function questionToSpeech(q: Question, pictures: PictureDescriptions = 'off'): string {
  const words = QUESTION_WORDS[speechLangFor(q.text, q.lang)];
  const multi = q.mode === 'msq' ? ` ${words.multi}` : '';
  const number = q.mode === 'nat' ? ` ${words.number}` : '';
  const options = q.options?.length ? `${multi} ${q.options.map((o, i) => `${words.option} ${OPTION_LETTERS[i]}: ${o}.`).join(' ')}` : '';
  const picture = pictures === 'off' ? null : pictureToSpeech(q, pictures);
  // A question that runs on into its options ("The eigenvalues of … are") ends first, so the voice pauses.
  const text = (options || number) && !/[.?!।:…]$/.test(q.text.trim()) ? `${q.text.trim()}…` : q.text;
  return `${words.question(q.number, q.marks)} ${text}${options}${number}${picture ? ` ${picture}` : ''}`;
}
