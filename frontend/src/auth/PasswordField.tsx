export const MIN_LENGTH = 8;

export function PasswordField({ label, value, onChange, fresh, autoFocus }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** A password being chosen, so password managers offer to make and save one. */
  fresh?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <label className="mt-3 block text-sub">
      {label}
      <input
        type="password"
        autoFocus={autoFocus}
        autoComplete={fresh ? 'new-password' : 'current-password'}
        value={value}
        maxLength={1000}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-8 w-full rounded-sm border border-field-border bg-field px-2 text-text"
      />
    </label>
  );
}
