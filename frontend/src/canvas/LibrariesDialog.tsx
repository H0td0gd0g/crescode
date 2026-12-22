import { FileBraces } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { downloadText } from '../lib/download';
import { findLibraries, librariesJson, setVersion } from '../lib/libraries';
import { useStore } from '../store/design';
import { Button } from '../ui/Button';
import { ListDialog } from '../ui/ListDialog';

/** Every library in the design with its version and the functions that use it. */
export function LibrariesDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { design, project, commit } = useStore();
  const libraries = findLibraries(design);
  const items = libraries.map(({ name, version, usedBy }) => ({
    id: name,
    title: name,
    note: version.trim() || t('libraries.unset'),
    fields: [
      {
        key: 'version',
        label: t('libraries.version'),
        value: version,
        onChange: (value: string) => commit((d) => setVersion(d, name, value), `library:${name}`),
      },
    ],
    rows: [{ label: t('libraries.usedBy'), value: usedBy.map((f) => `${f.name} (${f.file})`).join('\n') }],
  }));
  return (
    <ListDialog
      title={t('libraries.title')}
      message={items.length ? undefined : t('libraries.none')}
      items={items}
      onBlur={() => useStore.setState({ typing: null })}
      onClose={onClose}
      actions={
        <Button
          icon={FileBraces}
          disabled={items.length === 0}
          onClick={() => downloadText('libraries.json', librariesJson(project!.name, design))}
        >
          {t('transfer.exportJson')}
        </Button>
      }
    />
  );
}
