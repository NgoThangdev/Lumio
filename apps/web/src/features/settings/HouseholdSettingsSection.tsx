import type { ReactNode } from 'react';
import { tr } from '@/shared/i18n';
import { Card } from '@/shared/ui/primitives';
import { CatalogManagement } from './CatalogManagement';
import { CategoryInventoryDefaults } from './CategoryInventoryDefaults';
import { CategorySectionSettings } from './CategorySectionSettings';
import { HouseholdShoppingDefaults } from './HouseholdShoppingDefaults';
import { HouseholdNameEditor } from './HouseholdNameEditor';
import { HouseholdInventoryDefaults } from './HouseholdInventoryDefaults';
import type { Household } from '@/shared/api/types';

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

export function HouseholdSettingsSection({
  household: selected,
  children,
}: {
  household: Household;
  children: ReactNode;
}) {
  return (
    <section id="household-settings" className="settings-scope">
      <Card className="household-shopping-settings">
        <h2>{selected.name}</h2>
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
      </Card>
      {children}
      {selected.role === 'ADMIN' && (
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
