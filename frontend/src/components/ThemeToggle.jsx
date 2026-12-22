import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const key = 'folio.theme';
const deviceTheme = () =>
  window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || deviceTheme());
  const dark = theme === 'dark';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const sync = () => {
      const preference = localStorage.getItem(key);
      const next = ['light', 'dark'].includes(preference) ? preference : deviceTheme();
      document.documentElement.dataset.theme = next;
      setTheme(next);
    };
    window.addEventListener('storage', sync);
    media?.addEventListener('change', sync);
    return () => {
      window.removeEventListener('storage', sync);
      media?.removeEventListener('change', sync);
    };
  }, []);

  function toggle() {
    const next = dark ? 'light' : 'dark';
    localStorage.setItem(key, next);
    document.documentElement.dataset.theme = next;
    setTheme(next);
  }

  return (
    <button
      type="button"
      className="icon-button theme-toggle"
      title={label}
      aria-label={label}
      onClick={toggle}
    >
      {dark ? <Sun size={19} /> : <Moon size={18} />}
    </button>
  );
}
