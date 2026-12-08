import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { relPath, restore, saveAll, saveFile, type Db } from '../server/mirror';

// DATA_DIR kept in a database: a fake Postgres that understands the four statements mirror.ts uses.
function fakeDb() {
  const rows = new Map<string, Buffer>();
  const db: Db = {
    async query(sql: string, params: unknown[] = []) {
      if (sql.startsWith('CREATE TABLE')) return { rows: [] };
      if (sql.startsWith('SELECT')) return { rows: [...rows].map(([p, content]) => ({ path: p, content })) };
      if (sql.startsWith('INSERT')) rows.set(params[0] as string, params[1] as Buffer);
      if (sql.startsWith('DELETE')) rows.delete(params[0] as string);
      return { rows: [] };
    },
  };
  return { db, rows };
}

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-mirror-'));

describe('keeping DATA_DIR in a database', () => {
  it('copies files in, then restores them into an empty disk', async () => {
    const { db, rows } = fakeDb();
    const a = tempDir();
    fs.mkdirSync(path.join(a, 'centre'), { recursive: true });
    fs.writeFileSync(path.join(a, 'centre', 'exams.json'), '[{"id":"e1"}]');
    fs.mkdirSync(path.join(a, 'keys'), { recursive: true });
    fs.writeFileSync(path.join(a, 'keys', 'centre.pem'), 'KEY');
    fs.writeFileSync(path.join(a, 'centre', 'exams.json.123.tmp'), 'half-written');
    await saveAll(db, a);
    expect([...rows.keys()].sort()).toEqual(['centre/exams.json', 'keys/centre.pem']);

    // A fresh host: nothing on disk until it is restored.
    const b = tempDir();
    expect(await restore(db, b)).toBe(2);
    expect(fs.readFileSync(path.join(b, 'centre', 'exams.json'), 'utf8')).toBe('[{"id":"e1"}]');
    expect(fs.readFileSync(path.join(b, 'keys', 'centre.pem'), 'utf8')).toBe('KEY');
  });

  it('a deleted file is forgotten; nothing outside DATA_DIR is ever written', async () => {
    const { db, rows } = fakeDb();
    const a = tempDir();
    const f = path.join(a, 'centre', 'papers.json');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, '[]');
    await saveFile(db, a, f);
    fs.rmSync(f);
    await saveFile(db, a, f);
    expect(rows.size).toBe(0);

    rows.set('../outside.txt', Buffer.from('no'));
    const b = tempDir();
    await restore(db, b);
    expect(fs.existsSync(path.join(b, '..', 'outside.txt'))).toBe(false);
    expect(relPath(a, path.join(a, '..', 'x'))).toBeNull();
  });
});
