import type { PictureDescriptions } from '@shared/access';
import { OPTION_LETTERS } from '@shared/paper';
import type { Question } from '@shared/paper';
import { hasPicture } from './parse';

export const NO_DESCRIPTION = 'This picture has no description.';
export const NO_DETAIL = 'This picture has no detailed description.';
export const NO_PICTURE = 'This question has no picture.';

/**
 * What Bolpen says about a question's picture: its short or detailed description (the detailed
 * one falls back to the short one), or that it has none. Null when the question has no picture.
 */
export function pictureToSpeech(q: Question, level: Exclude<PictureDescriptions, 'off'>): string | null {
  if (!hasPicture(q)) return null;
  const text = level === 'detailed' ? (q.describeMore ?? q.describe) : (q.describe ?? q.describeMore);
  if (!text) return NO_DESCRIPTION;
  return `Picture: ${/[.!?।]$/.test(text) ? text : `${text}.`}`;
}

/**
 * What Bolpen says when it reads a question aloud, with the options of a multiple-choice
 * question, and the picture's description for a student who has picture descriptions on.
 */
export function questionToSpeech(q: Question, pictures: PictureDescriptions = 'off'): string {
  const options = q.options?.length ? ` ${q.options.map((o, i) => `Option ${OPTION_LETTERS[i]}: ${o}.`).join(' ')}` : '';
  const picture = pictures === 'off' ? null : pictureToSpeech(q, pictures);
  return `Question ${q.number}. ${q.text}${options}${picture ? ` ${picture}` : ''}`;
}
