import type { Bundle } from '@shared/bundle';
import { shortFingerprint } from '@shared/hash';
import './sheet.css';

/** Each character in a box of its own, as on a board's answer booklet. Read out as one word. */
export function Boxes({ label, value, testid }: { label: string; value: string; testid: string }) {
  return (
    <div class="bk-field">
      <span class="bk-label">{label}</span>
      <span class="bk-boxes" role="img" aria-label={`${label} ${value.split('').join(' ')}`} data-testid={testid} data-value={value}>
        {value.split('').map((c, i) => (
          <i key={i} aria-hidden="true">
            {c}
          </i>
        ))}
      </span>
    </div>
  );
}

/**
 * The front of the answer booklet: the paper, the candidate, the roll number and the centre code
 * in boxes, and the seal: the fingerprint of everything inside, signed by the centre.
 */
export function SheetCover({ bundle, started, submitted, note }: { bundle: Bundle; started: string; submitted: string; note: string }) {
  const h = bundle.header;
  const sub = bundle.submission;
  return (
    <header class="booklet" data-testid="booklet">
      <p class="bk-kind">Answer booklet</p>
      <h1>{h.paperTitle}</h1>
      <div class="bk-grid">
        <div class="bk-who">
          <Boxes label="Roll number" value={h.candidate.roll} testid="cover-roll" />
          {h.centreCode && <Boxes label="Centre code" value={h.centreCode} testid="cover-centre-code" />}
          <dl class="bk-lines">
            <div>
              <dt>Candidate</dt>
              <dd class="bk-pen">{h.candidate.name}</dd>
            </div>
            <div>
              <dt>Centre</dt>
              <dd>{h.centre}</dd>
            </div>
            <div>
              <dt>Started</dt>
              <dd>{started}</dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>
                {submitted}
                {note}
              </dd>
            </div>
          </dl>
        </div>
        <div class={`bk-seal${sub ? '' : ' unsigned'}`} data-testid="cover-seal">
          <span class="bk-label">{sub ? 'Sealed by the centre' : 'Not signed yet'}</span>
          <span class="fp" data-testid="fingerprint">
            {shortFingerprint(bundle.finalHash)}
          </span>
          <span class="bk-small">{sub ? 'The fingerprint of every answer inside. Change one letter and it no longer matches.' : 'The centre seals it when it is sent.'}</span>
        </div>
      </div>
    </header>
  );
}
