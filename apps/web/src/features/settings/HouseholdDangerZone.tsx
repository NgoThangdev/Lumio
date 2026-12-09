import type { User } from '@/shared/api/types';
import { tr } from '@/shared/i18n';
import { HouseholdDeletionSection } from './HouseholdDeletionSection';
import { useSettingsHousehold } from './useSettingsHousehold';

/** Admin-only, collapsed deletion area for the household selected in Settings. */
export function HouseholdDangerZone({ user }: { user: User }) {
  const { selected } = useSettingsHousehold();
  if (selected?.role !== 'ADMIN') return null;

  return (
    <section id="danger-zone-settings" className="settings-scope">
      <div className="settings-scope-heading">
        <p className="eyebrow">{selected.name}</p>
        <h2>{tr('settings:dangerZone')}</h2>
      </div>
      <details className="settings-disclosure settings-danger">
        <summary>{tr('settings:householdDeletion')}</summary>
        <div className="settings-disclosure-content">
          <HouseholdDeletionSection
            key={`${selected.id}-deletion`}
            household={selected}
            user={user}
          />
        </div>
      </details>
    </section>
  );
}
