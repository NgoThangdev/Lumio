import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useHousehold } from '@/shared/household/HouseholdContext';
import { tr } from '@/shared/i18n';
import { Button, Card } from '@/shared/ui/primitives';
import {
  CatalogKindPanel,
  catalogLabels,
  catalogKinds,
} from './CatalogKindPanel';
import './catalog.css';

export function CatalogManagePage() {
  const household = useHousehold();
  const [params, setParams] = useSearchParams();
  const value = params.get('tab');
  const kind = catalogKinds.find((entry) => entry === value) ?? 'categories';
  useEffect(() => {
    if (value !== kind) setParams({ tab: kind }, { replace: true });
  }, [value, kind, setParams]);
  return (
    <div className="catalog-page narrow field-stack">
      <Link
        className="link min-h-11 inline-flex items-center"
        to={`/households/${household.id}/manage`}
      >
        {tr('settings:catalogBack')}
      </Link>
      <Card>
        <h2>{tr('settings:catalogTitle')}</h2>
        {household.role !== 'ADMIN' && (
          <p className="muted">{tr('settings:onlyHouseholdAdmin5')}</p>
        )}
        <div
          role="tablist"
          aria-label={tr('settings:catalogTitle')}
          className="catalog-tabs"
        >
          {catalogKinds.map((tab, index) => (
            <Button
              key={tab}
              role="tab"
              id={`catalog-tab-${tab}`}
              aria-controls="catalog-panel"
              aria-selected={kind === tab}
              tabIndex={kind === tab ? 0 : -1}
              variant={kind === tab ? 'primary' : 'secondary'}
              onClick={() => setParams({ tab })}
              onKeyDown={(event) => {
                const next =
                  event.key === 'ArrowRight'
                    ? (index + 1) % 3
                    : event.key === 'ArrowLeft'
                      ? (index + 2) % 3
                      : event.key === 'Home'
                        ? 0
                        : event.key === 'End'
                          ? 2
                          : -1;
                if (next < 0) return;
                event.preventDefault();
                setParams({ tab: catalogKinds[next] });
                document
                  .getElementById(`catalog-tab-${catalogKinds[next]}`)
                  ?.focus();
              }}
            >
              {tr(catalogLabels[tab])}
            </Button>
          ))}
        </div>
        <div
          role="tabpanel"
          id="catalog-panel"
          aria-labelledby={`catalog-tab-${kind}`}
        >
          <CatalogKindPanel
            key={`${household.id}-${kind}`}
            household={household}
            kind={kind}
          />
        </div>
      </Card>
    </div>
  );
}
