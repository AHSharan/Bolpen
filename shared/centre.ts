// The exam centre: who the students are, which papers exist, which exams are set for whom, and
// what is happening in each exam right now. Shared by the server (stored as plain JSON files in
// DATA_DIR/centre/) and the three spaces in the app: teacher, student and invigilator.
// Demo mode has no passwords: people choose who they are, and the data is sample data.

import type { AccessProfile } from './access';
import type { Lang } from './langs';
import type { AnswerKey } from './marks';

export interface Student {
  id: string;
  name: string;
  roll: string;
  /** Class or section, e.g. "10 A". */
  group: string;
  /** Allowances the exam gives this student. */
  compensatory: boolean;
  /** Preferred answer language for practice; papers set their own languages. */
  lang: Lang;
  /** Date of birth (YYYY-MM-DD). With the roll number, how the candidate logs in at the exam computer. */
  dob?: string;
  /** How this student sees and hears the exam, applied at the exam computer from the candidate login (see shared/access.ts). */
  access?: AccessProfile;

  // ---- Exam support, set in the side panel on the teacher's Students page. ----
  // All optional: missing means none. On a change, a missing field keeps what is stored and
  // null clears it (server/centre.ts studentFields). Extra time is `compensatory` above.
  /** Who writes for the student: a person in the room, or Bolpen writing what the student says. */
  scribe?: 'person' | 'bolpen';
  /** The paper is read aloud to the student. */
  readingHelp?: boolean;
  /** Every language the student may answer in, the preferred one (`lang`) first. Missing: `lang` only. */
  answerLangs?: Lang[];
  /** What the support rests on: the kind of certificate and a short reference ("UDID on file", at most 60 characters). Never the document itself. */
  certificate?: { kind: 'udid' | 'medical' | 'other'; note?: string };
}

export interface CentrePaper {
  id: string;
  title: string;
  /** The paper in Bolpen's paper format (see web/src/paper/parse.ts). */
  source: string;
  /** Question pictures, if the paper was made from photos (same as the setup screen's images). */
  images?: Record<string, string>;
  /** Display defaults for everyone sitting this paper (e.g. large print), unless a student's profile says otherwise. */
  display?: AccessProfile;
  /** The answer key from the paper's answer lines: only the teacher's screens see it, never a student's computer. */
  key?: AnswerKey;
  /** The marking guide from the paper's guide: lines, by question id: for the teacher marking, never for a student's computer. */
  guide?: Record<string, string>;
  createdAt: string;
}

export type ExamStatus = 'scheduled' | 'live' | 'ended';

export interface CentreExam {
  id: string;
  paperId: string;
  /** Shown to students and invigilators, e.g. "Science, Term 2". */
  title: string;
  studentIds: string[];
  /** When it is set for (ISO time). Students see it under "Coming up". */
  startsAt: string;
  durationMin: number;
  /** 20 minutes per hour for students whose record says so. */
  compensatory: boolean;
  /** A pause after a sentence ends it with a full stop. Always on for new exams; not shown as a setting (an older exam may have it off). */
  fullStopsOnPauses: boolean;
  /** Lock mode: fullscreen, pause on leaving the exam, invigilator unlocks. */
  locked: boolean;
  /** Camera proctoring: a small self-view and occasional snapshots to the invigilator. */
  camera: boolean;
  /** The on-screen scientific calculator, as in GATE. Off unless the teacher allows it (older exams have no value). */
  calculator?: boolean;
  status: ExamStatus;
  /** When the invigilator started it (server time, ISO). Every computer's clock counts from here. */
  startedAt?: string;
  createdAt: string;
}

/** When an exam is planned to be over: its length, with the 20 minutes per hour (at least 5 minutes) when it is allowed. */
export function plannedEnd(e: Pick<CentreExam, 'startsAt' | 'durationMin' | 'compensatory'>): number {
  return Date.parse(e.startsAt) + (e.durationMin + (e.compensatory ? Math.max(5, Math.ceil((e.durationMin * 20) / 60)) : 0)) * 60_000;
}

/** What one student's exam is doing right now, sent by the student's laptop every few seconds. */
export type LiveState = 'waiting' | 'writing' | 'paused' | 'locked' | 'offline' | 'submitted';

export interface LiveStatus {
  examId: string;
  studentId: string;
  state: LiveState;
  /** 1-based question number on screen. */
  question: number;
  questions: number;
  words: number;
  /** Seconds left including compensatory time and any time added. */
  secondsLeft: number;
  /** Times the student left the exam window (Alt+Tab, another tab, leaving fullscreen). */
  leftWindow: number;
  /** Why it is locked, when locked ("left the exam window"). */
  lockReason?: string;
  /** The latest camera snapshot (small JPEG data URL) when the exam uses the camera. */
  snapshot?: string;
  cameraOn?: boolean;
  /** The settings in use on that computer, so the invigilator can check them before the start. */
  access?: AccessProfile;
  /** Server time the status arrived (ISO). Older than 15 s on the board means "not connected". */
  seenAt: string;
  /** When the student asked for the invigilator (ISO), until the invigilator presses Done. */
  help?: string;
}

/** The lock reason when the invigilator locked a computer from the board (Lock all). */
export const BOARD_LOCK = 'locked by the invigilator';

/** What the invigilator can do to one student's exam, or to everyone's (studentId omitted). */
export type ControlAction =
  | { action: 'lock' }
  | { action: 'unlock' }
  | { action: 'pause' }
  | { action: 'resume' }
  | { action: 'add_time'; minutes: number }
  | { action: 'end' }
  /** A waiting candidate's settings, changed from the board before the start (refused once the exam has started). */
  | { action: 'settings'; access: AccessProfile }
  /** The invigilator has come to a student who asked for help: their request is cleared. */
  | { action: 'help_done' };

export interface Control {
  id: string;
  examId: string;
  studentId?: string;
  at: string;
  by: 'invigilator';
  do: ControlAction;
}

/** A candidate logged in at an exam computer. serverNow (ms) lets the computer set its clock by the server's. */
export interface LoginReply {
  exam: CentreExam;
  paper: CentrePaper;
  student: Student;
  serverNow: number;
}

/** The centre's answer to a computer's live status: the invigilator's new controls, and whether the exam has started. */
export interface LiveReply {
  controls: Control[];
  exam: { status: ExamStatus; startedAt?: string };
  serverNow: number;
}

// API (all JSON, under /api/centre):
//   GET    /students                 -> Student[]
//   POST   /students                 Student (without id) -> Student
//   PUT    /students/:id             Student -> Student
//   DELETE /students/:id
//   GET    /papers                   -> CentrePaper[]
//   POST   /papers                   { title, source, images?, display? } -> CentrePaper
//   DELETE /papers/:id
//   GET    /exams                    -> CentreExam[]            (?studentId= filters to one student)
//   POST   /exams                    CentreExam fields (without id, status, startedAt, createdAt) -> CentreExam
//   POST   /exams/:id/start          -> CentreExam (status live, startedAt set): every waiting computer starts
//   POST   /exams/:id/end            -> CentreExam (status ended)
//   POST   /exams/:id/login          { roll, dob } -> LoginReply, or 403 if the roll number or date of birth is wrong
//   POST   /live                     LiveStatus (without seenAt) -> LiveReply  (controls not yet seen by that student)
//   GET    /exams/:id/live           -> LiveStatus[]
//   POST   /exams/:id/control        { studentId?, do: ControlAction } -> Control
//   POST   /reset                    demo only: back to the sample centre
export const CENTRE_API = '/api/centre';
