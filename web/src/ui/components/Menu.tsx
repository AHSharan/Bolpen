import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, IconName } from './Icon';

// One menu for every secondary option, so the screen itself stays calm
// (progressive disclosure). Keyboard: Enter/Space opens, arrows move, Escape closes.

export type MenuItem =
  | { kind: 'label'; text: string }
  | { kind: 'sep' }
  | { kind?: 'item'; text: string; icon?: IconName; meta?: string; onSelect: () => void; testid?: string };

/** With children, they are the button (the student's name) instead of the three dots. */
export function Menu({ items, label = 'More options', up = false, testid, children }: { items: MenuItem[]; label?: string; up?: boolean; testid?: string; children?: ComponentChildren }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const buttons = [...(list.current?.querySelectorAll('button') ?? [])];
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = buttons[(i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length];
        next?.focus();
        e.preventDefault();
      }
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    setTimeout(() => list.current?.querySelector('button')?.focus(), 0);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div class="menu-wrap" ref={wrap}>
      <button class={children ? 'menu-name' : 'icon-btn'} aria-label={children ? undefined : label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} data-testid={testid}>
        {children ?? <Icon name="more" size={20} />}
      </button>
      {open && (
        <div class={`menu${up ? ' up' : ''}`} role="menu" ref={list}>
          {items.map((it, i) => {
            if (it.kind === 'label')
              return (
                <div class="menu-label" key={i}>
                  {it.text}
                </div>
              );
            if (it.kind === 'sep') return <hr key={i} />;
            return (
              <button
                key={i}
                role="menuitem"
                data-testid={it.testid}
                onClick={() => {
                  setOpen(false);
                  it.onSelect();
                }}
              >
                {it.icon && <Icon name={it.icon} />}
                {it.text}
                {it.meta && <span class="meta">{it.meta}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
