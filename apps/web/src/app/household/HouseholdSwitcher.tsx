import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { householdTabTarget } from '@/shared/household/lastHousehold';
import { localizedError, tr } from '@/shared/i18n';
import { Notice } from '@/shared/ui/primitives';
import { useHouseholdsList } from './useHouseholdsList';
import './household-switcher.css';

export function HouseholdSwitcher({
  householdId,
}: {
  householdId: string | null;
}) {
  const households = useHouseholdsList();
  const location = useLocation();
  const navigate = useNavigate();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === location.key;
  const trigger = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLUListElement>(null);
  const panelId = useId();
  const current = households.data?.find(({ id }) => id === householdId);

  useEffect(() => {
    if (!open) return;
    const target =
      panel.current?.querySelector<HTMLElement>('[aria-current="true"]') ??
      panel.current?.querySelector<HTMLElement>('button, a');
    target?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpenAt(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpenAt(null);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div
      className="household-switcher"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpenAt(null);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="secondary household-switcher-trigger"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={tr('common:householdSwitcherLabel')}
        onClick={() => {
          setOpenAt(open ? null : location.key);
          if (!open) void households.refetch();
        }}
      >
        <span>
          {current?.name ??
            (householdId && households.isPending
              ? tr('common:loadingHousehold')
              : tr('common:householdSwitcherChoose'))}
        </span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul id={panelId} className="household-switcher-panel" ref={panel}>
          {households.isError && (
            <li>
              <Notice kind="error">{localizedError(households.error)}</Notice>
            </li>
          )}
          {households.data?.map((household) => (
            <li key={household.id}>
              <button
                type="button"
                aria-current={household.id === householdId ? 'true' : undefined}
                onClick={() => {
                  setOpenAt(null);
                  trigger.current?.focus();
                  if (household.id !== householdId)
                    void navigate(
                      householdTabTarget(location.pathname, household.id),
                    );
                }}
              >
                <span>{household.name}</span>
                {household.id === householdId && (
                  <span aria-hidden="true">✓</span>
                )}
              </button>
            </li>
          ))}
          <li className="household-switcher-manage">
            <Link to="/households" onClick={() => setOpenAt(null)}>
              {tr('common:householdSwitcherCreateManage')}
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
}
