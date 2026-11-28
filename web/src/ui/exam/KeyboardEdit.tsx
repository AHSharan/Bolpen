import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { Answer, TextBlock } from '@shared/answers';
import { newId, splitSentences } from '../../state/editor';
import { log, setAnswer, showChip } from '../../state/exam';

const noAssist = { spellcheck: false, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off' } as const;

/** Opened from the dock's "Keyboard edit (logged)" link, so it does not clutter every answer. */
export const keyboardOpen = signal(false);

/**
 * Keyboard backup for a student who can type a little. Allowed, but every save is
 * logged as a keyboard_edit (with the text before and after) and shown on the cover sheet.
 */
export function KeyboardEdit({ answer }: { answer: Answer }) {
  const open = keyboardOpen.value;
  const setOpen = (v: boolean) => (keyboardOpen.value = v);
  const block = [...answer.blocks].reverse().find((b): b is TextBlock => b.kind === 'text');
  const before = block ? block.paragraphs.map((p) => p.sentences.map((s) => s.text).join(' ')).join('\n') : '';
  const [text, setText] = useState(before);

  // Fresh text each time the editor opens.
  useEffect(() => {
    if (open) setText(before);
  }, [open]);
  if (!open) return null;

  async function save() {
    const after = text.replace(/\r/g, '').trim();
    if (after === before.trim()) return setOpen(false);
    // Unchanged sentences keep their recorded audio; changed ones are marked as typed.
    const old = new Map(block?.paragraphs.flatMap((p) => p.sentences.map((s) => [s.text, s] as const)) ?? []);
    const paragraphs = after
      .split('\n')
      .filter((l) => l.trim())
      .map((line) => ({
        id: newId('p'),
        sentences: splitSentences(line.trim()).map((t) => old.get(t) ?? { id: newId('s'), text: t, utteranceIds: [], uncertain: [], open: !/[.?!।]["”)]*$/.test(t) }),
      }));
    const nb: TextBlock = { kind: 'text', id: block?.id ?? newId('t'), paragraphs };
    const blocks = block ? answer.blocks.map((b) => (b === block ? nb : b)) : [...answer.blocks, nb];
    setAnswer(answer.questionId, { ...answer, blocks });
    await log({ type: 'keyboard_edit', questionId: answer.questionId, data: { before, after } });
    showChip('Saved your keyboard edit. It is recorded on the answer sheet.', 'ok', true);
    setOpen(false);
  }

  return (
    <div class="stack no-print" style={{ marginTop: '10px' }}>
      <label class="field">
        Keyboard edit. Every change is recorded on the answer sheet. Pasting is blocked.
        <textarea class="textarea-keyboard" {...noAssist} value={text} onInput={(e) => setText(e.currentTarget.value)} data-testid="keyboard-textarea" />
      </label>
      <div class="row">
        <button class="btn primary" onClick={save}>
          Save edit
        </button>
        <button class="btn" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
