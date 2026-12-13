import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import { verifyBundle, type Bundle } from '../shared/bundle';
import { coverSummary, leftWindowLine } from '../shared/cover';
import { isObjective, type Paper } from '../shared/paper';
import type { AnswerKey } from '../shared/marks';

// The teacher's marks for written answers, one small file per answer sheet:
// DATA_DIR/marks/<sheet id>.json. The answer sheet itself is never changed; its record stays signed.
// Also what the Results page shows for each sheet beyond the key's marks: the written marks so far,
// whether the stored sheet still checks out, the student's extra time, and what to look at.

export interface TeacherMarks {
  /** Marks the teacher gave, by question id. */
  marks: Record<string, number>;
  /** The teacher's comment on an answer, by question id. */
  comments: Record<string, string>;
  updatedAt?: string;
}

/** What Results shows for a sheet besides the key's marks. */
export interface SheetReview {
  /** The questions the teacher marks (written, or with no key): marks given, how many marked, how many left. */
  written: { given: number; marked: number; left: number; outOf: number };
  /** Extra time the student had, in minutes (0 if none). */
  extraMin: number;
  /** Things to look at, in plain words. Empty when there is nothing. */
  flags: string[];
  /** The stored sheet still matches its signed record. Missing until it has been checked. */
  unchanged?: boolean;
}

export class MarkError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const SHEET_ID = /^[a-z0-9-]{6,40}$/;
export const MAX_COMMENT = 300;

/** The questions the teacher marks: everything the answer key does not mark. */
export function teacherQuestions(paper: Pick<Paper, 'questions'>, key: AnswerKey | undefined) {
  return paper.questions.filter((q) => !(key?.[q.id] && isObjective(q.mode)));
}

export class MarksStore {
  private dir: string;
  /** Checks of stored sheets, by sheet id, for the exact content they were made for. */
  private checks = new Map<string, { hash: string; ok: Promise<boolean> }>();

  constructor(
    dataDir: string,
    private trustedKeyHex: () => string | null,
  ) {
    this.dir = path.join(dataDir, 'marks');
  }

  read(id: string): TeacherMarks {
    if (!SHEET_ID.test(id)) return { marks: {}, comments: {} };
    try {
      const m = JSON.parse(fs.readFileSync(path.join(this.dir, `${id}.json`), 'utf8'));
      return { marks: m.marks ?? {}, comments: m.comments ?? {}, ...(m.updatedAt ? { updatedAt: m.updatedAt } : {}) };
    } catch {
      return { marks: {}, comments: {} };
    }
  }

  /** Gives (or with null, takes back) the mark of one question, and its comment. */
  set(id: string, bundle: Bundle, key: AnswerKey | undefined, qid: string, mark: unknown, comment: unknown, now = new Date()): TeacherMarks {
    if (!SHEET_ID.test(id)) throw new MarkError(404, 'No answer sheet with that id.');
    const q = bundle.paper.questions.find((x) => x.id === qid);
    if (!q) throw new MarkError(404, 'That question is not on this paper.');
    if (!teacherQuestions(bundle.paper, key).includes(q)) throw new MarkError(400, 'The answer key marks this question.');
    const m = this.read(id);
    if (mark === null) delete m.marks[qid];
    else if (mark !== undefined) {
      if (typeof mark !== 'number' || !Number.isFinite(mark) || mark < 0 || mark > q.marks || !Number.isInteger(mark * 2))
        throw new MarkError(400, `A mark for ${q.id} is from 0 to ${q.marks}, in whole or half marks.`);
      m.marks[qid] = mark;
    }
    if (comment === null || comment === '') delete m.comments[qid];
    else if (comment !== undefined) {
      if (typeof comment !== 'string') throw new MarkError(400, 'A comment is a few words.');
      const c = comment.trim().replace(/\s+/g, ' ');
      if (c.length > MAX_COMMENT) throw new MarkError(400, `A comment is at most ${MAX_COMMENT} characters.`);
      if (c) m.comments[qid] = c;
      else delete m.comments[qid];
    }
    m.updatedAt = now.toISOString();
    fs.mkdirSync(this.dir, { recursive: true });
    const file = path.join(this.dir, `${id}.json`);
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(m));
    fs.renameSync(`${file}.tmp`, file);
    return m;
  }

  /** The written marks so far, the extra time and the flags of one sheet; starts checking it if needed. */
  review(id: string, b: Bundle, key: AnswerKey | undefined): SheetReview {
    const qs = teacherQuestions(b.paper, key);
    const m = this.read(id);
    const marked = qs.filter((q) => typeof m.marks[q.id] === 'number');
    const cover = safe(() => coverSummary(b));
    const flags: string[] = [];
    if (cover?.focusLost) flags.push(`Left the exam ${leftWindowLine(cover)}`);
    if (cover?.pasteAttempts) flags.push(`Tried to paste ${cover.pasteAttempts} ${cover.pasteAttempts === 1 ? 'time' : 'times'}`);
    this.check(id, b);
    return {
      written: {
        given: marked.reduce((n, q) => n + m.marks[q.id], 0),
        marked: marked.length,
        left: qs.length - marked.length,
        outOf: qs.reduce((n, q) => n + q.marks, 0),
      },
      extraMin: Number(b.header?.compensatoryMin) || 0,
      flags,
    };
  }

  /** Adds the check of each stored sheet ("not changed") to the Results lines, and its flag when it fails. */
  async withChecks<T extends { id: string; flags?: string[]; unchanged?: boolean }>(list: T[]): Promise<T[]> {
    await Promise.all(
      list.map(async (s) => {
        const c = this.checks.get(s.id);
        if (!c) return;
        s.unchanged = await c.ok;
        if (!s.unchanged) s.flags = ['Sheet changed since it was handed in', ...(s.flags ?? [])];
      }),
    );
    return list;
  }

  private check(id: string, b: Bundle) {
    // Any change to the stored file, even one that keeps its final fingerprint, is checked again.
    const hash = crypto.createHash('sha256').update(JSON.stringify(b)).digest('hex');
    if (this.checks.get(id)?.hash === hash) return;
    const ok = verifyBundle(b, this.trustedKeyHex()).then(
      (r) => r.ok,
      () => false,
    );
    this.checks.set(id, { hash, ok });
  }
}

function safe<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

/**
 * GET /submissions/:id/marking: the teacher's marks and comments, with the key and the marking guide
 * of the sheet's exam paper. PUT /submissions/:id/marks/:qid {mark, comment}: one question's mark.
 */
export function teacherMarksRouter(
  marks: MarksStore,
  load: (id: string) => Bundle | null,
  paperOf: (b: Bundle) => { key?: AnswerKey; guide?: Record<string, string> } | undefined,
): Router {
  const r = Router();
  const sheet = (id: string) => {
    const b = SHEET_ID.test(id) ? safe(() => load(id)) : null;
    if (!b?.paper?.questions) throw new MarkError(404, 'No answer sheet with that id.');
    return b;
  };
  const fail = (res: express.Response, e: unknown) => {
    if (e instanceof MarkError) return res.status(e.status).json({ error: e.message });
    throw e;
  };
  r.get('/submissions/:id/marking', (req, res) => {
    try {
      const b = sheet(req.params.id);
      const p = paperOf(b);
      res.json({
        ...marks.read(req.params.id),
        key: p?.key ?? {},
        guide: p?.guide ?? {},
        teacherMarks: teacherQuestions(b.paper, p?.key).map((q) => q.id),
      });
    } catch (e) {
      fail(res, e);
    }
  });
  r.put('/submissions/:id/marks/:qid', express.json(), (req, res) => {
    try {
      const b = sheet(req.params.id);
      res.json(marks.set(req.params.id, b, paperOf(b)?.key, req.params.qid, req.body?.mark, req.body?.comment));
    } catch (e) {
      fail(res, e);
    }
  });
  return r;
}
