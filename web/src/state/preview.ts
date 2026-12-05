import { computed } from '@preact/signals';
import type { MathLine } from '@shared/answers';
import type { Scene } from '@shared/scene';
import { interpret } from '../interpreter';
import { previewDiagram } from './exam-diagram';
import { previewMath } from './exam-math';
import { ctx, currentQuestion, engine, session } from './exam';
import { guideInterim } from './guide';

// Live previews of the words still being heard. Nothing here writes to the answer: the speech
// engine has not confirmed the words yet. When it does, the same words go through the normal
// pipeline and land where the preview showed them.

export interface LivePreview {
  /** The words being heard, as the engine has them so far. */
  words: string;
  /** Maths mode: what the current line of working would become. */
  math?: { lineId: string | null; line: MathLine };
  /** Diagram mode: the shapes the command would add. */
  ghost?: { scene: Scene; ids: string[] };
}

export const livePreview = computed<LivePreview | null>(() => {
  const words = (engine.interim.value || guideInterim.value).trim();
  const s = session.value;
  const q = currentQuestion.value;
  if (!words || !s || !q || s.submitted) return null;
  const mode = s.ui.mode;
  if (mode === 'text') return { words };
  // Read the words the way they will be read when confirmed: a command is not previewed as maths.
  const action = interpret(words, ctx());
  if (mode === 'maths' && action.type === 'content_math') {
    const math = previewMath(q, action.words);
    // Half a formula ("x square plus") does not parse yet: show the words until it does.
    return math?.line.ok ? { words, math } : { words };
  }
  if (mode === 'diagram' && action.type === 'diagram') {
    const ghost = previewDiagram(q, action.op);
    return ghost ? { words, ghost } : { words };
  }
  return { words };
});
