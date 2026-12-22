import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, type ErrorCode } from '../lib/api';
import { enablePassword, login, skipPassword } from '../store/auth';
import { Button } from '../ui/Button';
import { MIN_LENGTH, PasswordField } from './PasswordField';

export function LoginScreen({ setup }: { setup: boolean }) {
  const { t } = useTranslation();
  /** A new installation first asks whether to use a password at all. */
  const [asking, setAsking] = useState(setup);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorCode | 'mismatch' | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError(errorCode(reason));
      setBusy(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (setup && password !== repeat) return setError('mismatch');
    void run(() => (setup ? enablePassword(password) : login(password)));
  };
  const alert = error && (
    <p role="alert" className="mt-3">
      {error === 'mismatch' ? t('auth.mismatch') : t(`error.${error}`)}
    </p>
  );

  if (asking) {
    return (
      <main className="flex min-h-0 flex-1 justify-center overflow-y-auto px-4 pt-[18vh]">
        <div className="w-80">
          <h1 className="text-xl font-light">{t('auth.askTitle')}</h1>
          <p className="mt-2 text-sub">{t('auth.askBody')}</p>
          {alert}
          <div className="mt-4 flex gap-2">
            <Button variant="primary" disabled={busy} className="h-8 flex-1" onClick={() => setAsking(false)}>
              {t('auth.yes')}
            </Button>
            <Button disabled={busy} className="h-8 flex-1 border border-field-border" onClick={() => void run(skipPassword)}>
              {t('auth.no')}
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-0 flex-1 justify-center overflow-y-auto px-4 pt-[18vh]">
      <form onSubmit={submit} className="w-80">
        <h1 className="text-xl font-light">{t(setup ? 'auth.setupTitle' : 'auth.loginTitle')}</h1>
        {setup && <p className="mt-2 text-sub">{t('auth.setupBody')}</p>}
        <PasswordField autoFocus fresh={setup} label={t('auth.password')} value={password} onChange={setPassword} />
        {setup && <PasswordField fresh label={t('auth.repeat')} value={repeat} onChange={setRepeat} />}
        {alert}
        <Button
          type="submit"
          variant="primary"
          disabled={busy || password.length < (setup ? MIN_LENGTH : 1)}
          className="mt-4 h-8 w-full"
        >
          {t(setup ? 'auth.set' : 'auth.login')}
        </Button>
        {setup && (
          <Button
            disabled={busy}
            className="mt-2 h-8 w-full"
            onClick={() => {
              setError(null);
              setAsking(true);
            }}
          >
            {t('auth.back')}
          </Button>
        )}
      </form>
    </main>
  );
}
