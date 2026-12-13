import type { LiveStatus, Student } from '@shared/centre';
import { supportNeeds } from './teacher';

// The live board's order and plain words (ui/invigilator/LiveBoard.tsx), kept apart so they can be tested.

/** Below this, a computer's status counts as just now. */
export const FRESH_MS = 5_000;

/** "Seen just now", "Seen 12 s ago", "Last seen 3 min ago", "Last seen 10:42". */
export function seenText(seenAt: string, serverNow: number): string {
  const ms = serverNow - Date.parse(seenAt);
  if (!Number.isFinite(ms) || ms < FRESH_MS) return 'Seen just now';
  if (ms < 60_000) return `Seen ${Math.round(ms / 1000)} s ago`;
  if (ms < 3_600_000) return `Last seen ${Math.round(ms / 60_000)} min ago`;
  return `Last seen ${new Date(seenAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}`;
}

/** Students asking for help come first (longest waiting first), then locked computers, then by roll number. */
export function boardOrder<T extends { id: string; student?: Student; status?: LiveStatus }>(rows: T[]): T[] {
  const rank = (r: T) => (r.status?.help ? 0 : r.status?.state === 'locked' ? 1 : 2);
  return [...rows].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (rank(a) === 0 ? a.status!.help!.localeCompare(b.status!.help!) : 0) ||
      (a.student?.roll ?? a.id).localeCompare(b.student?.roll ?? b.id, undefined, { numeric: true }),
  );
}

/**
 * What the student's record says they need, shown on the card before they log in too. Once their
 * computer reports its settings, those are shown from the computer instead (withAccess false).
 */
export function recordNeeds(student: Student | undefined, withAccess: boolean): string[] {
  if (!student) return [];
  return supportNeeds(withAccess ? student : { ...student, access: undefined });
}
