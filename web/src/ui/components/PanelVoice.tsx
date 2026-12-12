import { useEffect } from 'preact/hooks';
import { HELP_HINT, panelSaid, SETTINGS_HINT } from '../../state/settings-voice';
import './panel-voice.css';

/**
 * At the top of Settings and Help while they are open: what can be said, then what was heard and
 * what it did. The exam's own bar is covered by the panel, so this is where the student looks.
 */
export function PanelVoice({ panel }: { panel: 'settings' | 'help' }) {
  // What was said to a panel opened earlier is not news in this one.
  useEffect(() => {
    if (panelSaid.peek() && Date.now() - panelSaid.peek()!.at > 1500) panelSaid.value = null;
    return () => void (panelSaid.value = null);
  }, []);
  const said = panelSaid.value;
  const hint = panel === 'settings' ? SETTINGS_HINT : HELP_HINT;
  return (
    <p class={`panel-voice${said && !said.ok ? ' miss' : ''}`} role="status" data-testid="panel-voice">
      {said && said.text !== hint ? `Heard "${said.heard}" → ${said.text}` : hint}
    </p>
  );
}
