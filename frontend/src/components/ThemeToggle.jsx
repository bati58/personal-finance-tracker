import { Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

const key = 'folio.theme';
const deviceTheme = () =>
  window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || deviceTheme());
  const [preference, setPreference] = useState(() => localStorage.getItem(key) || 'system');

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const sync = () => {
      const saved = localStorage.getItem(key);
      const next = ['light', 'dark'].includes(saved) ? saved : deviceTheme();
      document.documentElement.dataset.theme = next;
      setPreference(saved || 'system');
      setTheme(next);
    };
    window.addEventListener('folio:theme', sync);
    window.addEventListener('storage', sync);
    media?.addEventListener('change', sync);
    return () => {
      window.removeEventListener('folio:theme', sync);
      window.removeEventListener('storage', sync);
      media?.removeEventListener('change', sync);
    };
  }, []);

  function choose(next) {
    if (next === 'system') localStorage.removeItem(key);
    else localStorage.setItem(key, next);
    window.dispatchEvent(new Event('folio:theme'));
  }
  return { theme, preference, choose };
}

export function ThemePicker() {
  const { preference, choose } = useTheme();
  return (
    <fieldset className="segmented theme-picker" aria-label="Appearance">
      {[
        [Sun, 'Light'],
        [Moon, 'Dark'],
        [Monitor, 'System']
      ].map(([Icon, name]) => (
        <button
          type="button"
          key={name}
          aria-pressed={preference === name.toLowerCase()}
          onClick={() => choose(name.toLowerCase())}
        >
          <Icon size={16} />
          {name}
        </button>
      ))}
    </fieldset>
  );
}

export default function ThemeToggle() {
  const { theme, choose } = useTheme();
  const dark = theme === 'dark';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <button
      type="button"
      className="icon-button theme-toggle"
      title={label}
      aria-label={label}
      onClick={() => choose(dark ? 'light' : 'dark')}
    >
      {dark ? <Sun size={19} /> : <Moon size={18} />}
    </button>
  );
}
