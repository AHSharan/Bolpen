import type { Paper, Question } from '@shared/paper';
import { lossText, partName, partsOf, placeOf, tabsOf } from '@shared/parts';
import { commandKey, normaliseContent, removeFillers } from '../interpreter/normalise';
import type { Strings } from '../ui/i18n';

// What the student sees and hears on arriving in another part or section of the paper.

/** Whether the paper has tabs: more than one part, or one part in sections. */
export const inParts = (paper: Pick<Paper, 'parts' | 'questions'>) => tabsOf(paper).length > 1;

/** Whether what was said is exactly the name printed on one of the paper's tabs ("mathematics"). */
export function isTabName(said: string, paper: Pick<Paper, 'parts' | 'questions'>): boolean {
  const key = commandKey(removeFillers(normaliseContent(said)));
  return inParts(paper) && tabsOf(paper).some((t) => commandKey(t.title) === key);
}

export interface Arrival {
  /** "Chemistry · Section A, Multiple choice", for the notice on screen. */
  title: string;
  /** The same for the voice, with the section's instructions. */
  spoken: string;
}

const sentence = (t: string) => (/[.!?।]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

/**
 * Coming from question `from` (none when the exam opens) to question `to`: the part and section
 * just entered, or null inside the same one. A wrong answer's cost is said when the teacher
 * wrote no instructions, so a student who cannot see the marks line still knows it.
 */
export function arrival(paper: Pick<Paper, 'parts' | 'questions'>, from: string | null, to: string, tr: Pick<Strings, 'wrongLoses'>): Arrival | null {
  if (!inParts(paper)) return null;
  const parts = partsOf(paper);
  const now = placeOf(paper, to);
  const was = from ? placeOf(paper, from) : null;
  const newPart = !was || was.part !== now.part;
  if (!newPart && was!.section === now.section) return null;
  const part = parts[now.part];
  const section = part.sections[now.section];
  const names = [...(newPart && parts.length > 1 ? [partName(part, now.part)] : []), ...(section.title ? [section.title] : [])];
  const notes = [newPart ? part.instructions : undefined, section.instructions].filter((t): t is string => !!t);
  const qs = section.questions.map((id) => paper.questions.find((q) => q.id === id)).filter((q): q is Question => !!q);
  const loss = qs[0]?.negative;
  if (!notes.length && loss && qs.every((q) => q.negative === loss)) notes.push(tr.wrongLoses(lossText(loss)));
  return { title: names.join(' · '), spoken: [...names, ...notes].map(sentence).join(' ') };
}

const NEXT_SECTION: Record<string, string> = { en: 'next section', hi: 'अगला खंड', mr: 'पुढील विभाग', te: 'తదుపరి విభాగం', gu: 'આગળનો વિભાગ', kn: 'ಮುಂದಿನ ವಿಭಾಗ' };

/** Things to say on a paper in parts: "next section", and the next part by its name in English. */
export function partHints(paper: Pick<Paper, 'parts' | 'questions'>, questionId: string, lang: string): string[] {
  if (!inParts(paper)) return [];
  const parts = partsOf(paper);
  const here = placeOf(paper, questionId).part;
  const other = (here + 1) % parts.length;
  return [NEXT_SECTION[lang] ?? NEXT_SECTION.en, ...(lang === 'en' && parts.length > 1 ? [`go to ${partName(parts[other], other).toLowerCase()}`] : [])];
}
