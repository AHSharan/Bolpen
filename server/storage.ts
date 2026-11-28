import fs from 'node:fs';
import path from 'node:path';
import type { Bundle } from '../shared/bundle';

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

  /** Finds an earlier submission of the same session (a retried upload). */
  findByFinalHash(finalHash: string): string | null {
    for (const id of fs.readdirSync(this.root)) {
      const b = this.load(id);
      if (b?.finalHash === finalHash) return id;
    }
    return null;
  }
}
