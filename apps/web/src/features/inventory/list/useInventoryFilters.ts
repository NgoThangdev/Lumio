import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { INVENTORY_QUICK_FILTERS } from './inventoryFilterOptions';

export function useInventoryFilters() {
  const [urlParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const urlSearch = urlParams.get('q') ?? '';
  const [search, setSearch] = useState(urlSearch);
  const [lastUrlSearch, setLastUrlSearch] = useState(urlSearch);
  const status = urlParams.get('status') ?? 'ALL';
  const groupBy = urlParams.get('groupBy') ?? 'location';
  const categoryId = urlParams.get('categoryId') ?? '';
  const tagId = urlParams.get('tagId') ?? '';
  const locationId = urlParams.get('locationId') ?? '';

  if (lastUrlSearch !== urlSearch) {
    setLastUrlSearch(urlSearch);
    // Keep spaces in the input when our own trimmed write reaches the URL.
    if (urlSearch !== search.trim()) setSearch(urlSearch);
  }

  // Explicit navigation preserves the hash and route state alongside the params.
  const setUrlParams = useCallback(
    (next: URLSearchParams, { replace = false } = {}) => {
      void navigate(
        {
          pathname: location.pathname,
          search: next.toString(),
          hash: location.hash,
        },
        { replace, state: location.state },
      );
    },
    [navigate, location],
  );

  useEffect(() => {
    const value = search.trim();
    if (value === urlSearch) return;
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(urlParams);
      if (value) next.set('q', value);
      else next.delete('q');
      setUrlParams(next, { replace: true });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, urlSearch, urlParams, setUrlParams]);

  function setInventoryParam(name: string, value: string, fallback: string) {
    const next = new URLSearchParams(urlParams);
    if (value && value !== fallback) next.set(name, value);
    else next.delete(name);
    setUrlParams(next);
  }

  function setLocationId(nextId: string) {
    setInventoryParam('locationId', nextId, '');
  }

  const params = new URLSearchParams({ groupBy, status });
  if (urlSearch.trim()) params.set('q', urlSearch.trim());
  if (categoryId) params.set('categoryId', categoryId);
  if (locationId) params.set('locationId', locationId);
  if (tagId) params.set('tagId', tagId);

  const hasFilters =
    !!search.trim() ||
    status !== 'ALL' ||
    !!categoryId ||
    !!locationId ||
    !!tagId;
  const hasAdvancedFilters =
    !INVENTORY_QUICK_FILTERS.some((filter) => filter.value === status) ||
    !!categoryId ||
    !!locationId ||
    !!tagId ||
    groupBy !== 'location';

  return {
    search,
    setSearch,
    status,
    setStatus: (value: string) => setInventoryParam('status', value, 'ALL'),
    groupBy,
    setGroupBy: (value: string) =>
      setInventoryParam('groupBy', value, 'location'),
    categoryId,
    setCategoryId: (value: string) =>
      setInventoryParam('categoryId', value, ''),
    locationId,
    setLocationId,
    tagId,
    setTagId: (value: string) => setInventoryParam('tagId', value, ''),
    setInventoryParam,
    query: params.toString(),
    hasFilters,
    hasAdvancedFilters,
  };
}
