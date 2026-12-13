// Which computer each candidate sits at, for signing in with the date of birth alone. A computer
// showing an exam's login page reports itself by a short name; the invigilator's board gives it a
// candidate; the page then asks only for that candidate's date of birth. It is a convenience, not
// a check: the login still needs the right date of birth. Kept in memory, like the live board.

const GONE_MS = 15_000;
const NAME = /^[A-Z0-9]{3,8}$/;

export interface Seat {
  computer: string;
  studentId?: string;
  /** Server time it last reported (ISO). */
  seenAt: string;
}

export class SeatBook {
  private exams = new Map<string, Map<string, { studentId?: string; seen: number }>>();

  static valid = (computer: unknown): computer is string => typeof computer === 'string' && NAME.test(computer);

  clear(examId?: string) {
    if (examId) this.exams.delete(examId);
    else this.exams.clear();
  }

  /** A login page is open on this computer. Returns the candidate it was given, if any. */
  here(examId: string, computer: string, now = Date.now()): string | undefined {
    const seats = this.exams.get(examId) ?? new Map();
    this.exams.set(examId, seats);
    // A hall has some hundreds of computers at most: a page inventing names cannot fill the memory.
    if (!seats.has(computer) && seats.size >= 1000) return undefined;
    const seat = seats.get(computer) ?? { seen: now };
    seat.seen = now;
    seats.set(computer, seat);
    return seat.studentId;
  }

  /** Gives the computer a candidate (who leaves any other computer), or takes it back with null. */
  give(examId: string, computer: string, studentId: string | null): boolean {
    const seats = this.exams.get(examId);
    const seat = seats?.get(computer);
    if (!seats || !seat) return false;
    if (studentId) for (const s of seats.values()) if (s.studentId === studentId) delete s.studentId;
    if (studentId) seat.studentId = studentId;
    else delete seat.studentId;
    return true;
  }

  /** The computers at this exam's login page now. */
  list(examId: string, now = Date.now()): Seat[] {
    return [...(this.exams.get(examId) ?? [])]
      .filter(([, s]) => now - s.seen < GONE_MS)
      .map(([computer, s]) => ({ computer, ...(s.studentId ? { studentId: s.studentId } : {}), seenAt: new Date(s.seen).toISOString() }))
      .sort((a, b) => a.computer.localeCompare(b.computer));
  }
}
