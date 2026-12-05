import { navigate } from '../../router';
import { AppHeader } from '../components/AppHeader';
import { Icon } from '../components/Icon';

/** The teacher's space: make a paper, start an exam, check answer sheets. */
export function TeacherHome() {
  return (
    <main class="screen teacher-home">
      <AppHeader space="teacher" />
      <div class="space-head">
        <div>
          <h1>Papers and exams</h1>
          <p class="muted">Make a question paper from photos or by typing, set each student's allowances, and start the exam on this computer.</p>
        </div>
      </div>
      <div class="role-grid">
        <button class="card role-card" onClick={() => navigate('/setup')} data-testid="teacher-setup">
          <span class="role-title">Make a paper and start an exam</span>
          <span class="muted">Upload photos of the paper and cut out each question, or type it. Then choose the time and allowances.</span>
          <Icon name="arrow" />
        </button>
        <button class="card role-card" onClick={() => navigate('/verify')} data-testid="teacher-verify">
          <span class="role-title">Check an answer sheet</span>
          <span class="muted">Open a submitted sheet, play any sentence in the student's own voice, and verify that nothing was changed.</span>
          <Icon name="arrow" />
        </button>
      </div>
    </main>
  );
}
