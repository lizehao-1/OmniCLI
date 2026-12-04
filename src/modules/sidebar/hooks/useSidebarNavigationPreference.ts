import { useCallback, useState } from 'react';

/** Keeps sidebar navigation usable even when storage is disabled or contains an obsolete value. */
export function useSidebarNavigationPreference<T extends string>(key: string, options: readonly T[], fallback: T) {
  // The chosen view or filter drives navigation; only an explicit change updates storage.
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key);
      return options.find(option => option === stored) ?? fallback;
    } catch { return fallback; }
  });
  const change = useCallback((next: T) => {
    setValue(next);
    try { localStorage.setItem(key, next); } catch { /* Keep the in-memory preference. */ }
  }, [key]);
  return [value, change] as const;
}
