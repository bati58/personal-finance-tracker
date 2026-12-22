import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Settings, UserRound } from 'lucide-react';
import { Avatar } from './Shared';

const options = [
  ['profile', 'Profile', UserRound],
  ['settings', 'Settings', Settings],
  ['logout', 'Log out', LogOut]
];

export default function AccountMenu({ user, busy, onSelect }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const items = useRef([]);
  const start = useRef(0);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    window.addEventListener('hashchange', close);
    items.current[start.current]?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      window.removeEventListener('hashchange', close);
    };
  }, [open]);

  function toggle(index = 0) {
    start.current = index;
    setOpen(!open);
  }

  function closeMenu() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function navigate(event) {
    const index = items.current.indexOf(document.activeElement);
    const last = options.length - 1;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key === 'Tab') {
      closeMenu();
      return;
    }
    const next = {
      Home: 0,
      End: last,
      ArrowDown: index === last ? 0 : index + 1,
      ArrowUp: index === 0 ? last : index - 1
    }[event.key];
    if (typeof next === 'number') {
      event.preventDefault();
      items.current[next]?.focus();
    }
  }

  return (
    <div className="account-menu" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="profile-trigger"
        aria-label={`Profile menu for ${user.name}`}
        aria-haspopup="menu"
        aria-controls={open ? 'account-options' : undefined}
        aria-expanded={open}
        disabled={busy}
        onClick={() => toggle()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            toggle(event.key === 'ArrowUp' ? options.length - 1 : 0);
          }
        }}
      >
        <Avatar name={user.name} />
        <span className="account-name">{busy ? 'Logging out…' : user.name}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="account-popover">
          <div className="menu-identity">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
          <div role="menu" aria-label="Account" id="account-options" onKeyDown={navigate}>
            {options.map(([id, label, Icon], index) => (
              <button
                key={id}
                ref={(node) => {
                  items.current[index] = node;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={id === 'logout' ? 'menu-logout' : undefined}
                onClick={() => {
                  closeMenu();
                  onSelect(id);
                }}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
