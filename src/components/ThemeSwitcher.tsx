import { Moon, Palette, Sparkles, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ThemeId } from '../types';

const THEMES: Array<{ id: ThemeId; label: string; color: string; ring: string; Icon: typeof Sun }> = [
  { id: 'emerald', label: 'Emerald', color: '#0f7a5c', ring: '#dcf3ea', Icon: Sparkles },
  { id: 'midnight', label: 'Midnight', color: '#121a2c', ring: '#e2b14f', Icon: Moon },
  { id: 'sunset', label: 'Sunset', color: '#c2491d', ring: '#fde2d2', Icon: Sun },
];

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useApp();

  if (compact) {
    const next = THEMES[(THEMES.findIndex((t) => t.id === theme) + 1) % THEMES.length];
    const current = THEMES.find((t) => t.id === theme) || THEMES[0];
    return (
      <button
        type="button"
        className="btn sm"
        onClick={() => setTheme(next.id)}
        title={`Theme: ${current.label} (tap to switch to ${next.label})`}
        aria-label="Switch color theme"
      >
        <Palette size={16} />
        <span>{current.label}</span>
      </button>
    );
  }

  return (
    <div className="row" style={{ gap: 6 }} role="group" aria-label="Color theme">
      {THEMES.map(({ id, label, color, ring, Icon }) => {
        const active = theme === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setTheme(id)}
            title={`${label} theme`}
            aria-pressed={active}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 10px',
              borderRadius: 999,
              border: active ? `2px solid ${ring}` : '1px solid rgba(255,255,255,0.18)',
              background: active ? color : 'rgba(255,255,255,0.07)',
              color: '#fff',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Icon size={13} />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
