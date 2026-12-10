import type { User } from '@/shared/api/types';
import { useHousehold } from '@/shared/household/HouseholdContext';
import { HouseholdSettingsSection } from '../settings/HouseholdSettingsSection';
import { HouseholdDangerZone } from '../settings/HouseholdDangerZone';
import { HouseholdMembersPage } from './HouseholdMembersPage';

export function HouseholdManagePage({ user }: { user: User }) {
  const household = useHousehold();
  return (
    <div className="settings-page narrow">
      <HouseholdSettingsSection household={household}>
        <HouseholdMembersPage user={user} />
      </HouseholdSettingsSection>
      <HouseholdDangerZone household={household} user={user} />
    </div>
  );
}
