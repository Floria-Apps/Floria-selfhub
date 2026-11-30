import { memo, useState } from 'react';
import { ActionButton, Section, type Translate } from '@/views/shared/types';
import { Icon } from '@/components/ui/icon';
import { TextField } from '@/components/ui';

type GroupsSectionProps = {
  groups: string[];
  t: Translate;
  onCreateGroup: (group: string) => void;
  onRemoveGroup: (group: string) => void;
  searchQuery?: string;
};

const GroupItem = memo(function GroupItem({
  g,
  t,
  onRemoveGroup,
}: {
  g: string;
  t: Translate;
  onRemoveGroup: (group: string) => void;
}) {
  return (
    <li className="bg-surface-container flex min-w-0 items-center gap-2 rounded-xl px-3 py-2">
      <Icon icon="material-symbols:folder-rounded" size={18} />
      <span className="min-w-0 flex-1 wrap-break-word">{g}</span>
      <ActionButton
        icon="material-symbols:delete-rounded"
        title={t('settings.removeGroup', { name: g })}
        onClick={() => onRemoveGroup(g)}
      />
    </li>
  );
});

export function GroupsSection({
  groups,
  t,
  onCreateGroup,
  onRemoveGroup,
  searchQuery = '',
}: GroupsSectionProps) {
  const [newGroup, setNewGroup] = useState('');
  const isSearching = searchQuery.trim().length > 0;

  const onCreateClick = () => {
    if (newGroup.trim()) {
      onCreateGroup(newGroup.trim());
      setNewGroup('');
    }
  };

  const filteredGroups = isSearching
    ? groups.filter((g) => g.toLowerCase().includes(searchQuery.toLowerCase()))
    : groups;

  return (
    <Section
      id="settings-groups"
      title={t('settings.groups')}
      icon="material-symbols:folder-rounded"
      hideHeader
    >
      <p className="text-on-surface-variant text-sm wrap-break-word">{t('settings.groupsDesc')}</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <TextField
            label={t('settings.newGroup')}
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onCreateClick();
              }
            }}
            maxLength={40}
            placeholder={t('settings.groupPlaceholder')}
          />
        </div>
        <ActionButton
          icon="material-symbols:create-new-folder-rounded"
          className="bg-primary text-on-primary"
          disabled={!newGroup.trim()}
          onClick={onCreateClick}
        >
          {t('settings.createGroup')}
        </ActionButton>
      </div>
      {filteredGroups.length === 0 ? (
        <p className="text-on-surface-variant mt-3 text-sm wrap-break-word">
          {isSearching
            ? t('settings.noResultsDesc', { query: searchQuery })
            : t('settings.servicesEmpty')}
        </p>
      ) : (
        <ul className="mt-3 flex min-w-0 flex-col gap-2" role="list">
          {filteredGroups.map((g) => (
            <GroupItem key={g} g={g} t={t} onRemoveGroup={onRemoveGroup} />
          ))}
        </ul>
      )}
    </Section>
  );
}
