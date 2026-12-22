import { useEffect } from 'react';
import { remove } from './canvas/actions';
import { isInside, useAuth } from './store/auth';
import { useStore } from './store/design';

/** Undo, redo and delete, for both the canvas and the list. */
export function useShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      // Text fields have an undo of their own. Lists and checkboxes do not.
      if (target.closest('input:not([type=checkbox]), textarea, dialog')) return;
      const { undo, redo, selection, view } = useStore.getState();
      if (view === 'home' || !isInside(useAuth.getState().state)) return; // the open design is out of sight
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) redo();
        else undo();
      } else if ((key === 'delete' || key === 'backspace') && selection.size) {
        if (target.closest('[data-panel], input, select')) return;
        event.preventDefault();
        remove(selection);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
