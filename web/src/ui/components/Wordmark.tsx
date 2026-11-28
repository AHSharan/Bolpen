import { navigate } from '../../router';

export function Wordmark({ small = false }: { small?: boolean }) {
  return (
    <a
      class="wordmark"
      href="/"
      onClick={(e) => {
        e.preventDefault();
        navigate('/');
      }}
      style={small ? { fontSize: '0.85rem' } : undefined}
      aria-label="Bolpen home"
    >
      <span class="mark" aria-hidden="true" style={small ? { width: '24px', height: '24px' } : undefined}>
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M5 19l10.5-10.5 3 3L8 22H5v-3z" fill="var(--accent-ink)" />
          <path d="M16.5 7.5l1.8-1.8a1.4 1.4 0 012 0l1 1a1.4 1.4 0 010 2l-1.8 1.8-3-3z" fill="var(--accent-ink)" opacity="0.7" />
        </svg>
      </span>
      Bolpen
    </a>
  );
}
