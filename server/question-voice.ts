import express, { Router, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { Lang } from '../shared/langs';
import { parsePaper } from '../web/src/paper/parse';
import { questionVoiceText, VOICE_KEY, voiceKey } from '../web/src/paper/voice-key';
import { CentreError, type CentreStore } from './centre';

// Question voices made with ElevenLabs, before the exam: when a paper is saved, or when the
// teacher presses "Make voice", each question's spoken words are sent once and the MP3 is kept in
// DATA_DIR/question-audio/, named after the words (see voice-key.ts). The exam only ever fetches
// these files from this server and plays them; without one it reads with Piper as before.
// ElevenLabs is never called during an exam, and with no ELEVENLABS_API_KEY nothing here runs.

export const ELEVEN_TTS = 'https://api.elevenlabs.io/v1/text-to-speech';
/** The model that reads all six of Bolpen's languages (English, Hindi, Marathi, Telugu, Gujarati, Kannada). */
export const DEFAULT_MODEL = 'eleven_v4';
/** A stock ElevenLabs voice (the one in ElevenLabs' own examples). */
export const DEFAULT_VOICE = 'JBFqnCBsd6RMkjVDRZzb';
/** Clear speech at a small size. */
const FORMAT = 'mp3_44100_64';
/** Characters sent to ElevenLabs in a day, for everyone together, so a public demo cannot run up the bill. */
export const DEFAULT_DAILY_CHARS = 60_000;

export interface VoiceOptions {
  key?: string;
  model?: string;
  voiceId?: string;
  dailyChars?: number;
  /** "false": saving a paper does not make its voice. */
  onSave?: string;
  fetch?: typeof fetch;
  now?: () => Date;
}

export class VoiceError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** One question's voice from ElevenLabs, as MP3 bytes. The key goes only in the request's header. */
export async function elevenSpeech(
  text: string,
  lang: Lang,
  o: Required<Pick<VoiceOptions, 'key' | 'model' | 'voiceId'>> & Pick<VoiceOptions, 'fetch'>,
): Promise<Buffer> {
  const url = `${ELEVEN_TTS}/${encodeURIComponent(o.voiceId)}?output_format=${FORMAT}`;
  // Multilingual v2 takes no language code; the newer models are told the language.
  const body = { text, model_id: o.model, ...(o.model.startsWith('eleven_multilingual') ? {} : { language_code: lang }) };
  let res: globalThis.Response;
  try {
    res = await (o.fetch ?? fetch)(url, {
      method: 'POST',
      headers: { 'xi-api-key': o.key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new VoiceError(502, 'ElevenLabs could not be reached.');
  }
  if (!res.ok) {
    let detail = '';
    try {
      const j = (await res.json()) as { detail?: { message?: string } | string };
      detail = typeof j.detail === 'string' ? j.detail : (j.detail?.message ?? '');
    } catch {
      /* no detail */
    }
    const why =
      res.status === 401
        ? 'The ElevenLabs key was not accepted.'
        : res.status === 429
          ? 'ElevenLabs is busy or the account is out of credit.'
          : `ElevenLabs said ${res.status}.`;
    throw new VoiceError(res.status, detail ? `${why} ${detail.slice(0, 160)}` : why);
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length < 100) throw new VoiceError(502, 'ElevenLabs sent back no sound.');
  return bytes;
}

export interface PaperVoice {
  questions: number;
  /** Questions whose voice is made. */
  voiced: number;
  /** This server has an ElevenLabs key. */
  canMake: boolean;
}

export interface MadeVoice extends PaperVoice {
  made: number;
  failed: number;
  error?: string;
}

export class QuestionVoices {
  readonly dir: string;
  private readonly key: string;
  private readonly model: string;
  private readonly voiceId: string;
  private readonly dailyChars: number;
  private spent = { day: '', chars: 0 };
  private running = new Map<string, Promise<MadeVoice>>();

  constructor(
    dataDir: string,
    private readonly store: CentreStore,
    private readonly o: VoiceOptions = {},
  ) {
    this.dir = path.join(dataDir, 'question-audio');
    this.key = (o.key ?? process.env.ELEVENLABS_API_KEY ?? '').trim();
    this.model = o.model ?? process.env.ELEVENLABS_MODEL?.trim() ?? DEFAULT_MODEL;
    this.voiceId = o.voiceId ?? process.env.ELEVENLABS_VOICE_ID?.trim() ?? DEFAULT_VOICE;
    this.dailyChars = o.dailyChars ?? (Number(process.env.ELEVENLABS_DAILY_CHARS) || DEFAULT_DAILY_CHARS);
  }

  get canMake(): boolean {
    return !!this.key;
  }

  /** Saving a paper makes its voice (ELEVENLABS_ON_SAVE=false leaves it to the button). */
  get onSave(): boolean {
    return (this.o.onSave ?? process.env.ELEVENLABS_ON_SAVE?.trim().toLowerCase()) !== 'false';
  }

  file(key: string): string {
    return path.join(this.dir, `${key}.mp3`);
  }

  has(key: string): boolean {
    return VOICE_KEY.test(key) && fs.existsSync(this.file(key));
  }

  /** Each question's spoken words, language and file name. */
  private async lines(paperId: string) {
    const paper = this.store.paper(paperId);
    if (!paper) throw new CentreError(404, 'No paper with that id.');
    return Promise.all(
      parsePaper(paper.source).paper.questions.map(async (q) => {
        const { text, lang } = questionVoiceText(q);
        return { text, lang, key: await voiceKey(text, lang) };
      }),
    );
  }

  async status(paperId: string): Promise<PaperVoice> {
    const lines = await this.lines(paperId);
    return { questions: lines.length, voiced: lines.filter((l) => this.has(l.key)).length, canMake: this.canMake };
  }

  /** Makes the voice of every question that has none yet. One paper at a time is made once. */
  make(paperId: string): Promise<MadeVoice> {
    const going = this.running.get(paperId);
    if (going) return going;
    const p = this.makeNow(paperId).finally(() => this.running.delete(paperId));
    this.running.set(paperId, p);
    return p;
  }

  private async makeNow(paperId: string): Promise<MadeVoice> {
    if (!this.canMake) throw new CentreError(503, 'This server has no ElevenLabs key, so questions are read with the voices on the laptop.');
    const lines = await this.lines(paperId);
    // Never while the paper is being sat: the exam reads with what is there.
    if (this.store.exams().some((e) => e.paperId === paperId && e.status === 'live')) {
      throw new CentreError(409, 'An exam with this paper is running. Make its voice before or after the exam.');
    }
    let made = 0;
    let failed = 0;
    let error: string | undefined;
    for (const l of lines) {
      if (this.has(l.key)) continue;
      if (!this.spend(l.text.length)) {
        failed++;
        error ??= 'Today’s ElevenLabs allowance on this server is used up. Try again tomorrow.';
        continue;
      }
      try {
        const mp3 = await elevenSpeech(l.text, l.lang, { key: this.key, model: this.model, voiceId: this.voiceId, fetch: this.o.fetch });
        fs.mkdirSync(this.dir, { recursive: true });
        // Written whole, then renamed: a half-written file is never served.
        const tmp = `${this.file(l.key)}.tmp`;
        fs.writeFileSync(tmp, mp3);
        fs.renameSync(tmp, this.file(l.key));
        made++;
      } catch (e) {
        failed++;
        error ??= e instanceof VoiceError ? e.message : 'The voice could not be saved.';
        // A refused key or no credit fails every question the same way: stop asking.
        if (e instanceof VoiceError && (e.status === 401 || e.status === 429)) break;
      }
    }
    const voiced = lines.filter((l) => this.has(l.key)).length;
    failed = lines.length - voiced;
    return { questions: lines.length, voiced, canMake: true, made, failed, ...(failed && error ? { error } : {}) };
  }

  /** Counts characters against today's allowance; false when it would go over. */
  private spend(chars: number): boolean {
    const day = (this.o.now?.() ?? new Date()).toISOString().slice(0, 10);
    if (this.spent.day !== day) this.spent = { day, chars: 0 };
    if (this.spent.chars + chars > this.dailyChars) return false;
    this.spent.chars += chars;
    return true;
  }
}

/**
 *   GET  /question-audio/:key.mp3        a made voice (cached for a year: the name changes with the words)
 *   POST /question-audio/have {keys}     which of these are made
 *   GET  /centre/papers/:id/voice        how many of a paper's questions have a voice
 *   POST /centre/papers/:id/voice        make the missing ones
 * and, after a paper is saved, its voice is made in the background.
 */
export function questionVoiceRouter(voices: QuestionVoices, log: (msg: string) => void = console.warn): Router {
  const r = Router();
  const fail = (res: Response, e: unknown) => {
    if (e instanceof CentreError) res.status(e.status).json({ error: e.message });
    else {
      console.error(e);
      res.status(500).json({ error: 'Something went wrong making the voice.' });
    }
  };

  r.get('/question-audio/:file', (req, res) => {
    const key = /^([0-9a-f]{64})\.mp3$/.exec(req.params.file)?.[1];
    if (!key || !voices.has(key)) return res.status(404).json({ error: 'No voice made for this.' });
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.type('audio/mpeg');
    res.sendFile(voices.file(key));
  });

  r.post('/question-audio/have', express.json({ limit: '64kb' }), (req, res) => {
    const keys = Array.isArray(req.body?.keys) ? (req.body.keys as unknown[]).filter((k): k is string => typeof k === 'string').slice(0, 500) : [];
    res.json({ have: keys.filter((k) => voices.has(k)) });
  });

  r.get('/centre/papers/:id/voice', (req, res) => {
    voices.status(req.params.id).then(
      (s) => res.json(s),
      (e) => fail(res, e),
    );
  });

  r.post('/centre/papers/:id/voice', (req, res) => {
    voices.make(req.params.id).then(
      (m) => res.json(m),
      (e) => fail(res, e),
    );
  });

  // A paper just saved: its voice is made in the background (the teacher does not wait for it).
  r.post('/centre/papers', (_req: Request, res: Response, next) => {
    if (voices.canMake && voices.onSave) {
      const send = res.json.bind(res);
      res.json = (body: unknown) => {
        const id = res.statusCode === 201 && body && typeof body === 'object' ? (body as { id?: unknown }).id : undefined;
        if (typeof id === 'string') {
          setTimeout(() => {
            voices.make(id).then(
              (m) => m.error && log(`Voice for paper ${id}: ${m.error}`),
              (e: unknown) => log(`Voice for paper ${id}: ${(e as Error).message}`),
            );
          }, 0);
        }
        return send(body);
      };
    }
    next();
  });

  return r;
}
