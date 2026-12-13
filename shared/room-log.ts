// The exam room's log, kept by the invigilator from the live board: who was absent, incidents
// noted against a student, and help given. Stored on the centre's server as
// DATA_DIR/centre/room-log/<exam id>.json; each entry is added, never edited or removed (a student
// marked absent by mistake is marked present, which is a new entry).

export type RoomEntryKind = 'absent' | 'present' | 'incident' | 'help_done';

export interface RoomEntry {
  id: string;
  examId: string;
  studentId: string;
  kind: RoomEntryKind;
  /** For an incident: what happened, in a few words. */
  note?: string;
  /** Server time (ISO). */
  at: string;
}

export const ROOM_ENTRY_KINDS: RoomEntryKind[] = ['absent', 'present', 'incident', 'help_done'];
export const MAX_NOTE = 200;

/** Quick words for an incident, one tap each. */
export const INCIDENT_REASONS = ['Left the room', 'Unwell', 'Computer problem', 'Talking', 'Late'];

/** The students marked absent now: the latest absent or present entry of each decides. */
export function absentNow(entries: RoomEntry[]): Set<string> {
  const out = new Set<string>();
  for (const e of entries) {
    if (e.kind === 'absent') out.add(e.studentId);
    else if (e.kind === 'present') out.delete(e.studentId);
  }
  return out;
}

/** One line of the log, in plain words. */
export function entryText(e: RoomEntry, name: string): string {
  if (e.kind === 'absent') return `${name}: marked absent`;
  if (e.kind === 'present') return `${name}: marked present`;
  if (e.kind === 'help_done') return `${name}: helped`;
  return `${name}: ${e.note ?? 'incident'}`;
}
