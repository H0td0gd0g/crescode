import { create } from 'zustand';

export type Theme = 'dark' | 'light';

// boot.js has already resolved the theme onto <html data-theme>.
export const useTheme = create<{ theme: Theme; toggle: () => void }>()((set, get) => ({
  theme: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  toggle: () => {
    const theme = get().theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('crescode.theme', theme);
    } catch {
      // Storage can be blocked; the choice then lasts until reload.
    }
    set({ theme });
  },
}));
