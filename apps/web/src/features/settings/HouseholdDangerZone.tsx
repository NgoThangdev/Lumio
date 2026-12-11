import type { Household, User } from '@/shared/api/types';
import { tr } from '@/shared/i18n';
import { HouseholdDeletionSection } from './HouseholdDeletionSection';

/** Admin-only, collapsed deletion area for the current household. */
export function HouseholdDangerZone({
  user,
  household: selected,
}: {
  user: User;
  household: Household;
}) {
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
