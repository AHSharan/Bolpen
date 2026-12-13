import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

// The calculator is allowed per exam: off unless the teacher turns it on, on for the GATE demo.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
});

import { CentreStore, sampleCentre } from '../server/centre';
import { setupFromCentre } from '../web/src/state/setup';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
function store() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-calc-'));
  dirs.push(d);
  return new CentreStore(d);
}

describe('Calculator allowed', () => {
  it('is on for the main demo exam and the GATE demo exam only', () => {
    const { exams } = sampleCentre(new Date(2026, 11, 13, 9, 0));
    expect(exams.filter((e) => e.calculator).map((e) => e.id)).toEqual(['e-today', 'e-gate']);
    expect(exams.every((e) => typeof e.calculator === 'boolean')).toBe(true);
  });

  it('is off for a new exam unless the teacher turns it on', () => {
    const s = store();
    const base = { paperId: 'p-gate', title: 'GATE mock', studentIds: ['s01'], startsAt: '2026-12-14T05:30:00.000Z', durationMin: 30 };
    expect(s.addExam(base).calculator).toBe(false);
    expect(s.addExam({ ...base, calculator: 'yes' }).calculator).toBe(false);
    expect(s.addExam({ ...base, calculator: true }).calculator).toBe(true);
  });

  it('goes with the student to the exam computer', () => {
    const { exams, papers, students } = sampleCentre(new Date(2026, 11, 13, 9, 0));
    const paper = (id: string) => papers.find((p) => p.id === id)!;
    const gate = exams.find((e) => e.id === 'e-gate')!;
    const today = exams.find((e) => e.id === 'e-today')!;
    expect(setupFromCentre(gate, paper(gate.paperId), students[0]).calculator).toBe(true);
    expect(setupFromCentre(today, paper(today.paperId), students[0]).calculator).toBe(true);
    const hindi = exams.find((e) => e.id === 'e-hindi')!;
    expect(setupFromCentre(hindi, paper(hindi.paperId), students[0]).calculator).toBe(false);
    // An exam saved before the setting existed has no value: no calculator.
    const { calculator: _, ...older } = gate;
    expect(setupFromCentre(older, paper(gate.paperId), students[0]).calculator).toBe(false);
  });
});
