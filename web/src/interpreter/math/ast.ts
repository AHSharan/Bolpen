// The maths AST produced by grammar.peggy.
export type MathNode =
  | { t: 'num'; v: string }
  | { t: 'var'; name: string; greek?: boolean }
  | { t: 'bin'; op: '+' | '-' | '±' | '*' | '/' | 'impl'; l: MathNode; r: MathNode }
  | { t: 'neg'; e: MathNode }
  | { t: 'pm'; e: MathNode }
  | { t: 'pow'; base: MathNode; exp: MathNode }
  | { t: 'sqrt'; e: MathNode; n?: number }
  | { t: 'frac'; num: MathNode; den: MathNode; allOver?: boolean }
  | { t: 'group'; e: MathNode; whole?: boolean; hidden?: boolean }
  /** base: "log base 2 of 8" -> log₂ 8 */
  | { t: 'fn'; name: string; power: MathNode | null; inv: boolean; arg: MathNode; base?: MathNode }
  | { t: 'sub'; base: MathNode; sub: MathNode }
  | { t: 'deg'; e: MathNode }
  | { t: 'pct'; e: MathNode }
  | { t: 'fact'; e: MathNode }
  | { t: 'unit'; e: MathNode; unit: string }
  /** lo, hi: "integral from 0 to 1 of …" */
  | { t: 'int'; e: MathNode; v: string; lo?: MathNode; hi?: MathNode }
  | { t: 'deriv'; v: string; e: MathNode }
  | { t: 'lim'; v: string; to: MathNode; e: MathNode }
  | { t: 'chain'; parts: MathNode[]; ops: string[] }
  /** "angle B" -> ∠B, "triangle ABC" -> △ABC */
  | { t: 'prefix'; op: '∠' | '△'; e: MathNode };
