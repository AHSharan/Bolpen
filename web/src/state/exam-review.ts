import type { Lang } from '@shared/langs';
import type { Action } from '../interpreter/types';
import { stringsFor } from '../ui/i18n';

// Speech on the review page, before the student asks to submit. There is no answer on this page,
// so nothing said here is written into one unseen: a command about a question goes back to the
// exam first, and anything else gets what can be said here.

/** Commands that make sense on the review page itself. */
const STAYS = new Set([
  'submit', 'review', 'status_counts', 'time_left', 'settings', 'close_settings', 'pause', 'resume', 'help', 'help_topic', 'close_help',
  'bigger', 'smaller', 'slower', 'faster', 'paper', 'theme', 'focus', 'scroll_down', 'scroll_up', 'scroll_top', 'scroll_bottom',
  'check_words', 'confirm_yes', 'confirm_no',
]);

const plain = (t: string) => t.toLowerCase().replace(/[.,!?।"]/g, '').replace(/\s+/g, ' ').trim();

/**
 * What to do with something said on the review page: do it here ('stay'), go back to the exam
 * ('back'), go back and then do it ('exam'), or say what can be said here ('hint').
 */
export function onReview(action: Action, heard: string, lang: Lang): 'stay' | 'back' | 'exam' | 'hint' {
  const said = plain(heard);
  if (/^(?:go |take me )?back(?: to (?:the |my )?(?:exam|questions?))?$/.test(said) || said === plain(stringsFor(lang).backToExam)) return 'back';
  const first = action.type === 'sequence' ? action.actions[0] : action;
  if (!first || first.type === 'ignored' || first.type === 'blocked') return 'stay';
  if (first.type !== 'command') return 'hint';
  return STAYS.has(first.id) ? 'stay' : 'exam';
}
