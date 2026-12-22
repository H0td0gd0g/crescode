import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, type ErrorCode } from '../lib/api';
import { enablePassword, login } from '../store/auth';
import { Button } from '../ui/Button';
import { MIN_LENGTH, PasswordField } from './PasswordField';

export function LoginScreen({ setup }: { setup: boolean }) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorCode | 'mismatch' | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (setup && password !== repeat) return setError('mismatch');
    setBusy(true);
    setError(null);
    try {
      await (setup ? enablePassword(password) : login(password));
    } catch (reason) {
      setError(errorCode(reason));
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-0 flex-1 justify-center overflow-y-auto px-4 pt-[18vh]">
      <form onSubmit={submit} className="w-80">
        <h1 className="text-xl font-light">{t(setup ? 'auth.setupTitle' : 'auth.loginTitle')}</h1>
        {setup && <p className="mt-2 text-sub">{t('auth.setupBody')}</p>}
        <PasswordField autoFocus fresh={setup} label={t('auth.password')} value={password} onChange={setPassword} />
        {setup && <PasswordField fresh label={t('auth.repeat')} value={repeat} onChange={setRepeat} />}
        {error && (
          <p role="alert" className="mt-3">
            {error === 'mismatch' ? t('auth.mismatch') : t(`error.${error}`)}
          </p>
        )}
        <Button
          type="submit"
          variant="primary"
          disabled={busy || password.length < (setup ? MIN_LENGTH : 1)}
          className="mt-4 h-8 w-full"
        >
          {t(setup ? 'auth.set' : 'auth.login')}
        </Button>
      </form>
    </main>
  );
}
