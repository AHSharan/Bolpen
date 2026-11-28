/** One final speech result (or one typed line), the unit everything is logged by. */
export interface Utterance {
  id: string;
  transcript: string;
  alternatives: string[];
  confidence: number;
  startMs: number;
  endMs: number;
  source: 'voice' | 'typed';
  /** Typed by the guided demo's "Show me" button, not by a person. */
  via?: 'guide';
  lang: string;
  audio?: { sha256: string; durationMs: number };
}
