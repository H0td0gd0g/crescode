import { useEffect, useRef } from 'react';
import { rename } from '../lib/operations';
import { useStore } from '../store/design';

/** A name on the canvas that turns into an input while it is being edited. */
export function ItemName({ id, name, label }: { id: string; name: string; label: string }) {
  const editing = useStore((s) => s.editing === id);
  const finish = useStore((s) => s.finishNaming);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    // A new node becomes focusable one frame after React Flow places it.
    const frame = requestAnimationFrame(() => {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [editing]);

  if (!editing) {
    return (
      <span title={name} className="min-w-0 flex-1 truncate font-mono text-[13px]">
        {name}
      </span>
    );
  }
  return (
    <input
      ref={input}
      aria-label={label}
      defaultValue={name}
      maxLength={200}
      spellCheck={false}
      onBlur={(event) => {
        const value = event.target.value;
        if (useStore.getState().editing === id) finish((d) => rename(d, id, value));
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') finish();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      className="nodrag nopan h-6 min-w-0 flex-1 rounded-sm border border-accent bg-field px-1 font-mono text-[13px] text-text outline-none"
    />
  );
}
