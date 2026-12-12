import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compressAssets } from './compress';
import { config } from './config';
import { connect, restore, saveAll, watch } from './mirror';
import { apiRouter } from './routes';

/** The reason a database step failed, even when the error has no message (a refused connection). */
const why = (e: unknown) => (e as Error)?.message || (e as { code?: string })?.code || (e as AggregateError)?.errors?.[0]?.message || String(e);

const here = path.dirname(fileURLToPath(import.meta.url));
// The bundled server lives in dist/server; the built web app in dist/web.
const webDir = path.resolve(here, '../web');

export async function createApp() {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', await apiRouter(config));

  // Scripts and styles compressed (everything else as it is, below).
  app.use(compressAssets(webDir));
  app.use(
    express.static(webDir, {
      index: false,
      setHeaders(res, file) {
        // Hashed assets can be cached for a long time; index.html must not be.
        if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        // The offline worker: always checked for a newer build, and in charge of the whole site.
        else if (path.basename(file) === 'sw.js') {
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Service-Worker-Allowed', '/');
        }
      },
    }),
  );

  // Every other path is a screen of the single-page app.
  app.use((req, res) => {
    if (req.method !== 'GET') return res.status(404).json({ error: 'not found' });
    const index = path.join(webDir, 'index.html');
    if (!fs.existsSync(index)) return res.status(503).send('Bolpen web app is not built. Run "npm run build".');
    res.setHeader('Cache-Control', 'no-cache');
    // `root` keeps the dot-file check relative to dist/web, so the app also works
    // when the project itself lives under a folder like ~/.projects.
    res.sendFile('index.html', { root: webDir });
  });
  return app;
}

// On hosts that wipe the disk on restart, DATABASE_URL keeps DATA_DIR in Postgres (see mirror.ts).
// The address is read here only, never put in the config, so no route can show it.
const db = await connect(process.env.DATABASE_URL).catch((e: unknown) => {
  console.warn(`Could not connect to the database, so files stay on this disk only: ${why(e)}`);
  return null;
});
let mirrored = false;
if (db) {
  try {
    fs.mkdirSync(config.dataDir, { recursive: true });
    console.log(`Restored ${await restore(db, config.dataDir)} files from the database`);
    mirrored = true;
  } catch (e) {
    console.warn(`Could not restore from the database, so files stay on this disk only: ${why(e)}`);
  }
}

const app = await createApp();
app.listen(config.port, '0.0.0.0', () => {
  console.log(`Bolpen listening on http://localhost:${config.port} (data: ${config.dataDir}, demo: ${config.demoMode}${mirrored ? ', kept in the database' : ''})`);
});
if (db && mirrored) {
  await saveAll(db, config.dataDir).catch((e: unknown) => console.warn(`Could not copy files to the database: ${why(e)}`));
  watch(db, config.dataDir);
}
