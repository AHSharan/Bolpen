import crypto from 'node:crypto';
import express, { Router } from 'express';
import path from 'node:path';
import { BUNDLE_FORMAT, Bundle, keyFingerprint, signedPayload, verifyBundle } from '../shared/bundle';
import { describeChange, diffValues } from '../shared/diff';
import { sha256Hex } from '../shared/hash';
import type { Config } from './config';
import { markSheet } from '../shared/marks';
import { MarksStore, teacherMarksRouter } from './teacher-marks';
import { centreRouter, CentreStore } from './centre';
import { loadOrCreateCentreKey } from './keys';
import { Storage } from './storage';
import { hasElevenKey, speechRouter } from './speech';
import { QuestionVoices, questionVoiceRouter } from './question-voice';
import { RoomLog, roomLogRouter } from './room-log';

export async function apiRouter(config: Config): Promise<Router> {
  const key = loadOrCreateCentreKey(config.dataDir);
  const fingerprint = await keyFingerprint(key.publicKeyHex);
  const storage = new Storage(config.dataDir);
  const centre = new CentreStore(config.dataDir);
  // Marks a sheet from the answer key of its exam's paper.
  const marksFor = (b: Bundle, examId: string | undefined) => {
    if (!examId) return undefined;
    const exam = centre.exams().find((e) => e.id === examId);
    const key = exam && centre.paper(exam.paperId)?.key;
    if (!key || !b.paper?.questions) return undefined;
    return markSheet(b.paper, b.answers ?? {}, key);
  };
  const r = Router();
  r.use(express.json({ limit: `${config.maxUploadMb}mb` }));

  // The teacher's marks for written answers, and the checks and flags Results shows (teacher-marks.ts).
  const examPaper = (examId: unknown) => {
    const exam = typeof examId === 'string' ? centre.exams().find((e) => e.id === examId) : undefined;
    return exam ? centre.paper(exam.paperId) : undefined;
  };
  const teacherMarks = new MarksStore(config.dataDir, () => key.publicKeyHex);
  r.use(
    teacherMarksRouter(
      teacherMarks,
      (id) => storage.load(id),
      (b) => examPaper(b.events?.find((e) => e.type === 'session_start')?.data?.centreExam),
    ),
  );

  r.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  r.get('/config', (_req, res) => {
    res.json({ demoMode: config.demoMode, centreName: config.centreName, ...(config.centreCode ? { centreCode: config.centreCode } : {}), appVersion: config.appVersion, elevenLabs: hasElevenKey() });
  });

  // ElevenLabs speech, when this server has a key (see speech.ts).
  r.use('/speech', speechRouter());

  r.get('/centre-key', (_req, res) => {
    res.json({ algorithm: 'Ed25519', publicKeyHex: key.publicKeyHex, fingerprint, centreName: config.centreName });
  });

  // Receives { bundle, audio: { sha256: base64 wav } }, checks everything, signs it.
  r.post('/submissions', async (req, res) => {
    const bundle = req.body?.bundle as Bundle | undefined;
    const audioIn = (req.body?.audio ?? {}) as Record<string, string>;
    if (!isBundle(bundle)) return res.status(400).json({ error: 'Not a Bolpen bundle.' });
    if (
      !audioIn ||
      typeof audioIn !== 'object' ||
      Array.isArray(audioIn) ||
      Object.entries(audioIn).some(([k, v]) => !/^[0-9a-f]{64}$/.test(k) || typeof v !== 'string')
    )
      return res.status(400).json({ error: 'The voice recordings are not readable.' });
    delete bundle.submission;

    const report = await verifyBundle(bundle).catch(() => null);
    if (!report) return res.status(400).json({ error: 'The answer record is not readable.' });
    if (!report.chain.ok || !report.paperOk || !report.answersOk || !report.finalHashOk) {
      return res.status(400).json({ error: 'The answer record did not verify.', problems: report.problems });
    }

    // Each audio clip must match the fingerprint logged for it.
    const audio: Record<string, Buffer> = {};
    for (const [sha, b64] of Object.entries(audioIn)) {
      const buf = Buffer.from(b64, 'base64');
      if ((await sha256Hex(new Uint8Array(buf))) !== sha)
        return res.status(400).json({ error: `Audio clip ${sha.slice(0, 8)} does not match its fingerprint.` });
      audio[sha] = buf;
    }

    const existing = storage.findByFinalHash(bundle.finalHash);
    if (existing) {
      const stored = storage.load(existing)!;
      return res.json({ id: existing, ...stored.submission, finalHash: stored.finalHash });
    }

    const id = crypto.randomBytes(6).toString('hex');
    const submittedAt = new Date().toISOString();
    const payload = signedPayload({ submissionId: id, finalHash: bundle.finalHash, chainHead: bundle.events[0].prevHash, submittedAt });
    const signature = key.sign(payload);
    bundle.submission = { id, submittedAt, signature, centreKey: key.publicKeyHex, centreName: config.centreName };
    storage.save(id, bundle, audio);
    res.json({ ...bundle.submission, finalHash: bundle.finalHash });
  });

  // The answer sheets the centre holds, newest first (teachers' results; a student's own sheets with ?roll=).
  r.get('/submissions', async (req, res) => {
    const roll = typeof req.query.roll === 'string' ? req.query.roll.trim().toLowerCase() : '';
    const review = roll ? undefined : (b: Bundle, id: string, examId: string | undefined) => teacherMarks.review(id, b, examPaper(examId)?.key);
    res.json(await teacherMarks.withChecks(storage.list(marksFor, review).filter((s) => !roll || s.roll.toLowerCase() === roll)));
  });

  r.get('/submissions/:id', (req, res) => {
    let bundle: Bundle | null = null;
    try {
      bundle = storage.load(req.params.id);
    } catch {
      /* bad id */
    }
    if (!bundle) return res.status(404).json({ error: 'No answer sheet with that id.' });
    res.json(bundle);
  });

  r.get('/submissions/:id/audio/:sha', (req, res) => {
    let p: string | null = null;
    try {
      p = storage.audioPath(req.params.id, req.params.sha);
    } catch {
      /* bad id */
    }
    if (!p) return res.status(404).json({ error: 'No audio for that sentence.' });
    // `root` keeps the dot-file check inside the data folder, so it also works under a folder like ~/.projects.
    res.type('audio/wav').sendFile(path.basename(p), { root: path.dirname(p) });
  });

  // Verifies an uploaded bundle against the centre key and, if we hold the original, shows what changed.
  r.post('/verify', async (req, res) => {
    const bundle = (req.body?.bundle ?? req.body) as Bundle;
    if (!isBundle(bundle)) return res.status(400).json({ error: 'Not a Bolpen bundle.' });
    const report = await verifyBundle(bundle, key.publicKeyHex).catch(() => null);
    if (!report) return res.status(400).json({ error: 'The answer record is not readable.' });
    let changes: string[] = [];
    const id = bundle.submission?.id;
    const original = id ? safeLoad(storage, id) : null;
    if (original && !report.ok) {
      const seq = report.chain.firstBrokenSeq;
      const before = seq !== undefined ? original.events[seq] : original.answers;
      const after = seq !== undefined ? bundle.events[seq] : bundle.answers;
      changes = diffValues(before, after).map(describeChange);
    }
    res.json({ report, changes, storedCopy: !!original });
  });

  // Question voices made with ElevenLabs before the exam, when this server has a key (see question-voice.ts).
  r.use(questionVoiceRouter(new QuestionVoices(config.dataDir, centre)));
  // The exam room's log from the live board: absent, incidents, help given (room-log.ts).
  r.use(roomLogRouter(new RoomLog(config.dataDir, centre)));

  // Students, papers, exams and the live board.
  r.use('/centre', centreRouter(config, centre));

  r.use((_req, res) => {
    res.status(404).json({ error: 'not found' });
  });
  return r;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The shape of a Bolpen record, checked before anything in it is read. */
function isBundle(b: unknown): b is Bundle {
  if (!isObject(b) || b.format !== BUNDLE_FORMAT) return false;
  if (!isObject(b.header) || !isObject(b.paper) || !Array.isArray(b.paper.questions) || !isObject(b.answers)) return false;
  if (!Array.isArray(b.events) || !b.events.length || !b.events.every(isObject)) return false;
  return typeof b.finalHash === 'string' && (b.audioIndex === undefined || Array.isArray(b.audioIndex));
}

function safeLoad(storage: Storage, id: string): Bundle | null {
  try {
    return storage.load(id);
  } catch {
    return null;
  }
}
