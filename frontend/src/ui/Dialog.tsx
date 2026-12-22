import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, type ErrorCode } from '../lib/api';
import { Button } from './Button';

interface DialogProps {
  title: string;
  confirm: string;
  /** Rejecting keeps the dialog open and shows why. */
  onConfirm: () => Promise<void>;
  onClose: () => void;
  canConfirm?: boolean;
  /** Only informs, so there is nothing to cancel. */
  notice?: boolean;
  children: ReactNode;
}

export function Dialog({ title, confirm, onConfirm, onClose, canConfirm = true, notice, children }: DialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);

  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !canConfirm) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (reason) {
      setError(errorCode(reason));
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onKeyDown={(event) => event.stopPropagation()}
      className="m-auto w-[440px] rounded-md border border-field-border bg-panel p-0 text-text backdrop:bg-scrim"
    >
      <form onSubmit={submit}>
        <div className="p-5">
          <h2 id="dialog-title" className="mb-3 text-[15px] leading-6 font-semibold [overflow-wrap:anywhere]">
            {title}
          </h2>
          {children}
          {error && (
            <p role="alert" className="mt-3">
              {t(`error.${error}`)}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
          {!notice && (
            <Button onClick={onClose} disabled={busy}>
              {t('action.cancel')}
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={busy || !canConfirm} className="min-w-20">
            {confirm}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
