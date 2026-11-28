/** One final speech result (or one typed line), the unit everything is logged by. */
export interface Utterance {
  id: string;
  transcript: string;
  alternatives: string[];
  confidence: number;
  startMs: number;
  endMs: number;
  source: 'voice' | 'typed';
  lang: string;
  audio?: { sha256: string; durationMs: number };
}
