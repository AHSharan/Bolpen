import { session } from '../../state/exam';
import { countTouches, touchesLine } from '@shared/cover';

/** A quiet running count of keyboard and mouse use, from the same events the answer sheet uses. */
export function HandsFree() {
  const total = countTouches(session.value?.events ?? []).total;
  return (
    <span class="speed" title="Keyboard and mouse use so far in this exam, counted from the record" data-testid="hands-free">
      {touchesLine(total)}
    </span>
  );
}
