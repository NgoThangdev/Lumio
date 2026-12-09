import type { ReactNode } from 'react';
import { localizedError, tr } from '@/shared/i18n';
import { Button, Card, Notice } from '@/shared/ui/primitives';
import { CatalogManagement } from './CatalogManagement';
import { CategoryInventoryDefaults } from './CategoryInventoryDefaults';
import { CategorySectionSettings } from './CategorySectionSettings';
import { HouseholdShoppingDefaults } from './HouseholdShoppingDefaults';
import { HouseholdNameEditor } from './HouseholdNameEditor';
import { HouseholdInventoryDefaults } from './HouseholdInventoryDefaults';
import { useSettingsHousehold } from './useSettingsHousehold';

function SettingsDisclosure({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="settings-disclosure">
      <summary>{title}</summary>
      <div className="settings-disclosure-content">{children}</div>
    </details>
  );
}

export function HouseholdSettingsSection() {
  const { households, requestedId, selected, chooseHousehold } =
    useSettingsHousehold();

  return (
    <section id="household-settings" className="settings-scope">
      <div className="settings-scope-heading">
        <p className="eyebrow">{tr('settings:householdSpecific')}</p>
        <h2>{tr('settings:householdSettings')}</h2>
      </div>
      <Card className="household-shopping-settings">
        {households.isPending && (
          <p role="status">{tr('common:loadingHouseholds')}</p>
        )}
        {households.isError && (
          <>
            <Notice kind="error">
              {tr('settings:householdsLoaded')}{' '}
              {localizedError(households.error)}
            </Notice>
            <Button
              variant="secondary"
              onClick={() => void households.refetch()}
            >
              {tr('settings:retryHouseholds')}
            </Button>
          </>
        )}
        {households.data?.length === 0 && (
          <p className="muted">{tr('settings:joinCreateHousehold')}</p>
        )}
        {households.data && households.data.length > 0 && (
          <>
            <label>
              {tr('common:household')}
              <select
                value={selected?.id ?? ''}
                onChange={(event) => chooseHousehold(event.target.value)}
              >
                <option value="">{tr('common:chooseHousehold')}</option>
                {households.data.map((entry) => (
                  <option value={entry.id} key={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </label>
            {requestedId && !selected && (
              <Notice kind="error">
                {tr('settings:householdAvailableAccount')}
              </Notice>
            )}
            {!requestedId && (
              <p className="muted">{tr('settings:chooseHouseholdView')}</p>
            )}
            {selected && (
              <>
                <p className="muted">
                  {tr('settings:yourRole', {
                    role:
                      selected.role === 'ADMIN'
                        ? tr('common:admin')
                        : tr('settings:memberViewOnly'),
                  })}
                </p>
                {selected.role === 'ADMIN' && (
                  <HouseholdNameEditor
                    key={`${selected.id}-${selected.name}`}
                    household={selected}
                  />
                )}
              </>
            )}
          </>
        )}
      </Card>
      {selected && (
        <>
          <SettingsDisclosure title={tr('settings:shoppingDefaultsTitle')}>
            <HouseholdShoppingDefaults key={selected.id} household={selected} />
          </SettingsDisclosure>
          <SettingsDisclosure title={tr('settings:householdInventoryDefaults')}>
            <HouseholdInventoryDefaults
              key={`${selected.id}-inventory-defaults`}
              household={selected}
            />
          </SettingsDisclosure>
          <SettingsDisclosure title={tr('settings:manageCatalogCategory')}>
            <p className="muted">{tr('settings:renameRemoveCatalog')}</p>
            <CatalogManagement
              key={`${selected.id}-catalog`}
              household={selected}
            />
            <CategorySectionSettings
              key={`${selected.id}-sections`}
              household={selected}
            />
            <CategoryInventoryDefaults household={selected} />
          </SettingsDisclosure>
        </>
      )}
    </section>
  );
}
