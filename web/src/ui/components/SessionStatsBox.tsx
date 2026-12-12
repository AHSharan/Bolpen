import type { BolpenEvent } from '@shared/events';
import { fmtDuration, sessionStats, touchesLine } from '@shared/cover';

/** "12 spoken" or "12 spoken, 3 typed". */
const both = (b: { spoken: number; typed: number }) => (b.typed ? `${b.spoken} spoken, ${b.typed} typed` : `${b.spoken} spoken`);

/**
 * How the exam was worked, from the signed record only. Shown on the answer sheet and on Verify,
 * so anyone with the file can recompute every figure.
 */
export function SessionStatsBox({ events }: { events: BolpenEvent[] }) {
  const s = sessionStats(events);
  const t = s.touches;
  const touchParts = [
    t.typed ? `${t.typed} typed` : '',
    t.clicks ? `${t.clicks} ${t.clicks === 1 ? 'button press' : 'button presses'}` : '',
    t.keyboardEdits ? `${t.keyboardEdits} keyboard ${t.keyboardEdits === 1 ? 'edit' : 'edits'}` : '',
    t.guided ? `${t.guided} played by the guided demo` : '',
    t.blocked ? `${t.blocked} blocked` : '',
  ].filter(Boolean);
  const rows: [string, string, string][] = [
    ['Words dictated', both(s.words), 'words'],
    ['Commands', both(s.commands), 'commands'],
    [
      'Words to screen',
      s.speed ? `${s.speed.averageMs} ms on average, slowest 1 in 20 above ${s.speed.p95Ms} ms (${s.speed.lines} ${s.speed.source} ${s.speed.lines === 1 ? 'line' : 'lines'})` : 'Not in this record',
      'speed',
    ],
    ['Keyboard and mouse', `${touchesLine(t.total)}${touchParts.length ? ` (${touchParts.join(', ')})` : ''}`, 'touches'],
    ['Unclear readings Bolpen asked about', `${s.unclear.asked}, of which ${s.unclear.checked} answered`, 'unclear'],
    ['Fixes made by voice', both(s.fixes), 'fixes'],
    ['Refreshes', String(s.refreshes), 'refreshes'],
  ];
  return (
    <section class="session-stats" data-testid="session-stats" aria-label="Session stats">
      <h3>Session stats</h3>
      <table>
        <tbody>
          {rows.map(([k, v, id]) => (
            <tr key={id}>
              <th>{k}</th>
              <td data-testid={`stats-${id}`}>{id === 'touches' ? <span data-testid="hands-free">{v}</span> : v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
