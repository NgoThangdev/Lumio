import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useHousehold } from '@/shared/household/HouseholdContext';
import { tr } from '@/shared/i18n';
import { Doodle } from '@/shared/ui/Doodle';
import { ControlIcon } from '@/shared/ui/ControlIcon';

export function HouseholdShell({ children }: { children: ReactNode }) {
  const household = useHousehold();
  const { pathname } = useLocation();
  const home = pathname.endsWith('/home');
  const meals = /\/meals(?:\/|$)/.test(pathname);
  const shopping = pathname.includes('/shopping');
  const tripDetail =
    shopping &&
    !pathname.endsWith('/quick-purchase') &&
    /\/shopping\/[^/]+$/.test(pathname);
  const item = pathname.match(/\/inventory\/([^/]+)$/);
  const locationCheck = pathname.includes('/locations/');
  const members =
    pathname.endsWith('/members') ||
    pathname.endsWith('/manage') ||
    pathname.includes('/manage/');
  const base = `/households/${household.id}`;
  const navigation = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const nav = navigation.current;
    if (!nav) return;
    const root = document.documentElement;
    const updateOffset = () => {
      // The measured fixed bar already includes its safe-area padding.
      const height =
        getComputedStyle(nav).position === 'fixed'
          ? Math.max(0, window.innerHeight - nav.getBoundingClientRect().top)
          : 0;
      root.style.setProperty('--snackbar-navigation-height', `${height}px`);
    };
    updateOffset();
    const observer = new ResizeObserver(updateOffset);
    observer.observe(nav);
    window.addEventListener('resize', updateOffset);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateOffset);
      root.style.removeProperty('--snackbar-navigation-height');
    };
  }, [home]);

  return (
    <>
      {!home && !tripDetail && !locationCheck && (
        <div
          className={`workspace-heading${item ? ' workspace-heading-detail' : ''}`}
        >
          <div>
            <Link className="link household-link" to="/households">
              {tr('common:households3')}
            </Link>
            <p className="eyebrow">{household.name}</p>
            {!item && (
              <h1>
                {meals
                  ? tr('meals:title')
                  : home
                    ? tr('common:home')
                    : shopping
                      ? tr('common:shopping2')
                      : locationCheck
                        ? tr('common:locationCheck')
                        : members
                          ? tr('common:householdTab')
                          : tr('common:inventory')}
              </h1>
            )}
            {!item && (
              <p className="page-subtitle">
                {meals
                  ? tr('meals:subtitle')
                  : home
                    ? tr('common:calmerWayCare')
                    : shopping
                      ? tr('common:littlePlanningHappier')
                      : members
                        ? tr('common:manageSharesHousehold')
                        : tr('common:sHomeNeeds')}
              </p>
            )}
          </div>
          {item ? (
            <Link className="secondary" to={`${base}/inventory`}>
              {tr('common:allItems')}
            </Link>
          ) : meals ? (
            <Doodle kind="meal" className="heading-doodle" />
          ) : household.role === 'ADMIN' && !members ? (
            <Link
              className="secondary members-link"
              to={`${base}/manage`}
              aria-label={tr('common:membersInvites')}
              title={tr('common:membersInvites')}
            >
              <ControlIcon name="adduser" />
            </Link>
          ) : (
            <Doodle
              kind={shopping ? 'basket' : 'inventory'}
              className="heading-doodle"
            />
          )}
        </div>
      )}
      <nav
        ref={navigation}
        className={`workspace-nav${home ? ' home-nav' : ''}`}
        aria-label={tr('common:householdSectionsTitle')}
      >
        <Link
          className={home ? 'selected' : ''}
          aria-current={home ? 'page' : undefined}
          to={`${base}/home`}
        >
          <ControlIcon name="homeicon" />
          <span>{tr('common:home')}</span>
        </Link>
        <Link
          className={!home && !meals && !shopping && !members ? 'selected' : ''}
          aria-current={
            !home && !meals && !shopping && !members ? 'page' : undefined
          }
          to={`${base}/inventory`}
        >
          <ControlIcon name="clipboard" />
          <span>{tr('common:inventory')}</span>
        </Link>
        <Link
          className={meals ? 'selected' : ''}
          aria-current={meals ? 'page' : undefined}
          to={`${base}/meals`}
        >
          <ControlIcon name="meal" />
          <span>{tr('meals:title')}</span>
        </Link>
        <Link
          className={shopping ? 'selected' : ''}
          aria-current={shopping ? 'page' : undefined}
          to={`${base}/shopping`}
        >
          <ControlIcon name="shoppingcart" />
          <span>{tr('common:shopping2')}</span>
        </Link>
        <Link
          to={`${base}/manage`}
          className={members ? 'selected' : ''}
          aria-current={members ? 'page' : undefined}
        >
          <ControlIcon name="warehouse" />
          <span>{tr('common:householdTab')}</span>
        </Link>
      </nav>
      {children}
    </>
  );
}
