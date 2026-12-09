import {
  ACCESS_KEYS,
  FONT_NAME,
  FONTS,
  LINE_SPACINGS,
  PAPER_NAME,
  PAPERS,
  PICTURE_DESCRIPTIONS,
  PICTURE_NAME,
  TEXT_SIZE_NAME,
  TEXT_SIZES,
  THEME_NAME,
  THEMES,
  type AccessKey,
  type AccessProfile,
} from '@shared/access';
import './settings.css';

// A student's accessibility profile as form fields: for the class list, a paper's display
// defaults, the single-laptop setup and the invigilator's board. "Not set" leaves a setting to
// the paper's default or the everyday value.

type PickField = {
  key: Exclude<AccessKey, 'colourSafe' | 'reduceMotion' | 'readAloud'>;
  label: string;
  options: readonly (string | number)[];
  name: (v: never) => string;
};

const PICKS: PickField[] = [
  { key: 'theme', label: 'Theme', options: THEMES, name: (v) => THEME_NAME[v] },
  { key: 'paper', label: 'Paper colour', options: PAPERS, name: (v) => PAPER_NAME[v] },
  { key: 'textSize', label: 'Text size', options: TEXT_SIZES, name: (v) => TEXT_SIZE_NAME[v] },
  { key: 'lineSpacing', label: 'Line spacing', options: LINE_SPACINGS, name: (v) => String(v) },
  { key: 'font', label: 'Font', options: FONTS, name: (v) => FONT_NAME[v] },
  { key: 'pictureDescriptions', label: 'Picture descriptions', options: PICTURE_DESCRIPTIONS, name: (v) => PICTURE_NAME[v] },
];

const CHECKS: { key: 'colourSafe' | 'reduceMotion' | 'readAloud'; label: string }[] = [
  { key: 'readAloud', label: 'Read questions aloud' },
  { key: 'colourSafe', label: 'Colour-blind-safe colours' },
  { key: 'reduceMotion', label: 'Reduce motion' },
];

export function AccessFields({
  value,
  onChange,
  keys = ACCESS_KEYS,
  legend = 'Accessibility',
  testid = 'access',
}: {
  value: AccessProfile | undefined;
  onChange: (p: AccessProfile) => void;
  keys?: AccessKey[];
  legend?: string;
  testid?: string;
}) {
  const v: AccessProfile = value ?? {};
  const set = (key: AccessKey, x: unknown) => {
    const next: Record<string, unknown> = { ...v };
    if (x === '' || x === undefined || x === false) delete next[key];
    else next[key] = x;
    onChange(next as AccessProfile);
  };
  return (
    <fieldset class="access-fields" data-testid={testid}>
      <legend>{legend}</legend>
      <div class="form-grid">
        {PICKS.filter((p) => keys.includes(p.key)).map((p) => (
          <label class="field" key={p.key}>
            {p.label}
            <select
              value={v[p.key] === undefined ? '' : String(v[p.key])}
              onChange={(e) => {
                const raw = e.currentTarget.value;
                set(p.key, raw === '' ? '' : p.key === 'lineSpacing' ? Number(raw) : raw);
              }}
              data-testid={`${testid}-${p.key}`}
            >
              <option value="">Not set</option>
              {p.options.map((o) => (
                <option key={String(o)} value={String(o)}>
                  {p.name(o as never)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {CHECKS.some((c) => keys.includes(c.key)) && (
        <div class="access-checks">
          {CHECKS.filter((c) => keys.includes(c.key)).map((c) => (
            <label class="toggle" key={c.key}>
              <input type="checkbox" checked={!!v[c.key]} onChange={(e) => set(c.key, e.currentTarget.checked)} data-testid={`${testid}-${c.key}`} />
              {c.label}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
