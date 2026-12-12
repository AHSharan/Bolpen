import type { Answer, Block } from '@shared/answers';
import type { Question } from '@shared/paper';
import type { Scene } from '@shared/scene';
import type { Mode } from '../../interpreter/types';
import { submitTyped } from '../../state/exam';
import { ROUGH_MODES } from '../../state/exam-rough';
import type { Strings } from '../i18n';
import { AnswerView } from './AnswerView';
import { DiagramPanel } from './DiagramPanel';

/**
 * Writing, Maths and Diagram, above the rough work of every kind of question. Each tap goes the
 * same way as the voice words ("maths", "back to writing"), so it is in the record like speech.
 */
export function RoughModes({ mode, words: tr }: { mode: Mode; words: Strings }) {
  return (
    <div class="rough-modes" role="group" aria-label={tr.roughWork}>
      {ROUGH_MODES.map((m) => (
        <button key={m.mode} class={m.mode === mode ? 'on' : ''} aria-pressed={m.mode === mode} onClick={() => m.mode !== mode && submitTyped(m.say, 'tap')} data-testid={`rough-${m.mode}`}>
          {m.mode === 'text' ? tr.writingSwitch : tr.modeName[m.mode]}
        </button>
      ))}
    </div>
  );
}

type ViewProps = Omit<Parameters<typeof AnswerView>[0], 'answer'>;

/** A grid nothing was drawn on is shown only while it is being drawn on. */
const shown = (b: Block) => b.kind !== 'diagram' || b.scene.items.length > 0;

// Rough work in the order it was made, like a rough sheet: words, lines of maths and every diagram
// where it was drawn. In diagram mode the newest diagram is the live grid, in its place; the others
// are drawings.
export function RoughView({ question, answer, ghost, view }: { question: Question; answer: Answer; ghost?: { scene: Scene; ids: string[] } | null; view: ViewProps }) {
  if (view.mode !== 'diagram') return <AnswerView {...view} answer={{ ...answer, blocks: answer.blocks.filter(shown) }} />;
  const at = answer.blocks.findLastIndex((b) => b.kind === 'diagram');
  const before = (at < 0 ? answer.blocks : answer.blocks.slice(0, at)).filter(shown);
  const after = at < 0 ? [] : answer.blocks.slice(at + 1).filter(shown);
  return (
    <>
      {before.length > 0 && <AnswerView answer={{ ...answer, blocks: before }} lang={view.lang} />}
      <DiagramPanel question={question} answer={answer} live ghost={ghost} />
      <AnswerView {...view} answer={{ ...answer, blocks: after }} />
    </>
  );
}
