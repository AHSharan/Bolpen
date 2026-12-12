import { LANG_CODES, type Lang } from '@shared/langs';
import type { StoredSession } from '../trust/db';

// Which languages a student may answer in. An exam can list its own (allowedLangs, set by the
// teacher); one that does not allows all of them.

const listOf = (v: unknown): Lang[] => (Array.isArray(v) ? LANG_CODES.filter((l) => v.includes(l)) : []);

/** The languages allowed in this exam, in Bolpen's usual order. Never empty. */
export function allowedLangs(s: StoredSession | null): Lang[] {
  const given = s as { allowedLangs?: unknown; centre?: { allowedLangs?: unknown } } | null;
  const own = listOf(given?.centre?.allowedLangs ?? given?.allowedLangs);
  if (!own.length) return [...LANG_CODES];
  // The language being written now always shows, so the list never hides where the student is.
  return LANG_CODES.filter((l) => own.includes(l) || l === s?.ui.lang);
}
