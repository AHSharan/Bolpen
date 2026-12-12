import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../router';
import { accounts } from '../../state/account';
import { leaveExam, openExam, type OpenExam } from '../../state/open-exam';
import { navConfirm, type NavCommand } from '../../state/voice-nav';

/** The exam open on this computer (undefined while it is looked up), and closing it. */
export function useOpenExam(examId?: string) {
  const [open, setOpen] = useState<OpenExam | null | undefined>(undefined);
  const me = accounts.value.student;
  const refresh = () => openExam(examId).then(setOpen);
  useEffect(() => {
    void refresh();
  }, [examId, me?.studentId, me?.name]);
  const leave = async () => {
    await leaveExam();
    await refresh();
  };
  return { open, leave };
}

/** The notice's buttons, by voice: "continue your exam", and "leave the exam", which asks first. */
export function openExamCommands(open: OpenExam | null | undefined, leave: () => Promise<void>): NavCommand[] {
  if (!open) return [];
  return [
    ...(open.mine ? [{ say: ['continue your exam', 'continue my exam', 'continue the exam'], hint: 'Continue your exam', run: () => navigate('/exam') }] : []),
    ...(open.canLeave
      ? [
          {
            say: ['leave', 'leave the exam', 'leave exam', 'leave this exam', 'close it', 'close the exam', 'close the practice exam'],
            hint: 'Leave the exam',
            run: () => {
              const text = `${open.ask} Say "yes leave" or "no".`;
              navConfirm.value = { text, yesWords: ['yes leave', 'leave', 'leave it'], yes: leave };
              return text;
            },
          },
        ]
      : []),
  ];
}

/** An exam is open on this computer: whose it is, why it is still here, and what can be done. */
export function OpenExamNotice({ open, leave, continueId = 'continue-exam-link' }: { open: OpenExam; leave: () => Promise<void>; continueId?: string }) {
  const [busy, setBusy] = useState(false);
  const signedIn = !!accounts.value.student;
  return (
    <div class="notice warn row" role="status" style={{ flex: '1 1 100%' }} data-testid="exam-running" data-mine={open.mine}>
      <span style={{ flex: '1 1 260px' }}>
        <b>{open.heading}</b> {open.reason}
      </span>
      {open.canLeave && (
        <button
          class="btn"
          disabled={busy}
          onClick={async () => {
            if (!confirm(open.ask)) return;
            setBusy(true);
            await leave();
            setBusy(false);
          }}
          data-testid="leave-exam"
        >
          Leave
        </button>
      )}
      {open.mine && (
        <button class="btn primary" disabled={busy} onClick={() => navigate('/exam')} data-testid={continueId}>
          {signedIn || open.practice ? 'Continue your exam' : `Continue as ${open.name}`}
        </button>
      )}
    </div>
  );
}
