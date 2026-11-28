import { preclean } from './lexer';

// Chemistry equations: "H 2 plus O 2 gives H 2 O" -> \mathrm{H_2}+\mathrm{O_2}\rightarrow\mathrm{H_2O}

const ELEMENTS = new Set(
  'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Ag Cd Sn Sb I Xe Cs Ba Pt Au Hg Pb Bi Ra U'.split(' '),
);
const ARROWS: [string[], string, string][] = [
  [['reversible', 'arrow'], '\\rightleftharpoons', 'reversibly gives'],
  [['is', 'in', 'equilibrium', 'with'], '\\rightleftharpoons', 'is in equilibrium with'],
  [['gives'], '\\rightarrow', 'gives'],
  [['yields'], '\\rightarrow', 'yields'],
  [['forms'], '\\rightarrow', 'forms'],
  [['produces'], '\\rightarrow', 'produces'],
  [['arrow'], '\\rightarrow', 'gives'],
];
const STATES: Record<string, string> = { aq: 'aq', aqueous: 'aq', gas: 'g', g: 'g', liquid: 'l', l: 'l', solid: 's' };
const NUM: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };

export function looksLikeChemistry(words: string): boolean {
  const w = ` ${preclean(words)} `;
  return / (gives|yields|forms|produces|reversible arrow|arrow) /.test(w);
}

export type ChemResult = { ok: true; latex: string; spoken: string } | { ok: false; hint: string };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function parseChemistry(input: string): ChemResult {
  const words = preclean(input)
    .split(' ')
    .filter(Boolean)
    .map((w) => NUM[w] ?? w);
  const out: string[] = [];
  const spoken: string[] = [];
  let species = ''; // element symbols with subscripts, being built
  let speciesSpoken: string[] = [];
  let coeff = '';
  let prevElement = false;

  const flush = () => {
    if (species) {
      out.push(`${coeff}\\mathrm{${species}}`);
      spoken.push([coeff, ...speciesSpoken].filter(Boolean).join(' '));
    } else if (coeff) return false;
    species = '';
    speciesSpoken = [];
    coeff = '';
    prevElement = false;
    return true;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const arrow = ARROWS.find(([ws]) => ws.every((x, k) => words[i + k] === x));
    if (arrow) {
      if (!flush()) return { ok: false, hint: 'A number needs an element after it.' };
      out.push(arrow[1]);
      spoken.push(arrow[2]);
      i += arrow[0].length - 1;
      continue;
    }
    if (w === 'plus' || w === '+') {
      if (!flush()) return { ok: false, hint: 'A number needs an element after it.' };
      out.push('+');
      spoken.push('plus');
      continue;
    }
    if (STATES[w] && (species || w.length > 1)) {
      species += `(${STATES[w]})`;
      speciesSpoken.push(w);
      prevElement = false;
      continue;
    }
    if (/^\d+$/.test(w)) {
      if (prevElement) {
        species += `_${w.length > 1 ? `{${w}}` : w}`;
        speciesSpoken.push(w);
        prevElement = false;
      } else if (!species) coeff = w;
      else return { ok: false, hint: `I couldn't place the number ${w}. Say it right after an element, like "H 2 O".` };
      continue;
    }
    // Two-letter symbols said as one word ("na", "cl") or as two letters ("n a").
    if (/^[a-z]{2}$/.test(w) && ELEMENTS.has(cap(w))) {
      species += cap(w);
      speciesSpoken.push(cap(w));
      prevElement = true;
      continue;
    }
    if (/^[a-z]$/.test(w)) {
      const next = words[i + 1];
      if (next && /^[a-z]$/.test(next) && ELEMENTS.has(w.toUpperCase() + next) && !ELEMENTS.has(next.toUpperCase())) {
        species += w.toUpperCase() + next;
        speciesSpoken.push(w.toUpperCase() + next);
        prevElement = true;
        i++;
        continue;
      }
      if (ELEMENTS.has(w.toUpperCase())) {
        species += w.toUpperCase();
        speciesSpoken.push(w.toUpperCase());
        prevElement = true;
        continue;
      }
    }
    return { ok: false, hint: `"${w}" is not a chemical symbol I know. Say element letters, numbers, "plus" and "gives".` };
  }
  if (!flush()) return { ok: false, hint: 'A number needs an element after it.' };
  if (!out.length) return { ok: false, hint: 'Say an equation like "H 2 plus O 2 gives H 2 O".' };
  return { ok: true, latex: out.join(''), spoken: spoken.join(' ') };
}
