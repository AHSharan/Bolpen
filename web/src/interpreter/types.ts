import type { Lang } from '@shared/paper';
import type { DiagramOp } from './diagram/ops';
import type { PartsCtx } from './parts';

export type Mode = 'text' | 'maths' | 'diagram';
export type Awaiting = null | 'submit' | 'clear' | 'clear_diagram';

export interface Ctx {
  mode: Mode;
  lang: Lang;
  paused: boolean;
  awaiting: Awaiting;
  spelling: boolean;
  /** Personal corrections from calibration, used only in maths mode. */
  mathCorrections?: Record<string, string>;
  /** A multiple-choice or multiple-select question: how many options it has (A, B, C …). */
  options?: number;
  /** Multiple select: more than one option can be ticked. */
  multi?: boolean;
  /** Numerical answer: the answer is one number. */
  numeric?: boolean;
  /** The paper's parts and sections, when it has any to move between (see parts.ts). */
  parts?: PartsCtx;
  /** The speech engine's other transcripts of this utterance (maths in Hindi asks "x or one?" from them). */
  alternatives?: string[];
}

export type CommandId =
  | 'choose'
  | 'choose_many'
  | 'nat_set'
  | 'nat_clear'
  | 'nat_backspace'
  | 'clear_choice'
  | 'next'
  | 'save_next'
  | 'mark_next'
  | 'clear_response'
  | 'status_counts'
  | 'prev'
  | 'goto'
  | 'read_question'
  | 'read_answer'
  | 'read_last'
  | 'read_equation'
  | 'delete_sentence'
  | 'delete_word'
  | 'delete_term'
  | 'undo'
  | 'redo'
  | 'scratch'
  | 'replace'
  | 'replace_ask'
  | 'new_paragraph'
  | 'new_point'
  | 'new_line'
  | 'next_step'
  | 'time_left'
  | 'pause'
  | 'resume'
  | 'help'
  | 'help_topic'
  | 'close_help'
  | 'bigger'
  | 'smaller'
  | 'slower'
  | 'faster'
  | 'paper'
  | 'theme'
  | 'mode'
  | 'language'
  | 'spell'
  | 'end_spell'
  | 'pause_full_stops'
  | 'check_words'
  | 'submit'
  | 'clear'
  | 'clear_diagram'
  | 'confirm_yes'
  | 'confirm_no'
  | 'focus'
  | 'review'
  | 'scroll_down'
  | 'scroll_up'
  | 'scroll_top'
  | 'scroll_bottom'
  // rough work in an exam
  | 'rough_work'
  | 'back_to_answer'
  // notebooks
  | 'new_page'
  | 'rename_page'
  | 'close_notebook'
  | 'export_notebook'
  | 'describe_diagram'
  | 'shape_numbers'
  // the question's picture, described by the teacher
  | 'describe_picture'
  | 'more_detail'
  // the Settings panel
  | 'settings'
  | 'close_settings'
  // editing anywhere (text mode)
  | 'move'
  | 'insert'
  | 'delete_phrase'
  | 'delete_sentence_n'
  | 'delete_sentences'
  | 'read_sentence'
  | 'select'
  | 'correct'
  | 'that_delete'
  | 'that_replace'
  | 'that_correct'
  | 'unselect'
  | 'delete_near'
  | 'select_near'
  | 'select_sentence';

export type Action =
  | { type: 'command'; id: CommandId; args?: Record<string, string | number>; explanation: string }
  | { type: 'spell_letters'; letters: string; explanation: string }
  | { type: 'blocked'; message: string; explanation: string }
  | { type: 'content_text'; text: string; explanation: string }
  /** Maths said in Hindi or Marathi: `words` are English maths words, `heard` what was said, and `xOrOne` the line each way when "एक" may be x. */
  | { type: 'content_math'; words: string; explanation: string; heard?: string; xOrOne?: { x: string; one: string } }
  | { type: 'diagram'; op: DiagramOp; explanation: string }
  | { type: 'ignored'; reason: string; explanation: string }
  /** Several actions from one utterance, in order: "light bends new paragraph it slows down". */
  | { type: 'sequence'; actions: Action[]; explanation: string };
