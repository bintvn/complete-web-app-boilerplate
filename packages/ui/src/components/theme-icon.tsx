import { Moon, Sun } from 'lucide-react';

/** Shows the icon for the theme that will be activated. */
export function ThemeIcon({ theme }: { theme: 'light' | 'dark' }) {
  return theme === 'light' ? (
    <Sun aria-hidden="true" />
  ) : (
    <Moon aria-hidden="true" />
  );
}
