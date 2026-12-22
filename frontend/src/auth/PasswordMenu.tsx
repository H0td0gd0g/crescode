import { KeyRound, LockKeyhole, LockKeyholeOpen, LogOut } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { changePassword, disablePassword, enablePassword, logout, useAuth } from '../store/auth';
import { IconButton } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Menu, MenuItem } from '../ui/Menu';
import { MIN_LENGTH, PasswordField } from './PasswordField';

type Action = 'set' | 'change' | 'disable';

function PasswordDialog({ action, onClose }: { action: Action; onClose: () => void }) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const chooses = action !== 'disable';
  const asks = action !== 'set';
  const differs = chooses && repeat !== '' && password !== repeat;
  const ready = (!asks || current !== '') && (!chooses || (password.length >= MIN_LENGTH && password === repeat));
  const save = async () => {
    if (action === 'set') await enablePassword(password);
    if (action === 'change') await changePassword(current, password);
    if (action === 'disable') await disablePassword(current);
  };
  return (
    <Dialog
      title={t(action === 'disable' ? 'auth.disableTitle' : `auth.${action}`)}
      confirm={t(action === 'disable' ? 'auth.disable' : 'action.save')}
      canConfirm={ready}
      onConfirm={save}
      onClose={onClose}
    >
      <p className="text-sub">
        {t(action === 'set' ? 'auth.setupBody' : action === 'change' ? 'auth.changeBody' : 'auth.disableBody')}
      </p>
      {asks && <PasswordField autoFocus label={t('auth.current')} value={current} onChange={setCurrent} />}
      {chooses && (
        <>
          <PasswordField autoFocus={!asks} fresh label={t('auth.new')} value={password} onChange={setPassword} />
          <PasswordField fresh label={t('auth.newRepeat')} value={repeat} onChange={setRepeat} />
          {differs && <p className="mt-3">{t('auth.mismatch')}</p>}
        </>
      )}
    </Dialog>
  );
}

export function PasswordMenu() {
  const { t } = useTranslation();
  const opener = useRef<HTMLSpanElement>(null);
  const state = useAuth((s) => s.state);
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const close = useCallback(() => setOpen(false), []);
  if (state !== 'signedIn' && state !== 'off') return null;
  const choose = (next: Action) => () => {
    close();
    setAction(next);
  };
  const box = opener.current?.getBoundingClientRect();
  return (
    <>
      <span ref={opener}>
        <IconButton
          icon={state === 'off' ? LockKeyholeOpen : LockKeyhole}
          label={t('auth.menu')}
          tipEnd
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
      </span>
      {open && box && (
        <Menu label={t('auth.menu')} at={{ x: box.left, y: 46 }} opener={opener.current} onClose={close}>
          {state === 'off' ? (
            <MenuItem icon={LockKeyhole} onSelect={choose('set')}>{t('auth.set')}</MenuItem>
          ) : (
            <>
              <MenuItem icon={LogOut} onSelect={() => { close(); void logout(); }}>{t('auth.logout')}</MenuItem>
              <div className="my-1 border-t border-border" />
              <MenuItem icon={KeyRound} onSelect={choose('change')}>{t('auth.change')}</MenuItem>
              <MenuItem icon={LockKeyholeOpen} onSelect={choose('disable')}>{t('auth.disable')}</MenuItem>
            </>
          )}
        </Menu>
      )}
      {action && <PasswordDialog action={action} onClose={() => setAction(null)} />}
    </>
  );
}
