import { Link, useSearchParams } from 'react-router';
import type { User } from '@/shared/api/types';
import { tr } from '@/shared/i18n';
import { AppearanceLanguageSection } from './AppearanceLanguageSection';
import { BrowserPushSection } from './BrowserPushSection';
import { HouseholdDangerZone } from './HouseholdDangerZone';
import { HouseholdSettingsSection } from './HouseholdSettingsSection';
import { NotificationPreferencesSection } from './NotificationPreferencesSection';
import { OfflineAppSection } from './OfflineAppSection';
import { SignOutSection } from './SignOutSection';
import { PendingHouseholdDeletionsSection } from './PendingHouseholdDeletionsSection';

export function SettingsPage({
  user,
  onSignOut,
}: {
  user: User;
  onSignOut: () => Promise<void>;
}) {
  const [searchParams] = useSearchParams();
  const householdId = searchParams.get('householdId');

  return (
    <section className="settings-page narrow">
      <div className="settings-heading">
        <div>
          <p className="eyebrow">{tr('common:account')}</p>
          <h1>{tr('common:settings')}</h1>
          <p className="muted">{tr('settings:manageHouseholdShopping')}</p>
        </div>
        <Link
          className="secondary"
          to={
            householdId
              ? `/households/${encodeURIComponent(householdId)}/home`
              : '/households'
          }
        >
          {tr('common:back')}
        </Link>
      </div>
      <nav
        className="settings-jump-links"
        aria-label={tr('settings:settingsSections')}
      >
        <a href="#appearance-settings">{tr('settings:appearance')}</a>
        <a href="#notification-settings">{tr('notifications:notifications')}</a>
        <a href="#push-settings">{tr('notifications:browserPush')}</a>
        <a href="#household-settings">{tr('common:household')}</a>
        <a href="#offline-settings">{tr('settings:offlineApp')}</a>
        <a href="#pending-deletions-settings">
          {tr('settings:pendingDeletionsShort')}
        </a>
      </nav>
      <AppearanceLanguageSection />
      <NotificationPreferencesSection user={user} />
      <BrowserPushSection user={user} />
      <HouseholdSettingsSection />
      <OfflineAppSection />
      <PendingHouseholdDeletionsSection user={user} />
      <HouseholdDangerZone user={user} />
      <SignOutSection onSignOut={onSignOut} />
    </section>
  );
}
