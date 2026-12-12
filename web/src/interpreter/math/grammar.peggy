// Spoken-maths grammar. Input is the canonical token string from lexer.ts,
// for example: "$x EQ MINUS $b PM ROOT $b SQ MINUS #4 $a $c ENDROOT ALLOVER #2 $a".
// Output is an AST (see ast.ts). Deterministic: the same words always give the same maths.

{{
  const bin = (op, l, r) => ({ t: 'bin', op, l, r });
  function foldSide(head, posts) {
    let acc = head;
    for (const p of posts) {
      if (p.kind === 'add') acc = bin(p.op, acc, p.term);
      else if (p.kind === 'wpow') acc = { t: 'pow', base: { t: 'group', e: acc, whole: true }, exp: p.exp };
      else if (p.kind === 'allover') acc = { t: 'frac', num: acc, den: p.den, allOver: true };
    }
    return acc;
  }
}}

Line
  = _ head:Side tail:(op:RelOp s:Side { return [op, s]; })* !. {
      if (!tail.length) return head;
      return { t: 'chain', parts: [head, ...tail.map((x) => x[1])], ops: tail.map((x) => x[0]) };
    }

RelOp
  = EQ { return '='; }
  / NE { return '≠'; }
  / LE { return '≤'; }
  / GE { return '≥'; }
  / LT { return '<'; }
  / GT { return '>'; }
  / PROP { return '∝'; }
  / APPROX { return '≈'; }

// A side of an equation. "whole square" and "all over" apply to everything since
// the start of this side (or since the last "equals").
Side
  = head:Sum posts:Post* { return foldSide(head, posts); }

Post
  = WSQ { return { kind: 'wpow', exp: { t: 'num', v: '2' } }; }
  / WCUBE { return { kind: 'wpow', exp: { t: 'num', v: '3' } }; }
  / WPOW e:PowArg { return { kind: 'wpow', exp: e }; }
  / ALLOVER d:Term { return { kind: 'allover', den: d }; }
  / op:AddOp t:Term { return { kind: 'add', op, term: t }; }

Sum
  = head:Term tail:(op:AddOp t:Term { return [op, t]; })* {
      return tail.reduce((acc, [op, t]) => bin(op, acc, t), head);
    }

AddOp
  = PLUS { return '+'; }
  / MINUS { return '-'; }
  / PM { return '±'; }

// Products: explicit "times"/"divided by", or implicit ("4 a c").
Term
  = head:Unary tail:(op:MulOp f:Unary { return [op, f]; } / f:Frac { return ['impl', f]; })* {
      return tail.reduce((acc, [op, f]) => bin(op, acc, f), head);
    }

MulOp
  = TIMES { return '*'; }
  / DIV { return '/'; }

Unary
  = MINUS e:Unary { return { t: 'neg', e }; }
  / PM e:Unary { return { t: 'pm', e }; }
  / PLUS e:Unary { return e; }
  / Frac

// "a by b" binds the neighbouring atoms or groups.
Frac
  = head:Power tail:(BY d:Power { return d; })* {
      return tail.reduce((num, den) => ({ t: 'frac', num, den }), head);
    }

Power
  = base:Atom posts:PowPost* {
      return posts.reduce((acc, p) => p(acc), base);
    }

PowPost
  = SQ { return (b) => ({ t: 'pow', base: b, exp: { t: 'num', v: '2' } }); }
  / CUBE { return (b) => ({ t: 'pow', base: b, exp: { t: 'num', v: '3' } }); }
  / POW e:PowArg { return (b) => ({ t: 'pow', base: b, exp: e }); }
  / SUB s:SubArg { return (b) => ({ t: 'sub', base: b, sub: s }); }
  / DEG { return (b) => ({ t: 'deg', e: b }); }
  / PCT { return (b) => ({ t: 'pct', e: b }); }
  / FACT { return (b) => ({ t: 'fact', e: b }); }
  / u:UNIT { return (b) => ({ t: 'unit', e: b, unit: u }); }

PowArg
  = MINUS a:Atom { return { t: 'neg', e: a }; }
  / Atom

SubArg
  = Atom

Atom
  = Number
  / Variable
  / Greek
  / Group
  / HiddenGroup
  / Root
  / Func
  / Integral
  / Derivative
  / Limit
  / Prefixed

// "angle B", "triangle ABC"
Prefixed
  = ANG e:Power { return { t: 'prefix', op: '∠', e }; }
  / TRI e:Power { return { t: 'prefix', op: '△', e }; }

Group
  = LP e:Side RP { return { t: 'group', e }; }

HiddenGroup
  = LPH e:Side RPH { return { t: 'group', e, hidden: true }; }

// "under root ... end root" binds a group; "under root x" binds the next atom.
Root
  = ROOT e:Side ENDROOT { return { t: 'sqrt', e }; }
  / ROOT e:Atom { return { t: 'sqrt', e }; }
  / CBRT e:Side ENDROOT { return { t: 'sqrt', e, n: 3 }; }
  / CBRT e:Atom { return { t: 'sqrt', e, n: 3 }; }

// "sin theta", "cos square theta", "sin inverse x", "log 2 x"
Func
  = name:FN base:(SUB b:SubArg { return b; })? power:FuncPower? inv:INV? arg:FuncArg {
      const f = { t: 'fn', name, power: power ?? null, inv: !!inv, arg };
      if (base) f.base = base;
      return f;
    }

FuncPower
  = SQ { return { t: 'num', v: '2' }; }
  / CUBE { return { t: 'num', v: '3' }; }

// "sin x cos x" is sin(x) times cos(x): an argument stops at the next function.
FuncArg
  = head:Power tail:(!FN p:Power { return p; })* {
      return tail.reduce((acc, f) => bin('impl', acc, f), head);
    }

// "integral from 0 to 1 of x squared d x"
Integral
  = INT FROM lo:PowArg TO hi:PowArg e:Side v:DX { return { t: 'int', e, v, lo, hi }; }
  / INT e:Side v:DX { return { t: 'int', e, v }; }

Derivative
  = v:DDX e:Side { return { t: 'deriv', v, e }; }

Limit
  = LIM v:Variable TENDS to:PowArg e:Side { return { t: 'lim', v: v.name, to, e }; }

// ---------- tokens ----------

Number = "#" v:$([0-9]+ ("." [0-9]+)?) End { return { t: 'num', v }; }
Variable = "$" n:$([a-zA-Z]) End { return { t: 'var', name: n }; }
Greek = "@" n:$([a-z]+) End { return { t: 'var', name: n, greek: true }; }
FN = "F:" n:$([a-z]+) End { return n; }
UNIT = "U:" u:$([^ ]+) End { return u; }
DX = "DX:" v:$([a-z]) End { return v; }
DDX = "DDX:" v:$([a-z]) End { return v; }

PLUS = "PLUS" End
MINUS = "MINUS" End
PM = "PM" End
TIMES = "TIMES" End
DIV = "DIV" End
EQ = "EQ" End
NE = "NE" End
LT = "LT" End
GT = "GT" End
LE = "LE" End
GE = "GE" End
SQ = "SQ" End
CUBE = "CUBE" End
POW = "POW" End
WSQ = "WSQ" End
WCUBE = "WCUBE" End
WPOW = "WPOW" End
ROOT = "ROOT" End
CBRT = "CBRT" End
ENDROOT = "ENDROOT" End
BY = "BY" End
ALLOVER = "ALLOVER" End
LP = "LP" End
RP = "RP" End
LPH = "LPH" End
RPH = "RPH" End
INV = "INV" End
SUB = "SUB" End
DEG = "DEG" End
PCT = "PCT" End
FACT = "FACT" End
INT = "INT" End
LIM = "LIM" End
TENDS = "TENDS" End
FROM = "FROM" End
TO = "TO" End
PROP = "PROP" End
APPROX = "APPROX" End
ANG = "ANG" End
TRI = "TRI" End

End = !WordChar _
WordChar = [^ ]
_ = " "*
