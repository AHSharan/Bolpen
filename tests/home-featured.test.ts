import { describe, expect, it, vi } from 'vitest';

describe('the demo exam room on the front page', () => {
  it('shows the main exam and the GATE-style one before "Show all"; elsewhere one of each kind', async () => {
    // The front page module expects a browser; these are just enough of one to load it.
    vi.stubGlobal('location', { pathname: '/', hash: '', search: '', origin: 'http://localhost', href: 'http://localhost/' });
    vi.stubGlobal('history', { pushState() {}, replaceState() {} });
    vi.stubGlobal('addEventListener', () => {});
    const { featured } = await import('../web/src/ui/screens/Home');
    const lang = 'Writing · MCQ · Maths';
    const exams = [
      { id: 'e-today', status: 'scheduled', types: 'Writing · Maths · Diagram' },
      { id: 'e-hindi', status: 'scheduled', types: lang },
      { id: 'e-marathi', status: 'scheduled', types: lang },
      { id: 'e-telugu', status: 'live', types: lang },
      { id: 'e-gate', status: 'scheduled', types: 'MCQ · MSQ · NAT' },
    ];
    expect([...featured(exams)]).toEqual(['e-today', 'e-gate']);
    // A centre without the demo exams: the first exam of each kind of paper.
    expect([...featured(exams.filter((e) => e.id !== 'e-today' && e.id !== 'e-gate'))]).toEqual(['e-hindi']);
    vi.unstubAllGlobals();
  });
});
