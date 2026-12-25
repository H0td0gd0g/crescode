import { Moon, Sun, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { setLanguage, type Language } from '../i18n';
import { progress } from '../lib/progress';
import { flush, needsReload } from '../store/autosave';
import { useStore } from '../store/design';
import { showHome, start } from '../store/projects';
import { useTheme } from '../store/theme';
import { Button, Icon, IconButton } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import { PasswordMenu } from '../auth/PasswordMenu';
import { ProjectMenu } from './ProjectMenu';
import { TransferMenu } from './TransferMenu';

function SaveStatus() {
  const { t } = useTranslation();
  const save = useStore((s) => s.save);
  const ready = useStore((s) => s.phase.kind === 'ready');
  if (!ready) return null;
  if (save.kind !== 'failed') {
    return (
      <span role="status" className="text-xs whitespace-nowrap text-sub">
        {t(`save.${save.kind}`)}
      </span>
    );
  }
  const reload = needsReload(save.code);
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <Icon of={TriangleAlert} />
      <span role="alert">
        {t('save.failed')} <span className="text-sub">{t(`error.${save.code}`)}</span>
      </span>
      <Button variant="primary" onClick={() => void (reload ? start() : flush())}>
        {t(reload ? 'app.reload' : 'app.retry')}
      </Button>
    </span>
  );
}

function ViewSwitch() {
  const { t } = useTranslation();
  const view = useStore((s) => s.view);
  const ready = useStore((s) => s.phase.kind === 'ready');
  if (!ready) return null;
  return (
    <nav aria-label={t('view.label')} className="flex h-full shrink-0">
      {(['canvas', 'list'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-current={view === v ? 'page' : undefined}
          onClick={() => useStore.setState({ view: v, inside: null })}
          className={`h-full border-y-2 border-t-transparent px-3 whitespace-nowrap transition-colors ${
            view === v ? 'border-b-accent' : 'border-b-transparent text-sub hover:text-text'
          }`}
        >
          {t(`view.${v}`)}
        </button>
      ))}
    </nav>
  );
}

function TotalProgress() {
  const { t } = useTranslation();
  const ready = useStore((s) => s.phase.kind === 'ready');
  const functions = useStore((s) => s.design.functions);
  if (!ready) return null;
  return (
    <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
      <span className="text-xs text-sub">{t('progress.label')}</span>
      <ProgressBar value={progress(functions)} />
    </div>
  );
}

function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  return (
    <div role="group" aria-label={t('language.label')} className="flex rounded-sm border border-border">
      {(['ja', 'en'] satisfies Language[]).map((language) => {
        const active = i18n.language === language;
        return (
          <button
            key={language}
            type="button"
            lang={language}
            aria-pressed={active}
            onClick={() => setLanguage(language)}
            className={`h-6 px-2 text-xs transition-colors ${active ? 'bg-hover text-text' : 'text-sub hover:text-text'}`}
          >
            {t(`language.${language}`)}
          </button>
        );
      })}
    </div>
  );
}

export function Header({ locked = false }: { locked?: boolean }) {
  const { t } = useTranslation();
  const { theme, toggle } = useTheme();
  const home = useStore((s) => s.view === 'home') || locked;
  const ready = useStore((s) => s.phase.kind === 'ready') && !locked;
  return (
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-border bg-panel px-2">
      <button
        type="button"
        aria-label={t('home.open')}
        data-tip={home ? undefined : t('home.open')}
        aria-current={home && !locked ? 'page' : undefined}
        disabled={!ready}
        onClick={() => void showHome()}
        className="-mr-3 flex size-9 shrink-0 items-center justify-center rounded-sm transition-colors enabled:hover:bg-hover"
      >
        <img src="/icon.svg" alt="" width={28} height={28} />
      </button>
      {home ? (
        <span className="px-2 text-xl font-light">{t('app.name')}</span>
      ) : (
        <>
          <ProjectMenu />
          <ViewSwitch />
          <TotalProgress />
        </>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-3">
        {!locked && <SaveStatus />}
        {!home && <TransferMenu />}
        <LanguageSwitch />
        <IconButton
          icon={theme === 'dark' ? Sun : Moon}
          label={t(theme === 'dark' ? 'theme.toLight' : 'theme.toDark')}
          tipEnd
          onClick={toggle}
        />
        {!locked && <PasswordMenu />}
      </div>
    </header>
  );
}
