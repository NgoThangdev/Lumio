# Atomic Add Item backend contract

## Quick start

Any household Member may call `GET /api/households/:householdId/item-templates?locale=vi|en`. It returns an array of `{ key, name, illustrationKey, trackingMode, primaryUnit, categoryId, locationId, defaultStart }` for T1–T30. Names and units use the requested locale. Category and location IDs match the household catalog against both Vietnamese and English default catalog name keys (NFKC, then `toLocaleLowerCase('en-US')`); unmatched renamed or deleted options return `null`. `defaultStart` has the same mode-specific shape as Add Item's `initialStock`.

Any household Member may call `POST /api/households/:householdId/items/bulk`:

```json
{
  "locale": "en",
  "items": [
    {
      "templateKey": "T1",
      "categoryId": "household-category-id",
      "locationId": "household-location-id",
      "initialStock": { "quantity": "10" }
    }
  ]
}
```

The array accepts at most 30 distinct template keys (an empty array is a no-op). Category and location are required, non-null household IDs. Initial stock uses the exact Add Item mode-specific validation and date handling below. Only `templateKey`, `categoryId`, `locationId`, and `initialStock` are read from each entry. Name, illustrationKey, unit, tracking mode, quantity/five-level thresholds, never-run-out and prediction settings come from the template; extra client fields are ignored. Prediction is enabled only for T1–T10. Each created item stores the template's `illustrationKey` (`string | null`), also returned by GET item-templates; client `illustrationKey` overrides in bulk entries are ignored.

The 201 response is `{ created: [...], skipped: [{ templateKey, reason: "ACTIVE_ITEM_NAME_EXISTS" }] }`; created entries use the existing Add Item response shape. A template is skipped when either its Vietnamese or English name, normalized with NFKC and `toLocaleLowerCase('en-US')`, matches an active item in this household. Archived items do not cause skips. Entries retain request order within each response array.

All creation runs in one transaction using the shared Add Item creation logic, including initial stock/state records, preferred restock location, and stock revisions. Invalid locale, more than 30 entries, unknown or repeated template keys, invalid stock, or missing/null/foreign catalog IDs return 400 and leave nothing created. Invalid entries still fail even if their names would otherwise be skipped. Both routes require an authenticated household member and an active household, following existing access errors.

This contract is implemented in `POST /api/households/:householdId/items`. The actor is derived from the server-managed session. A household member may add an item; household Admins create catalog options.

```json
{
  "name": "Milk",
  "illustrationKey": "milk",
  "primaryUnit": "box",
  "trackingMode": "QUANTITY",
  "categoryId": "household-category-id",
  "locationId": "household-location-id",
  "tagIds": ["household-tag-id"],
  "initialStock": { "quantity": "6", "expiryDate": "2026-10-20", "purchaseDate": "2026-10-10", "freezeDate": null }
}
```

`illustrationKey` is optional on `POST /api/households/:householdId/items`; omitted or explicit `null` stores `null`, and a valid string stores that key. The created item response includes `illustrationKey`. `illustrationKey` is `string | null`. `null` means the FE guesses the icon from the item name. The FE owns the icon set and falls back when a key has no matching asset. The API validates format only, not a closed list: non-null values must match `^[a-z0-9-]{1,64}$` exactly. Wrong types, empty strings, uppercase letters, whitespace, and values longer than 64 characters return `400 INVALID_ILLUSTRATION_KEY` on item writes. Existing items remain `null` without backfill.

`trackingMode` also accepts `FIVE_LEVEL` with `initialStock: { "level": "QUARTER", "backupCount": 2 }`, or `PRESENCE_BACKUP` with `initialStock: { "present": true, "backupCount": 1 }`. The level values are exactly `FULL`, `THREE_QUARTERS`, `HALF`, `QUARTER`, and `EMPTY`. Backup count defaults to zero and must be a non-negative 32-bit integer. Tags are optional. For the new contract, category, location, and initial stock are required and all IDs must belong to the URL household. Quantity is a decimal string in the item's primary unit, with at most six fractional digits and Decimal(18,6) bounds. Exact `"0"` is accepted; it creates no batch or stock-change activity and cannot have any batch date.

The response is the created item with category, tags, current/backup locations, `preferredRestockLocationId` and `preferredRestockLocation`, batches with batch locations, quantity actions and allocations, and state actions. The required Add Item `locationId` initializes the item's preferred restock location for every tracking mode, including a zero-stock quantity item. A positive initial quantity creates one located batch and one attributable `INITIAL_STOCK` action with a positive allocation. Five-level and presence creation sets both current and backup location IDs to the supplied location and records one attributable `INITIALIZE` state action. These writes share one transaction with item creation. Any failure rolls back the entire Add Item operation.

`GET` and `POST /api/households/:householdId/categories`, `/locations`, and `/tags` provide list and Admin-only create for the Add Item selectors. Names are normalized for duplicate checking within each household. Item detail and list include classification and placements; search and grouping are outside this backend slice.

Household and Category `defaultTrackingMode` and `defaultPrimaryUnit` are Add Item form hints. Clients submit the chosen mode and unit explicitly. The API snapshots compatible quantity thresholds, safety buffer, and expiry reminder days from household/category defaults onto the new item. Existing items are not changed. Optional purchase and freeze dates are saved on positive quantity batches only; an empty starting quantity cannot have batch dates. Freeze date is metadata and does not change expiry, FEFO, or Use Soon.

The old `{ name, primaryUnit, trackingMode? }` request remains a **transitional empty-item path** for existing clients; it does not complete the Phase 1 Add Item UX. It has no preferred restock location. Direct Restock and Shopping Finish resolve a new quantity batch's location from the request/entry, then this item preference, then this same item's latest located batch. They return `LOCATION_REQUIRED` if none exists. The API never infers a physical location from another item. Existing batches with null `locationId` remain unknown; no migration backfill guesses their placement. Existing rows retain nullable category and location references until explicitly classified. For non-quantity items, the current/home location and aggregate backup location are distinct fields; initial Add Item sets both to the selected location.

The reviewed `20261010091418_atomic_add_item_catalog` migration was applied and tested on local `127.0.0.1:55432/lumio_local` only. This does not establish the migration state of any other database.
