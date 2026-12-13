// Papers laid out like the big exams, with every question still to write: the parts, the sections,
// how many questions each has and what a right and a wrong answer are worth. The teacher writes
// the questions, and can change any number: exam bodies revise their patterns, so the official
// notice for the year is what counts.

export interface Pattern {
  id: string;
  label: string;
  /** In a line, for the teacher choosing one. */
  about: string;
  text: string;
}

interface Sec {
  title: string;
  n: number;
  tags: string;
}

function lay(title: string, parts: { title?: string; instructions?: string; sections: Sec[] }[]): string {
  const out = [`title: ${title}`];
  let q = 0;
  for (const p of parts) {
    if (p.title) out.push(`part: ${p.title}`);
    if (p.instructions) out.push(`instructions: ${p.instructions}`);
    for (const s of p.sections) {
      out.push(`section: ${s.title} ${s.tags}`);
      for (let i = 0; i < s.n; i++) out.push(`Q${++q}: …`);
    }
  }
  return out.join('\n');
}

const JEE: Sec[] = [
  { title: 'Section A, Multiple choice', n: 20, tags: '[4 marks] [mode: mcq] [negative: 1]' },
  { title: 'Section B, Numerical value', n: 5, tags: '[4 marks] [mode: nat] [negative: 1]' },
];
const gate = (one: number, two: number): Sec[] => [
  { title: 'One mark each', n: one, tags: '[1 marks] [mode: mcq] [negative: 1/3]' },
  { title: 'Two marks each', n: two, tags: '[2 marks] [mode: mcq] [negative: 2/3]' },
];
const CUET: Sec[] = [{ title: 'Multiple choice', n: 50, tags: '[5 marks] [mode: mcq] [negative: 1]' }];

export const PATTERNS: Pattern[] = [
  {
    id: 'jee',
    label: 'JEE Main',
    about: 'Physics, Chemistry and Mathematics: 20 multiple choice and 5 numerical each, +4 and −1. 75 questions, 300 marks.',
    text: lay('JEE Main-style paper', [
      { title: 'Physics', sections: JEE },
      { title: 'Chemistry', sections: JEE },
      { title: 'Mathematics', sections: JEE },
    ]),
  },
  {
    id: 'gate',
    label: 'GATE',
    about: 'General Aptitude (10 questions) and the subject (55), with one-mark and two-mark questions. 65 questions, 100 marks.',
    text: lay('GATE-style paper', [
      {
        title: 'General Aptitude',
        instructions: 'A wrong multiple-choice answer loses one third of its marks. Multiple select and numerical answers lose nothing.',
        sections: gate(5, 5),
      },
      { title: 'Subject', sections: gate(25, 30) },
    ]),
  },
  {
    id: 'cbse',
    label: 'CBSE, Sections A to E',
    about: 'A: 20 of 1 mark, B: 5 of 2, C: 6 of 3, D: 4 of 5, E: 3 case studies of 4. 38 questions, 80 marks.',
    text: lay('CBSE-style paper', [
      {
        sections: [
          { title: 'Section A, Multiple choice', n: 20, tags: '[1 marks] [mode: mcq]' },
          { title: 'Section B, Very short answers', n: 5, tags: '[2 marks]' },
          { title: 'Section C, Short answers', n: 6, tags: '[3 marks]' },
          { title: 'Section D, Long answers', n: 4, tags: '[5 marks]' },
          { title: 'Section E, Case studies', n: 3, tags: '[4 marks]' },
        ],
      },
    ]),
  },
  {
    id: 'cuet',
    label: 'CUET',
    about: 'A language, a subject and the General Test: 50 multiple choice each, +5 and −1. 150 questions, 750 marks.',
    text: lay('CUET-style paper', [
      { title: 'Language', sections: CUET },
      { title: 'Subject', sections: CUET },
      { title: 'General Test', sections: CUET },
    ]),
  },
];
