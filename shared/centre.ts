// The exam centre: who the students are, which papers exist, which exams are set for whom, and
// what is happening in each exam right now. Shared by the server (stored as plain JSON files in
// DATA_DIR/centre/) and the three spaces in the app: teacher, student and invigilator.
// Demo mode has no passwords: people choose who they are, and the data is sample data.

import type { Lang } from './langs';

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
}

export interface CentrePaper {
  id: string;
  title: string;
  /** The paper in Bolpen's paper format (see web/src/paper/parse.ts). */
  source: string;
  /** Question pictures, if the paper was made from photos (same as the setup screen's images). */
  images?: Record<string, string>;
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
  fullStopsOnPauses: boolean;
  /** Lock mode: fullscreen, pause on leaving the exam, invigilator unlocks. */
  locked: boolean;
  /** Camera proctoring: a small self-view and occasional snapshots to the invigilator. */
  camera: boolean;
  status: ExamStatus;
  /** Six digits the invigilator reads out; students type it to begin. */
  startCode: string;
  createdAt: string;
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
  /** Server time the status arrived (ISO). Older than 15 s on the board means "not connected". */
  seenAt: string;
}

/** What the invigilator can do to one student's exam, or to everyone's (studentId omitted). */
export type ControlAction = { action: 'unlock' } | { action: 'pause' } | { action: 'resume' } | { action: 'add_time'; minutes: number } | { action: 'end' };

export interface Control {
  id: string;
  examId: string;
  studentId?: string;
  at: string;
  by: 'invigilator';
  do: ControlAction;
}

// API (all JSON, under /api/centre):
//   GET    /students                 -> Student[]
//   POST   /students                 Student (without id) -> Student
//   PUT    /students/:id             Student -> Student
//   DELETE /students/:id
//   GET    /papers                   -> CentrePaper[]
//   POST   /papers                   { title, source, images? } -> CentrePaper
//   DELETE /papers/:id
//   GET    /exams                    -> CentreExam[]            (?studentId= filters to one student)
//   POST   /exams                    CentreExam fields (without id, status, startCode, createdAt) -> CentreExam
//   POST   /exams/:id/start          -> CentreExam (status live)
//   POST   /exams/:id/end            -> CentreExam (status ended)
//   POST   /exams/:id/join           { studentId, code } -> { exam, paper } or 403 if the code is wrong
//   POST   /live                     LiveStatus (without seenAt) -> { controls: Control[] }  (controls not yet seen by that student)
//   GET    /exams/:id/live           -> LiveStatus[]
//   POST   /exams/:id/control        { studentId?, do: ControlAction } -> Control
//   POST   /reset                    demo only: back to the sample centre
export const CENTRE_API = '/api/centre';
