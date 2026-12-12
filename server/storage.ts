import fs from 'node:fs';
import path from 'node:path';
import type { Bundle } from '../shared/bundle';

export interface SheetSummary {
  id: string;
  candidate: string;
  roll: string;
  paperTitle: string;
  submittedAt: string;
  questions: number;
  /** The exam set by the centre that it was written in (absent for a sample or practice exam). */
  examId?: string;
}

function safe<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

// Plain files, no database: DATA_DIR/submissions/<id>/bundle.json and audio/<sha256>.wav
export class Storage {
  private root: string;
  constructor(dataDir: string) {
    this.root = path.join(dataDir, 'submissions');
    fs.mkdirSync(this.root, { recursive: true });
  }

  private dir(id: string) {
    if (!/^[a-z0-9-]{6,40}$/.test(id)) throw new Error('bad id');
    return path.join(this.root, id);
  }

  save(id: string, bundle: Bundle, audio: Record<string, Buffer>) {
    const dir = this.dir(id);
    fs.mkdirSync(path.join(dir, 'audio'), { recursive: true });
    for (const [sha, buf] of Object.entries(audio)) fs.writeFileSync(path.join(dir, 'audio', `${sha}.wav`), buf);
    fs.writeFileSync(path.join(dir, 'bundle.json'), JSON.stringify(bundle));
  }

  load(id: string): Bundle | null {
    try {
      return JSON.parse(fs.readFileSync(path.join(this.dir(id), 'bundle.json'), 'utf8'));
    } catch {
      return null;
    }
  }

  audioPath(id: string, sha: string): string | null {
    if (!/^[0-9a-f]{64}$/.test(sha)) return null;
    const p = path.join(this.dir(id), 'audio', `${sha}.wav`);
    return fs.existsSync(p) ? p : null;
  }

  /** A line for each stored answer sheet, newest first. */
  list(): SheetSummary[] {
    const out: SheetSummary[] = [];
    for (const id of fs.readdirSync(this.root)) {
      const b = safe(() => this.load(id));
      if (!b?.submission) continue;
      const examId = b.events?.find((e) => e.type === 'session_start')?.data?.centreExam;
      out.push({
        id,
        candidate: b.header.candidate.name,
        roll: b.header.candidate.roll,
        paperTitle: b.header.paperTitle,
        submittedAt: b.submission.submittedAt,
        questions: b.paper?.questions?.length ?? 0,
        ...(typeof examId === 'string' && examId ? { examId } : {}),
      });
    }
    return out.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

  /** Finds an earlier submission of the same session (a retried upload). */
  findByFinalHash(finalHash: string): string | null {
    for (const id of fs.readdirSync(this.root)) {
      const b = this.load(id);
      if (b?.finalHash === finalHash) return id;
    }
    return null;
  }
}
