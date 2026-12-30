import { useState } from 'react';
import { ActionButton, Section, type Translate } from '@/views/shared/types';
import { Textarea } from '@/components/ui';

type DataSectionProps = {
  t: Translate;
  onExport: () => void;
  onReset: () => void;

  onImport: (text: string) => Promise<boolean>;
  onConfirmRemoveAll: () => void;
};

export function DataSection({
  t,
  onExport,
  onReset,
  onImport,
  onConfirmRemoveAll,
}: DataSectionProps) {
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);

  return (
    <Section
      id="settings-data"
      title={t('settings.data')}
      icon="material-symbols:database-rounded"
      hideHeader
    >
      <div className="flex flex-wrap gap-3">
        <ActionButton icon="material-symbols:content-copy-rounded" onClick={onExport}>
          {t('settings.exportBtn')}
        </ActionButton>
        <ActionButton icon="material-symbols:restart-alt-rounded" onClick={onReset}>
          {t('settings.resetPrefsBtn')}
        </ActionButton>
        <ActionButton
          icon="material-symbols:delete-forever-rounded"
          className="bg-error-container text-on-error-container"
          onClick={onConfirmRemoveAll}
        >
          {t('settings.removeAll')}
        </ActionButton>
      </div>
      <Textarea
        label={t('settings.import')}
        value={importText}
        onChange={(e) => setImportText(e.target.value)}
        rows={4}
        className="font-mono text-xs [overflow-wrap:anywhere]"
        placeholder={t('settings.importPlaceholder')}
        wrap="soft"
      />
      <div className="mt-2 flex justify-end">
        <ActionButton
          icon="material-symbols:upload-rounded"
          disabled={!importText.trim() || importing}
          onClick={async () => {
            setImporting(true);
            try {
              if (await onImport(importText)) setImportText('');
            } finally {
              setImporting(false);
            }
          }}
        >
          {t('settings.importBtn')}
        </ActionButton>
      </div>
    </Section>
  );
}
