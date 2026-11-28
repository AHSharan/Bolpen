import { showChip } from '../state/exam';

// Submission (filled in by phase 2).
export async function submitExam(_opts: { auto: boolean; utteranceId?: string }) {
  showChip('Submitting arrives in the next build.', 'hint');
  return null;
}
