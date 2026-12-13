import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import { MAX_NOTE, ROOM_ENTRY_KINDS, type RoomEntry, type RoomEntryKind } from '../shared/room-log';
import type { CentreStore } from './centre';

// The exam room's log (shared/room-log.ts): GET and POST /centre/exams/:id/log.

export class RoomLogError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export class RoomLog {
  private dir: string;
  constructor(
    dataDir: string,
    private store: Pick<CentreStore, 'exams'>,
  ) {
    this.dir = path.join(dataDir, 'centre', 'room-log');
  }

  private file(examId: string) {
    if (!/^[a-z0-9-]{1,40}$/.test(examId)) throw new RoomLogError(404, 'No exam with that id.');
    return path.join(this.dir, `${examId}.json`);
  }

  list(examId: string): RoomEntry[] {
    try {
      const v = JSON.parse(fs.readFileSync(this.file(examId), 'utf8'));
      return Array.isArray(v) ? v : [];
    } catch (e) {
      if (e instanceof RoomLogError) throw e;
      return [];
    }
  }

  add(examId: string, body: any, now = new Date()): RoomEntry {
    const exam = this.store.exams().find((e) => e.id === examId);
    if (!exam) throw new RoomLogError(404, 'No exam with that id.');
    const studentId = typeof body?.studentId === 'string' ? body.studentId : '';
    if (!exam.studentIds.includes(studentId)) throw new RoomLogError(400, 'That student is not in this exam.');
    const kind = body?.kind as RoomEntryKind;
    if (!ROOM_ENTRY_KINDS.includes(kind)) throw new RoomLogError(400, 'Choose absent, present, an incident or help given.');
    const entry: RoomEntry = { id: crypto.randomBytes(6).toString('hex'), examId, studentId, kind, at: now.toISOString() };
    if (kind === 'incident') {
      const note = typeof body?.note === 'string' ? body.note.trim().replace(/\s+/g, ' ') : '';
      if (!note) throw new RoomLogError(400, 'Say what happened, in a few words.');
      if (note.length > MAX_NOTE) throw new RoomLogError(400, `An incident note is at most ${MAX_NOTE} characters.`);
      entry.note = note;
    }
    const list = [...this.list(examId), entry];
    fs.mkdirSync(this.dir, { recursive: true });
    const file = this.file(examId);
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(list));
    fs.renameSync(`${file}.tmp`, file);
    return entry;
  }
}

export function roomLogRouter(roomLog: RoomLog): Router {
  const r = Router();
  const fail = (res: express.Response, e: unknown) => {
    if (e instanceof RoomLogError) return res.status(e.status).json({ error: e.message });
    throw e;
  };
  r.get('/centre/exams/:id/log', (req, res) => {
    try {
      res.json(roomLog.list(req.params.id));
    } catch (e) {
      fail(res, e);
    }
  });
  r.post('/centre/exams/:id/log', express.json(), (req, res) => {
    try {
      res.status(201).json(roomLog.add(req.params.id, req.body));
    } catch (e) {
      fail(res, e);
    }
  });
  return r;
}
