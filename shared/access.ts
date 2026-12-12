// How a student sees and hears the exam: theme, paper colour, text size, line spacing, font,
// colours, motion, reading aloud and picture descriptions. One student's profile is set by the
// teacher (Students), a paper can set display defaults, and the invigilator can change a waiting
// candidate's. Shared by the server (which checks what it stores) and the app (which applies it).

export const THEMES = ['auto', 'light', 'dark', 'contrast'] as const;
export const PAPERS = ['white', 'cream', 'peach', 'yellow', 'blue'] as const;
/** Standard, then large print: JCQ modified enlarged papers use 18 pt, and 24 pt bold. */
export const TEXT_SIZES = ['standard', 'large', 'larger'] as const;
export const LINE_SPACINGS = [1, 1.5, 2] as const;
/** The standard fonts, or Atkinson Hyperlegible. */
export const FONTS = ['standard', 'legible'] as const;
export const PICTURE_DESCRIPTIONS = ['off', 'short', 'detailed'] as const;

export type Theme = (typeof THEMES)[number];
export type PaperColour = (typeof PAPERS)[number];
export type TextSize = (typeof TEXT_SIZES)[number];
export type LineSpacing = (typeof LINE_SPACINGS)[number];
export type Font = (typeof FONTS)[number];
export type PictureDescriptions = (typeof PICTURE_DESCRIPTIONS)[number];

export interface AccessProfile {
  theme?: Theme;
  paper?: PaperColour;
  textSize?: TextSize;
  lineSpacing?: LineSpacing;
  font?: Font;
  /** Status colours that do not rely on telling red from green. */
  colourSafe?: boolean;
  reduceMotion?: boolean;
  /** Each question is read aloud when it appears. */
  readAloud?: boolean;
  pictureDescriptions?: PictureDescriptions;
}

export type AccessKey = keyof AccessProfile;

export const ACCESS_KEYS: AccessKey[] = ['theme', 'paper', 'textSize', 'lineSpacing', 'font', 'colourSafe', 'reduceMotion', 'readAloud', 'pictureDescriptions'];
/** What a paper can set as its display default. */
export const DISPLAY_KEYS: AccessKey[] = ['paper', 'textSize', 'lineSpacing', 'font'];

/** Every setting at its everyday value. */
export const ACCESS_DEFAULTS: Required<AccessProfile> = {
  theme: 'light',
  paper: 'cream',
  textSize: 'standard',
  lineSpacing: 1,
  font: 'standard',
  colourSafe: false,
  reduceMotion: false,
  readAloud: false,
  pictureDescriptions: 'off',
};

const CHOICES: Partial<Record<AccessKey, readonly (string | number)[]>> = {
  theme: THEMES,
  paper: PAPERS,
  textSize: TEXT_SIZES,
  lineSpacing: LINE_SPACINGS,
  font: FONTS,
  pictureDescriptions: PICTURE_DESCRIPTIONS,
};

/**
 * Only the settings that are known and have a known value (anything else is dropped).
 * Undefined when nothing is left, so an empty profile is not stored.
 */
export function cleanAccess(v: unknown, keys: AccessKey[] = ACCESS_KEYS): AccessProfile | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const x = (v as Record<string, unknown>)[k];
    if (x === undefined || x === null) continue;
    const choices = CHOICES[k];
    if (choices) {
      const value = k === 'lineSpacing' ? Number(x) : x;
      if (choices.includes(value as never)) out[k] = value;
    } else if (typeof x === 'boolean') out[k] = x;
  }
  return Object.keys(out).length ? (out as AccessProfile) : undefined;
}

/** Later layers win: the everyday values, then a paper's defaults, then the student's own profile. */
export function mergeAccess(...layers: (AccessProfile | undefined)[]): Required<AccessProfile> {
  const out: Required<AccessProfile> = { ...ACCESS_DEFAULTS };
  for (const l of layers) Object.assign(out, cleanAccess(l) ?? {});
  return out;
}

export const THEME_NAME: Record<Theme, string> = { auto: 'Automatic', light: 'Light', dark: 'Dark', contrast: 'High contrast' };
export const PAPER_NAME: Record<PaperColour, string> = { white: 'White', cream: 'Cream', peach: 'Peach', yellow: 'Yellow', blue: 'Blue' };
export const TEXT_SIZE_NAME: Record<TextSize, string> = { standard: 'Standard', large: 'Large print 18 pt', larger: 'Large print 24 pt bold' };
export const FONT_NAME: Record<Font, string> = { standard: 'Standard', legible: 'Atkinson Hyperlegible' };
export const PICTURE_NAME: Record<PictureDescriptions, string> = { off: 'Off', short: 'Short', detailed: 'Detailed' };

/** The settings that differ from the everyday ones, in a few words each ("Large print 18 pt", "High contrast"). */
export function accessSummary(p: AccessProfile | undefined): string[] {
  const c = cleanAccess(p);
  if (!c) return [];
  const out: string[] = [];
  if (c.theme && c.theme !== ACCESS_DEFAULTS.theme) out.push(THEME_NAME[c.theme]);
  if (c.paper && c.paper !== ACCESS_DEFAULTS.paper) out.push(`${PAPER_NAME[c.paper]} paper`);
  if (c.textSize && c.textSize !== 'standard') out.push(TEXT_SIZE_NAME[c.textSize]);
  if (c.lineSpacing && c.lineSpacing !== 1) out.push(`Line spacing ${c.lineSpacing}`);
  if (c.font === 'legible') out.push(FONT_NAME.legible);
  if (c.colourSafe) out.push('Colour-blind-safe colours');
  if (c.reduceMotion) out.push('Reduce motion');
  if (c.readAloud) out.push('Questions read aloud');
  if (c.pictureDescriptions && c.pictureDescriptions !== 'off') out.push(`Picture descriptions: ${PICTURE_NAME[c.pictureDescriptions].toLowerCase()}`);
  return out;
}
