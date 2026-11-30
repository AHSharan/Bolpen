// The home illustration: a student speaks, the words leave the speech bubble, and Bolpen's
// pencil writes exactly what was said: a sentence, an equation, then an exact construction.
// Pure SVG + CSS on one 10-second loop (no library). With reduced motion it shows the
// finished page, a smiling student and the first thing they said.
export function HeroArt() {
  return (
    <div class="hero-art" aria-hidden="true">
      <svg viewBox="0 0 600 400" role="presentation">
        {/* the speech bubble: what the student is saying right now */}
        <g class="art-bubble">
          <rect x="6" y="30" width="200" height="82" rx="20" class="art-bubble-bg" />
          <path d="M70 110 L60 136 L96 110 Z" class="art-bubble-bg" />
          <text class="art-say art-say1" x="24" y="64" font-size="15">
            <tspan x="24">“the sky is blue</tspan>
            <tspan x="24" dy="22">because…”</tspan>
          </text>
          <text class="art-say art-say2" x="24" y="64" font-size="15">
            <tspan x="24">“x square plus 2x</tspan>
            <tspan x="24" dy="22">minus 15 equals 0”</tspan>
          </text>
          <text class="art-say art-say3" x="24" y="64" font-size="15">
            <tspan x="24">“AB 5 cm, angle B</tspan>
            <tspan x="24" dy="22">60 degrees”</tspan>
          </text>
        </g>

        {/* the student */}
        <g class="art-student">
          <path d="M18 382 C18 330 44 304 82 304 C120 304 146 330 146 382 Z" class="art-body" />
          <path d="M62 306 L82 330 L102 306" class="art-collar" />
          <circle cx="82" cy="240" r="50" class="art-face" />
          <path d="M34 232 C34 196 58 180 84 180 C112 180 132 198 131 228 C118 214 100 206 80 208 C62 210 46 220 34 232 Z" class="art-hair" />
          <circle cx="58" cy="258" r="8" class="art-cheek" />
          <circle cx="106" cy="258" r="8" class="art-cheek" />
          <g class="art-eyes">
            <ellipse cx="66" cy="240" rx="5" ry="6.5" class="art-eye" />
            <ellipse cx="98" cy="240" rx="5" ry="6.5" class="art-eye" />
          </g>
          {/* talking mouth and resting smile, swapped in time with the speech */}
          <ellipse cx="82" cy="266" rx="10" ry="8" class="art-mouth" />
          <path d="M72 264 Q82 274 92 264" class="art-smile" />
        </g>

        {/* sound, and the words flying into the paper */}
        <g class="art-sound">
          <path d="M146 226 q10 14 0 28" />
          <path d="M158 218 q16 22 0 44" />
          <path d="M170 210 q22 30 0 60" />
        </g>
        <g class="art-chip art-chip1">
          <rect x="140" y="74" width="54" height="26" rx="13" />
          <text x="167" y="92" font-size="14" text-anchor="middle">
            blue
          </text>
        </g>
        <g class="art-chip art-chip2">
          <rect x="140" y="74" width="44" height="26" rx="13" />
          <text x="162" y="92" font-size="15" text-anchor="middle" font-style="italic">
            x²
          </text>
        </g>
        <g class="art-chip art-chip3">
          <rect x="140" y="74" width="48" height="26" rx="13" />
          <text x="164" y="92" font-size="14" text-anchor="middle">
            60°
          </text>
        </g>

        {/* the paper, with the pencil writing exactly what was said */}
        <g transform="translate(130 0)">
          <rect class="art-shadow" x="90" y="58" width="370" height="330" rx="20" />
          <rect class="art-shadow" x="86" y="48" width="370" height="330" rx="18" />
          <rect class="art-paper" x="84" y="40" width="370" height="330" rx="16" />
          {[118, 174, 230, 286, 342].map((y) => (
            <line key={y} class="art-rule" x1="96" y1={y} x2="442" y2={y} />
          ))}
          <line class="art-margin" x1="92" y1="52" x2="92" y2="358" />

          <g class="art-content">
            {/* 1. the sentence */}
            <text class="art-ink" x="100" y="110" font-size="21">
              The sky is blue because…
            </text>
            <rect class="art-cover art-c1" x="96" y="84" width="300" height="32" />

            {/* 2. the equation */}
            <text class="art-ink" x="100" y="166" font-size="22" font-style="italic">
              x² + 2x − 15 = 0
            </text>
            <rect class="art-cover art-c2" x="96" y="140" width="214" height="32" />

            {/* 3. the construction: AB = 5 cm, angle ABC = 60° */}
            <path class="art-stroke art-tri" d="M120 330 L300 330 L225 200.1 Z" />
            <g class="art-after">
              <path class="art-accent" d="M270 330 A30 30 0 0 1 285 304" />
              <text class="art-accent-text" x="250" y="316" font-size="13">
                60°
              </text>
              <text class="art-ink" x="106" y="352" font-size="14">
                A
              </text>
              <text class="art-ink" x="304" y="352" font-size="14">
                B
              </text>
              <text class="art-ink" x="230" y="192" font-size="14">
                C
              </text>
            </g>
          </g>

          {/* the pencil: its tip is at (0,0) and follows every stroke */}
          <g class="art-pencil">
            <g transform="rotate(38)">
              <polygon points="0,0 -3,-7 3,-7" fill="var(--ink)" />
              <polygon points="-3,-7 3,-7 7,-20 -7,-20" fill="#e8c9a0" />
              <rect x="-7" y="-92" width="14" height="72" fill="var(--accent)" />
              <rect x="-2" y="-92" width="4" height="72" fill="#ffffff" opacity="0.18" />
              <rect x="-7" y="-104" width="14" height="12" fill="#cfcbc0" />
              <rect x="-7" y="-117" width="14" height="14" rx="3" fill="#e8a0a0" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
