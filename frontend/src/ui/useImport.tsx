import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, type ErrorCode } from '../lib/api';
import { importProject } from '../store/projects';
import { Dialog } from './Dialog';

/** Render `element` somewhere, and call `choose` from a click. */
export function useImport() {
  const { t } = useTranslation();
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const choose = () => picker.current?.click();

  const load = async (file: File | undefined) => {
    if (!file) return;
    try {
      await importProject(await file.text());
    } catch (reason) {
      setError(errorCode(reason));
    }
  };

  const element = (
    <>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ''; // so the same file can be chosen again
          void load(file);
        }}
      />
      {error && (
        <Dialog
          title={t('transfer.failed')}
          confirm={t('transfer.chooseAnother')}
          onConfirm={async () => choose()}
          onClose={() => setError(null)}
        >
          <p className="text-sub">{t(`error.${error}`)}</p>
        </Dialog>
      )}
    </>
  );
  return { choose, element };
}
