// The home illustration: a voice waveform, and a pencil writing exactly what was said:
// a sentence, an equation, then an exact construction. Pure SVG + CSS (no library).
// With reduced motion it shows the finished page and a resting pencil.
export function HeroArt() {
  return (
    <div class="hero-art" aria-hidden="true">
      <svg viewBox="0 0 470 400" role="presentation">
        {/* voice */}
        <g class="art-wave">
          {[22, 38, 54, 30, 46, 26, 40].map((h, i) => (
            <rect key={i} x={14 + i * 8} y={205 - h / 2} width="4.5" height={h} rx="2.25" />
          ))}
        </g>
        <path d="M76 205c10 0 12-93 22-93" fill="none" stroke="var(--hair-2)" stroke-width="1.5" stroke-dasharray="3 5" />

        {/* paper */}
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
      </svg>
    </div>
  );
}
