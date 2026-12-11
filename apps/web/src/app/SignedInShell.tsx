import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import type { User } from '@/shared/api/types';
import { tr } from '@/shared/i18n';
import { Brand } from '@/shared/ui/Doodle';
import { ControlIcon } from '@/shared/ui/ControlIcon';
import { writeLastHouseholdId } from '@/shared/household/lastHousehold';
import { HouseholdSwitcher } from './household/HouseholdSwitcher';

export function SignedInShell({ user }: { user: User }) {
  const { pathname, hash, key } = useLocation();
  const [compactHeader, setCompactHeader] = useState(() => window.scrollY > 24);
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  useEffect(() => {
    const onScroll = () => setCompactHeader(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const householdId =
    pathname.match(/^\/households\/([^/]+)(?:\/|$)/)?.[1] ?? null;
  useEffect(() => {
    if (householdId) writeLastHouseholdId(user.id, householdId);
  }, [householdId, user.id]);

  return (
    <div className="shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        {tr('common:skipToContent')}
      </a>
      <header className={`topbar${compactHeader ? ' is-compact' : ''}`}>
        <Link
          className="brand"
          to="/households"
          aria-label={tr('common:lumioHouseholdsTitle')}
        >
          <Brand />
          <span className="brand-tagline">{tr('common:homeStuffHappier')}</span>
        </Link>
        <div className="top-actions">
          <HouseholdSwitcher key={key} householdId={householdId} />
          <small>{user.email}</small>
          <Link
            className="settings-icon-link"
            to="/settings"
            aria-label={tr('common:settings')}
            title={tr('common:settings')}
          >
            <ControlIcon name="setting" />
          </Link>
        </div>
      </header>
      <main className="content" id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
