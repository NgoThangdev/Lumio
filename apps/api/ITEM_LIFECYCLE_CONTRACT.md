# Inventory Item metadata and lifecycle API

All routes require a valid session. They are scoped to `/api/households/:householdId/items`; Admin operations require Admin membership in that household. Missing session is `401`, missing Admin membership `403 HOUSEHOLD_ADMIN_REQUIRED`, and a missing or foreign-household item `404 ITEM_NOT_FOUND`.

## Metadata Edit

`PATCH /:itemId` is Admin-only, including illustration edits, with the same permission as editing name. It accepts a nonempty subset of `{ "name": "Fresh Milk", "illustrationKey": "milk" | null, "categoryId": "<id>" | null, "tagIds": ["<id>"], "preferredRestockLocationId": "<id>" | null }`. Omitted fields stay unchanged. `null` clears category or preferred restock location; `[]` clears tags. Name is trimmed, nonempty, at most 120 characters. Every category, tag, and location must belong to the URL household. Success returns `200` with the updated item detail. A no-op edit returns the item without a change record. Invalid/unknown fields return `400 INVALID_ITEM_METADATA`, invalid name `INVALID_ITEM_NAME`, malformed references `INVALID_ITEM_REFERENCE` or `INVALID_TAG_IDS`, and foreign/missing references `CATEGORY_NOT_IN_HOUSEHOLD`, `LOCATION_NOT_IN_HOUSEHOLD`, or `TAG_NOT_IN_HOUSEHOLD`. Archived items return `409 ITEM_ARCHIVED`.

`illustrationKey` is `string | null`. `null` means the FE guesses the icon from the item name. The FE owns the icon set and falls back when a key has no matching asset. The API validates format only, not a closed list: non-null values must match `^[a-z0-9-]{1,64}$` exactly. Wrong types, empty strings, uppercase letters, whitespace, and values longer than 64 characters return `400 INVALID_ILLUSTRATION_KEY` on item writes. For `PATCH /api/households/:householdId/items/:itemId`, a string sets the key, `null` resets it to automatic name-based selection, and omission leaves it unchanged. A real change appends the existing `InventoryItemChange` with `kind: "EDIT"` and `illustrationKey` in the before/after metadata. Setting the same key or resetting an already-null key creates no change record when no other metadata changes.

Generic Edit cannot change stock quantity, batches, expiry, physical stock locations, tracking mode, primary unit, or stock-rule configuration. It does not increment `stockRevision`. A meaningful edit atomically appends an item change with actor, timestamp, and before/after metadata. Stock actions and rule configuration retain their separate endpoints.

## Archive and Restore

`POST /:itemId/archive` and `POST /:itemId/restore` are Admin-only and return `201` with the updated item detail. Archive keeps the item, positive stock, batches, actions, Undo, shopping history, and stock-check history. It appends an attributable `ARCHIVE` change; Restore appends `RESTORE`. Repeating either command when already in that state returns the current detail without another change. Neither command increments `stockRevision` or changes trip entries. Archived item detail includes `archivedAt` and `changes: [{ id, householdId, itemId, actorId, kind, before, after, createdAt }]` and is readable by an Admin; a Member's direct archived detail read returns `403`.

Archive checks all `DRAFT` and `SHOPPING` trip entries, including Purchased, Skipped, and Moved decisions. If any exists, it returns `409 { "code": "ACTIVE_TRIP_ENTRY", "tripIds": ["<blocking-trip-id>"] }` with distinct sorted IDs and makes no change. A household member can remove an entry explicitly through the Shopping entry-removal endpoint. Finished trips stay immutable.

`GET /archived` is Admin-only and returns `200 [{ id, name, primaryUnit, archivedAt }]`, newest archive first. Normal Inventory lists and filters, Home attention, stock intelligence, stock-check shortlists, manual Shopping additions, and new suggestions omit archived items. Ordinary stock mutations on an archived item return `409 ITEM_ARCHIVED` after household authorization. Existing saved trip suggestion snapshots and historical activity remain readable; Restore re-includes retained stock in fresh assessments. Archive and Shopping creation/import lock item rows so a concurrent request cannot leave a new active entry for an archived item.

## Permanent deletion of an accidental item

`DELETE /:itemId` is Admin-only. Request: `{ "confirmName": "<exact current item name>" }`. The only accepted body field is `confirmName`; comparison is exact, including case and whitespace. The server rechecks the name and eligibility while holding the item row lock. Success is `204` with no body; subsequent detail reads return `404 ITEM_NOT_FOUND`. FE should offer this separately from normal Archive, only from an archived item's Admin view, show the current name, require the Admin to type it, and handle a changed name/conflict by refreshing detail. No FE integration is included here.

Deletion is allowed only for an archived item with no ShoppingEntry of any status or trip state, no RecipeIngredient (including archived recipes), no trip/location stock check, no Undo, and no stock action after creation. The one `INITIAL_STOCK` action with its initial batch/allocation or one `INITIALIZE` state action is permitted. Metadata edits and Archive/Restore change records are permitted. Deletion removes only this item's permitted actions, allocations, batch, tag links, change records, item-specific notification intents, and item row. Any digest snapshot containing the item is scrubbed in the same transaction while retaining other items and households. Category, Location, Tag, Household, User, other items, and Shopping Trips are never deleted or rewritten.

Errors: `400 INVALID_DELETE_CONFIRMATION` (missing/extra/wrongly typed request field), `400 DELETE_NAME_MISMATCH`, `403 HOUSEHOLD_ADMIN_REQUIRED`, `404 ITEM_NOT_FOUND` (including a foreign-household item), `409 ITEM_NOT_ARCHIVED`, `409 ITEM_HAS_SHOPPING_ENTRY`, `409 ITEM_IN_RECIPE` (including archived recipes), `409 ITEM_HAS_STOCK_CHECK`, `409 ITEM_HAS_UNDO`, `409 ITEM_HAS_STOCK_ACTION`, `409 ITEM_HAS_UNEXPECTED_STOCK_PROVENANCE`, `409 ITEM_NOTIFICATION_IN_FLIGHT`, or `409 ITEM_REFERENCE_CHANGED` (a concurrent foreign-key reference appeared). The conflict check order is ShoppingEntry, RecipeIngredient, stock check, Undo, stock action, unexpected provenance, then in-flight notification. Each failure leaves the archived item and all its data intact. An in-flight delivery is a transient conflict; retry after it resolves. A second DELETE after success returns `404`. Notification candidate insertion and immediate delivery take compatible item locks so a successful deletion cannot be followed by a stale item-specific intent or send.


## Tracking mode change

`PUT /:itemId/tracking-mode` is Admin-only. It returns `200` with the same item detail as GET, including `stockRevision`. All mutations, the item row lock, the change record, and the response detail read run in one transaction. The session supplies the actor.

Every body requires `targetMode` (`QUANTITY`, `FIVE_LEVEL`, or `PRESENCE_BACKUP`) and `expectedStockRevision` (non-negative integer from the latest detail). Additional fields depend on the current and target mode:

| From ? To | Additional body fields | Result |
|---|---|---|
| QUANTITY ? FIVE_LEVEL | `currentLevel`, `backupCount` | Set the level and backups; clear presence; zero all remaining batches. |
| QUANTITY ? PRESENCE_BACKUP | `isPresent`, `backupCount` | Set presence and backups; clear level; zero all remaining batches. |
| FIVE_LEVEL ? PRESENCE_BACKUP | None | EMPTY becomes absent; every other level becomes present. Clear level and retain backups. |
| PRESENCE_BACKUP ? FIVE_LEVEL | `currentLevel` | Set level, clear presence, retain backups. |
| Either state mode ? QUANTITY | `quantity`; optional `primaryUnit`, `expiryDate`, `locationId` | Create one unopened batch for positive stock; clear level/presence and set backups to zero. |

Levels are `EMPTY`, `QUARTER`, `HALF`, `THREE_QUARTERS`, `FULL`. Presence is a boolean. Backups are a numeric integer from 0 through 2147483647. Quantity follows Add Item: positive decimal **string**, at most six fractional digits and at most `999999999999.999999`, or exactly `"0"`. Zero creates no batch and cannot have an expiry date. Expiry is a valid `YYYY-MM-DD` calendar date (null/empty means none). A supplied unit is trimmed and must be nonempty. A supplied location must be a nonempty ID in the household; omitted location means an unlocated batch. No `INITIAL_STOCK` or other inventory action is created.

All fields not applicable to the transition are rejected. Other configuration stays untouched, including thresholds, level rules, opened tracking, secondary units/conversions, and configured locations. Changing `primaryUnit` does not convert existing thresholds; they retain their numeric values.

Validation order and errors:

1. Session (`401`), Admin/active household authorization (existing `403 HOUSEHOLD_ADMIN_REQUIRED`, household-not-found/pending-deletion errors).
2. Request shape: unknown fields, invalid target, or missing/invalid revision ? `400 INVALID_TRACKING_MODE_CHANGE`.
3. Lock the item; missing/foreign item ? `404 ITEM_NOT_FOUND`.
4. Archived ? `409 ITEM_ARCHIVED`.
5. Revision mismatch ? `409 STOCK_CHANGED`.
6. Same mode ? `409` with message `This action would not change stock state.` (existing state no-op error).
7. Any DRAFT/SHOPPING entry ? `409 { "code": "ACTIVE_TRIP_ENTRY", "tripIds": [...] }`, distinct sorted IDs, exactly like Archive, regardless of entry decision.
8. Transition fields/types ? `400 INVALID_TRACKING_MODE_CHANGE`; positive-quantity decimal errors reuse Add Item/Restock messages; missing/foreign location ? `400 LOCATION_NOT_IN_HOUSEHOLD`.

Each successful change increments `stockRevision` once and appends `InventoryItemChange` with `kind: "MODE_CHANGE"`, household/item/actor IDs and timestamp. `before` contains `{ trackingMode, currentLevel, isPresent, backupCount, primaryUnit, batches }`. When leaving QUANTITY, `batches` snapshots every non-zero batch as `{ id, quantity, expiryDate, locationId, openedAt }` (decimal string and ISO date/time strings or null); otherwise it is empty. Batch rows remain, with quantity set to zero; historical action allocations are not stock balances and stay untouched. `after` contains the new mode state and primary unit; for QUANTITY it also includes `quantity` and `batchId` (null for zero). No InventoryAction, InventoryStateAction, or Undo is created. This mode change is final and cannot be undone.

Old Undo windows are invalid: while the mode differs they fail the existing supported-mode check (`UNDO_UNSUPPORTED`); after switching back they fail the revision check (`UNDO_STOCK_CHANGED`). Checked (non-pending) trip/location stock checks display `STALE` when their saved revision differs, as before. Pending checks keep their existing behavior: they show current stock in the new mode and are submitted against the current revision. Submissions with a pre-change revision fail `409 STOCK_CHANGED`; refreshing allows a new check against current stock. Location checks are still subject to location association and may leave the old location list after a mode change.

Stock intelligence and prediction use only usage with `createdAt` strictly greater than the latest `MODE_CHANGE.createdAt`, in addition to existing rolling-window and undone-action rules. A single grouped maximum query supplies cutoffs for household assessments (including the assessment used by detail); items without mode changes retain prior behavior. History remains readable.

Permanent deletion rules are unchanged: change kinds themselves do not block deletion, but retained batches/initial actions must still satisfy the existing mode-specific provenance checks. A mode change does not guarantee eligibility.
