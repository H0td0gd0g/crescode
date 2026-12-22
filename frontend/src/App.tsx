import { TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Canvas } from './canvas/Canvas';
import { Header } from './header/Header';
import { Panel } from './panel/Panel';
import { Home } from './home/Home';
import { ListView } from './list/ListView';
import { useStore } from './store/design';
import { start } from './store/projects';
import { Button, Icon } from './ui/Button';
import { useShortcuts } from './useShortcuts';

/** Appears only when loading takes long enough to notice. */
function Loading() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 200);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <main role="status" className="flex flex-1 flex-col items-center justify-center gap-3 text-sub">
      {visible && (
        <>
          <img src="/icon.svg" alt="" width={48} height={48} />
          {t('app.loading')}
        </>
      )}
    </main>
  );
}

export function App() {
  const { t } = useTranslation();
  const phase = useStore((s) => s.phase);
  const view = useStore((s) => s.view);
  const name = useStore((s) => s.project?.name);
  const projectId = useStore((s) => s.project?.id);
  useShortcuts();
  useEffect(() => {
    if (name) document.title = view === 'home' ? t('app.name') : name;
  }, [name, view, t]);

  return (
    <div className="flex h-full flex-col">
      <Header />
      {phase.kind === 'loading' && <Loading />}
      {phase.kind === 'ready' && view === 'home' && <Home />}
      {phase.kind === 'ready' && view !== 'home' && (
        <div className="flex min-h-0 flex-1">
          {view === 'canvas' ? <Canvas /> : <ListView key={projectId} />}
          <Panel />
        </div>
      )}
      {phase.kind === 'failed' && (
        <main className="flex flex-1 flex-col items-center justify-center gap-3">
          <p role="alert" className="flex items-center gap-2">
            <Icon of={TriangleAlert} />
            {t(`error.${phase.code}`)}
          </p>
          <Button variant="primary" onClick={() => void start()}>
            {t('app.retry')}
          </Button>
        </main>
      )}
    </div>
  );
}
