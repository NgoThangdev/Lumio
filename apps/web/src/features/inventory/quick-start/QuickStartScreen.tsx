import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useHousehold } from '@/shared/household/HouseholdContext';
import { isMutationOutcomeUnknown } from '@/shared/api/client';
import { localizedError, tr } from '@/shared/i18n';
import { useSnackbar } from '@/shared/ui/Snackbar';
import { Button, Card, Notice } from '@/shared/ui/primitives';
import {
  useItemTemplates,
  useQuickStartCatalog,
  useBulkCreateItems,
  type Selection,
  type BulkResult,
} from './quickStartApi';
import { TemplateRow } from './TemplateRow';
import { validStock } from './QuickStockEditor';
import './quickStart.css';

export function QuickStartScreen() {
  const household = useHousehold();
  // Reset household-local drafts when navigating directly between households.
  return <QuickStartForm key={household.id} householdId={household.id} />;
}
function QuickStartForm({ householdId }: { householdId: string }) {
  const { i18n } = useTranslation();
  const { notify } = useSnackbar();
  const locale = (i18n.resolvedLanguage ?? i18n.language).startsWith('vi')
    ? 'vi'
    : 'en';
  const templates = useItemTemplates(householdId, locale);
  const { categories, locations } = useQuickStartCatalog(householdId);
  const create = useBulkCreateItems(householdId);
  const sending = useRef(false);
  const [selections, setSelections] = useState(new Map<string, Selection>());
  // Values the user entered, kept after unselect so reselecting restores them.
  const [drafts, setDrafts] = useState(new Map<string, Selection>());
  const [result, setResult] = useState<BulkResult | null>(null);
  const base = `/households/${householdId}/inventory`;
  const rows = templates.data ?? [];
  const activeSelections = new Map(
    [...selections].filter(([key]) => rows.some((row) => row.key === key)),
  );
  const count = activeSelections.size;
  const categoryOptions = categories.data ?? [];
  const locationOptions = locations.data ?? [];
  const missing = [...activeSelections.values()].filter(
    (value) =>
      !categoryOptions.some((option) => option.id === value.categoryId) ||
      !locationOptions.some((option) => option.id === value.locationId),
  ).length;
  const invalidStock = rows.some((template) => {
    const selection = activeSelections.get(template.key);
    return (
      selection && !validStock(selection.initialStock, template.trackingMode)
    );
  });
  const loading =
    templates.isPending || categories.isPending || locations.isPending;
  const queryError = templates.error ?? categories.error ?? locations.error;
  const disabled =
    !count ||
    !!missing ||
    invalidStock ||
    loading ||
    !!queryError ||
    create.isPending;
  const groups = [
    ...categoryOptions.map((category) => ({
      key: category.id,
      name: category.name,
      rows: rows.filter((row) => row.categoryId === category.id),
    })),
    {
      key: 'unmatched',
      name: tr('inventory:quickNeedsChoosing'),
      rows: rows.filter(
        (row) =>
          !categoryOptions.some((category) => category.id === row.categoryId),
      ),
    },
  ];
  if (result)
    return (
      <Card className="quick-start">
        <h1>{tr('inventory:quickAdded', { count: result.created.length })}</h1>
        {result.skipped.length > 0 && (
          <>
            <h2>{tr('inventory:quickSkipped')}</h2>
            <ul>
              {result.skipped.map((entry) => (
                <li key={entry.templateKey}>
                  {rows.find((row) => row.key === entry.templateKey)?.name ??
                    entry.templateKey}
                  :{' '}
                  {tr(
                    entry.reason === 'ACTIVE_ITEM_NAME_EXISTS'
                      ? 'inventory:quickAlreadyExists'
                      : 'inventory:quickSkipFallback',
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        <Link className="primary" to={base}>
          {tr('inventory:quickBack')}
        </Link>
      </Card>
    );
  return (
    <div className="quick-start">
      <h1>{tr('inventory:quickTitle')}</h1>
      <p>{tr('inventory:quickIntro')}</p>
      <p role="status">
        {tr('inventory:quickCounter', { count })}{' '}
        {count === 30 && tr('inventory:quickLimit')}
      </p>
      {loading && <p role="status">{tr('inventory:quickLoading')}</p>}
      {queryError && <Notice kind="error">{localizedError(queryError)}</Notice>}
      {!loading && !queryError && rows.length === 0 && (
        <p>
          {tr('inventory:quickNoTemplates')}{' '}
          <Link to={`${base}#add-item`}>{tr('inventory:quickAddOne')}</Link>
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled || sending.current) return;
          sending.current = true;
          create.mutate(
            {
              locale,
              items: [...activeSelections].map(([templateKey, value]) => ({
                templateKey,
                categoryId: value.categoryId,
                locationId: value.locationId,
                initialStock: value.initialStock,
              })),
            },
            {
              onSuccess: (value) => {
                notify({
                  kind: 'success',
                  message: tr('inventory:quickAdded', {
                    count: value.created.length,
                  }),
                });
                setResult(value);
                setSelections(new Map());
                setDrafts(new Map());
              },
              onError: (error) => {
                if (!isMutationOutcomeUnknown(error)) {
                  notify({
                    kind: 'error',
                    message: localizedError(error),
                  });
                }
              },
              onSettled: () => {
                sending.current = false;
              },
            },
          );
        }}
      >
        <fieldset
          disabled={create.isPending || loading || !!queryError}
          className="quick-start-fields"
        >
          {groups
            .filter((group) => group.rows.length > 0)
            .map((group) => (
              <Card key={group.key}>
                <h2>{group.name}</h2>
                {group.rows.map((template) => (
                  <TemplateRow
                    key={template.key}
                    template={template}
                    selection={activeSelections.get(template.key)}
                    categories={categoryOptions}
                    locations={locationOptions}
                    atLimit={count >= 30}
                    onToggle={() =>
                      setSelections((current) => {
                        const next = new Map(
                          [...current].filter(([key]) =>
                            rows.some((row) => row.key === key),
                          ),
                        );
                        if (next.has(template.key)) next.delete(template.key);
                        else if (next.size < 30)
                          next.set(
                            template.key,
                            drafts.get(template.key) ?? {
                              categoryId: categoryOptions.some(
                                (option) => option.id === template.categoryId,
                              )
                                ? template.categoryId!
                                : '',
                              locationId: locationOptions.some(
                                (option) => option.id === template.locationId,
                              )
                                ? template.locationId!
                                : '',
                              initialStock: { ...template.defaultStart },
                            },
                          );
                        return next;
                      })
                    }
                    onChange={(value) => {
                      setSelections((current) =>
                        new Map(current).set(template.key, value),
                      );
                      setDrafts((current) =>
                        new Map(current).set(template.key, value),
                      );
                    }}
                  />
                ))}
              </Card>
            ))}
        </fieldset>
        <div className="quick-start-footer">
          {create.isError && isMutationOutcomeUnknown(create.error) && (
            <Notice kind="error">
              {tr('inventory:quickUnknown')}{' '}
              <Link to={base}>{tr('inventory:quickCheck')}</Link>
            </Notice>
          )}
          {missing > 0 && (
            <p id="quick-start-guidance">
              {tr('inventory:quickMissing', { count: missing })}
            </p>
          )}
          {invalidStock && (
            <p id="quick-start-stock-guidance">
              {tr('inventory:quickInvalidStock')}
            </p>
          )}
          <Button
            type="submit"
            disabled={disabled}
            aria-describedby={
              [
                missing ? 'quick-start-guidance' : '',
                invalidStock ? 'quick-start-stock-guidance' : '',
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
          >
            {create.isPending
              ? tr('inventory:quickAdding')
              : tr('inventory:quickAdd', { count })}
          </Button>
          <Link className="secondary" to={base}>
            {tr('inventory:quickBack')}
          </Link>
        </div>
      </form>
    </div>
  );
}
