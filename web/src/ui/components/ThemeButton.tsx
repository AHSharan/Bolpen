import { cycleTheme, theme } from '../../state/prefs';

const NAMES = { auto: 'Theme: automatic', light: 'Theme: light', dark: 'Theme: dark', contrast: 'Theme: high contrast' };

export function ThemeButton() {
  return (
    <button class="btn quiet no-print" onClick={cycleTheme} aria-label={`${NAMES[theme.value]}. Change theme.`}>
      {NAMES[theme.value]}
    </button>
  );
}
