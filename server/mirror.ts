import fs from 'node:fs';
import path from 'node:path';

// Keeps DATA_DIR safe in a Postgres database, for hosts whose disk is wiped on every restart
// (the free Render plan). Bolpen still reads and writes plain files; every file it writes is
// copied to the database a moment later, and on start-up the files are restored from it first.
// Without DATABASE_URL nothing here runs and nothing changes.

export interface Db {
  query(sql: string, params?: unknown[]): Promise<{ rows: { path: string; content: Buffer }[] }>;
}

const TABLE = 'bolpen_files';
// Temporary files from atomic writes are never copied.
const SKIP = /\.tmp$|[\\/]\.|~$/;

/** "centre/exams.json": a file's place inside DATA_DIR, with forward slashes. */
export function relPath(dataDir: string, file: string): string | null {
  const rel = path.relative(dataDir, file);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || SKIP.test(rel)) return null;
  return rel.split(path.sep).join('/');
}

export async function ensureTable(db: Db) {
  await db.query(`CREATE TABLE IF NOT EXISTS ${TABLE} (path text PRIMARY KEY, content bytea NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`);
}

/** Writes every saved file back into DATA_DIR. Returns how many. */
export async function restore(db: Db, dataDir: string): Promise<number> {
  await ensureTable(db);
  const { rows } = await db.query(`SELECT path, content FROM ${TABLE}`);
  for (const r of rows) {
    const target = path.resolve(dataDir, ...r.path.split('/'));
    if (relPath(dataDir, target) !== r.path) continue; // never outside DATA_DIR
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, r.content);
  }
  return rows.length;
}

/** Copies one file to the database, or forgets it when it is gone. */
export async function saveFile(db: Db, dataDir: string, file: string) {
  const rel = relPath(dataDir, file);
  if (!rel) return;
  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    await db.query(`INSERT INTO ${TABLE} (path, content, updated_at) VALUES ($1, $2, now()) ON CONFLICT (path) DO UPDATE SET content = EXCLUDED.content, updated_at = now()`, [rel, fs.readFileSync(file)]);
  } else if (!fs.existsSync(file)) {
    await db.query(`DELETE FROM ${TABLE} WHERE path = $1`, [rel]);
  }
}

function allFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? allFiles(p) : e.isFile() ? [p] : [];
  });
}

/** Copies every file now (after start-up, and as a safety net every minute). */
export async function saveAll(db: Db, dataDir: string) {
  for (const f of allFiles(dataDir)) await saveFile(db, dataDir, f);
}

/**
 * Watches DATA_DIR and copies each changed file half a second after the last change to it;
 * a full copy runs every minute and when the host stops the server.
 */
export function watch(db: Db, dataDir: string, log: (msg: string) => void = console.warn): () => void {
  const pending = new Map<string, NodeJS.Timeout>();
  const save = (file: string) =>
    saveFile(db, dataDir, file).catch((e: unknown) => log(`Could not save ${relPath(dataDir, file)} to the database: ${(e as Error).message}`));
  const watcher = fs.watch(dataDir, { recursive: true }, (_event, name) => {
    if (!name) return;
    const file = path.join(dataDir, name.toString());
    if (!relPath(dataDir, file)) return;
    clearTimeout(pending.get(file));
    pending.set(
      file,
      setTimeout(() => {
        pending.delete(file);
        void save(file);
      }, 500),
    );
  });
  const every = setInterval(() => void saveAll(db, dataDir).catch(() => {}), 60_000);
  const flush = () => void saveAll(db, dataDir).catch(() => {});
  process.once('SIGTERM', flush);
  return () => {
    watcher.close();
    clearInterval(every);
    for (const t of pending.values()) clearTimeout(t);
  };
}

/** Connects to DATABASE_URL (TLS for Render's external addresses), or returns null without one. */
export async function connect(url: string | undefined): Promise<(Db & { end(): Promise<void> }) | null> {
  if (!url) return null;
  const { default: pg } = await import('pg');
  const host = new URL(url).hostname;
  const pool = new pg.Pool({ connectionString: url, max: 3, ssl: host.includes('.') ? { rejectUnauthorized: false } : undefined });
  return pool as unknown as Db & { end(): Promise<void> };
}
