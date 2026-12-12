import type { Answer, Block } from '@shared/answers';
import type { Question } from '@shared/paper';
import type { Scene } from '@shared/scene';
import { AnswerView } from './AnswerView';
import { DiagramPanel } from './DiagramPanel';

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
