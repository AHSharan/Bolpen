import { useEffect, useState } from 'preact/hooks';
import { accessSummary } from '@shared/access';
import type { CentrePaper } from '@shared/centre';
import { LANGS } from '@shared/langs';
import { centreApi } from '../../../api';
import { parsePaper } from '../../../paper/parse';
import { withImages } from '../../../state/setup';
import { navigate } from '../../../router';
import { keepList, keptList, questionLine, savedFlash } from '../../../state/teacher';
import { useVoiceNav } from '../../../state/voice-nav';
import { Icon } from '../../components/Icon';
import { paperTitleLang } from '../../i18n';
import { Empty, PageHead, SpaceShell, spaceCommands } from '../../components/SpaceShell';
import { problem, useLoad } from '../../useLoad';
import './teacher.css';
import { TodayStrip } from './TodayStrip';
import { PaperVoice } from './PaperVoice';

/** What a paper holds, in one line: questions, marks and languages; and the questions whose picture has no description. */
export function paperFacts(p: CentrePaper): { questions: number; marks: number; langs: string; pictures: number; undescribed: number[] } {
  const paper = withImages(parsePaper(p.source).paper, p.images);
  const langs = [...new Set(paper.questions.map((q) => q.lang))].map((l) => LANGS[l].name).join(', ');
  const undescribed = paper.questions.filter((q) => q.image && !q.describe && !q.describeMore).map((q) => q.number);
  return {
    questions: paper.questions.length,
    marks: paper.questions.reduce((n, q) => n + q.marks, 0),
    langs,
    pictures: Object.keys(p.images ?? {}).length,
    undescribed,
  };
}

/** The teacher's home: the question papers, ready to set as exams. */
export function Papers() {
  // The last list stays on screen while the new one loads, so a saved paper never seems to vanish.
  const papers = useLoad(() => centreApi.papers(), [], 0, keptList('paper'));
  const [msg, setMsg] = useState<string | null>(null);
  const list = [...(papers.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (papers.data) keepList('paper', papers.data);
  const flash = savedFlash.value?.kind === 'paper' ? savedFlash.value : null;
  useSavedFlash(flash?.id);

  async function remove(p: CentrePaper) {
    if (!confirm(`Delete the paper "${p.title}"? This cannot be undone.`)) return;
    try {
      await centreApi.deletePaper(p.id);
      setMsg(null);
      papers.reload();
    } catch (e) {
      setMsg(problem(e));
    }
  }

  useVoiceNav(
    [
      {
        say: ['new paper', 'make a paper', 'make a new paper', 'add a paper', 'create a paper'],
        hint: 'New paper',
        run: () => navigate('/teacher/papers/new'),
      },
      { say: ['set an exam', 'set exam', 'new exam'], hint: 'Set an exam', run: () => navigate('/teacher/exams/new') },
      ...spaceCommands('teacher'),
    ],
    [],
  );

  return (
    <SpaceShell role="teacher">
      <PageHead title="Papers">
        <button class="btn primary" onClick={() => navigate('/teacher/papers/new')} data-testid="new-paper">
          <Icon name="plus" /> New paper
        </button>
      </PageHead>
      <TodayStrip />
      {(papers.error || msg) && (
        <p class="notice error" role="alert">
          {msg ?? papers.error}
        </p>
      )}
      {flash && (
        <p class="notice ok saved-toast" role="status" data-testid="saved-toast">
          <Icon name="check" /> {flash.text}
        </p>
      )}
      {papers.data && !list.length ? (
        <Empty text="No papers yet." testid="no-papers">
          <button class="btn primary" onClick={() => navigate('/teacher/papers/new')}>
            Make your first paper
          </button>
        </Empty>
      ) : (
        <ul class="item-list" data-testid="papers">
          {list.map((p) => {
            const f = paperFacts(p);
            return (
              <li key={p.id} id={`paper-${p.id}`} class={`card item${flash?.id === p.id ? ' just-saved' : ''}`} data-testid="paper">
                <div class="item-main">
                  <h2 class="item-title" lang={paperTitleLang({ title: p.title, questions: parsePaper(p.source).paper.questions })}>
                    {p.title}
                  </h2>
                  <p class="muted small">
                    {f.questions} questions · {f.marks} marks · {f.langs}
                    {f.pictures ? ` · ${f.pictures} with pictures` : ''}
                  </p>
                  {accessSummary(p.display).length > 0 && (
                    <p class="tags" data-testid="paper-display-tags">
                      {accessSummary(p.display).map((t) => (
                        <span class="tag" key={t}>
                          {t}
                        </span>
                      ))}
                    </p>
                  )}
                  {f.undescribed.length > 0 && (
                    <p class="small paper-undescribed" data-testid="paper-undescribed">
                      No picture description: {f.undescribed.map((n) => `Q${n}`).join(', ')}
                    </p>
                  )}
                  <details class="item-more">
                    <summary>Questions</summary>
                    <ol class="small">
                      {withImages(parsePaper(p.source).paper, p.images).questions.map((q) => (
                        <li key={q.id}>
                          <span lang={q.lang}>{q.text}</span> <span class="faint">({questionLine(q, p.key?.[q.id])})</span>
                          {q.image && !q.describe && !q.describeMore && (
                            <>
                              {' '}
                              <span class="tag warn">No picture description</span>
                            </>
                          )}
                        </li>
                      ))}
                    </ol>
                  </details>
                  <PaperVoice paperId={p.id} />
                </div>
                <div class="item-actions">
                  <button class="btn" onClick={() => navigate(`/teacher/exams/new?paper=${encodeURIComponent(p.id)}`)} data-testid="paper-set-exam">
                    Set an exam
                  </button>
                  <button class="btn quiet" onClick={() => void remove(p)} aria-label={`Delete ${p.title}`}>
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SpaceShell>
  );
}

/** After Save: the saved item is shown and the message goes after a few seconds. */
export function useSavedFlash(id: string | undefined) {
  useEffect(() => {
    if (!id) return;
    document.querySelector(`[id$="-${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' });
    const t = setTimeout(() => (savedFlash.value = null), 6000);
    return () => clearTimeout(t);
  }, [id]);
}
