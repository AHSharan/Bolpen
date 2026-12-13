import type { Paper } from '@shared/paper';
import { headingsBefore } from '@shared/parts';
import '../exam/parts.css';

/** The part and section headings printed before a question, as on the paper. Nothing on a paper without parts. */
export function SheetHeadings({ paper, questionId }: { paper: Paper; questionId: string }) {
  return (
    <>
      {headingsBefore(paper, questionId).map((h) => (
        <div key={h.kind} data-testid={`sheet-${h.kind}`}>
          {h.title && (h.kind === 'part' ? <h2 class="sheet-part">{h.title}</h2> : <h3 class="sheet-section">{h.title}</h3>)}
          {h.instructions && <p class="sheet-instructions">{h.instructions}</p>}
        </div>
      ))}
    </>
  );
}
