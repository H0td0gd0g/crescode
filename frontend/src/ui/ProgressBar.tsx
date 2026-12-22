import { percentText, type Progress } from '../lib/progress';

export function ProgressBar({ value }: { value: Progress }) {
  return (
    <span className="flex items-center gap-2 font-mono text-xs whitespace-nowrap">
      <span aria-hidden className="h-1 w-24 shrink-0 bg-border">
        <span className="block h-full bg-done" style={{ width: `${value.percent ?? 0}%` }} />
      </span>
      <span>
        {value.done}/{value.total}
      </span>
      <span className="min-w-9 text-right">{percentText(value)}</span>
    </span>
  );
}
