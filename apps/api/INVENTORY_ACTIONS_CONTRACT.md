# Inventory actions API contract

All routes below start with `/api/households/:householdId/items/:itemId`, require the `lumio_session` cookie (see [auth contract](AUTH_CONTRACT.md)), and take the actor from the session.

## Common errors

| Status | Message | When |
| --- | --- | --- |
| `401` | `Sign in to continue.` | No valid session. |
| `403` | `HOUSEHOLD_MEMBERSHIP_REQUIRED` | Not a household member (member routes). |
| `403` | `HOUSEHOLD_ADMIN_REQUIRED` | Not a household Admin (Admin routes). |
| `404` | `HOUSEHOLD_NOT_FOUND` | Household does not exist. |
| `409` | `HOUSEHOLD_PENDING_DELETION` | Household has a pending deletion request. |
| `409` | `ITEM_ARCHIVED` | Item is archived. |

## Quantity stock settings

`PUT /config` is Admin only and for `QUANTITY` items only. The rules for these settings are in the [settings contract](PHASE1_SETTINGS_CONTRACT.md).

Body: `{ minimumStock?, lowStockThreshold?, buyThreshold?, targetStock?, neverRunOut, predictionEnabled, safetyBuffer?, expiryReminderDays? }`.

Success is `200` with the updated item record.

| Status | Message | When |
| --- | --- | --- |
| `400` | `<label> must be a non-negative decimal with at most six fractional digits.` | Bad stock value; label is `Minimum stock`, `Low threshold`, `Buy threshold` or `Target stock`. |
| `400` | `<label> exceeds the Decimal(18,6) maximum.` | Stock value too large. |
| `400` | `INVALID_SAFETY_BUFFER` | Bad `safetyBuffer`. |
| `400` | `INVALID_EXPIRY_REMINDER_DAYS` | Bad `expiryReminderDays`. |
| `400` | `Never-run-out and prediction settings must be true or false.` | `neverRunOut` or `predictionEnabled` is not a boolean. |
| `400` | `Target stock must be greater than zero.` | Zero target. |
| `400` | `Stock settings must follow minimum ≤ buy ≤ low ≤ target.` | Values out of order. |
| `400` | `Quantity stock settings require QUANTITY tracking.` | Item in another mode. |
| `404` | `Inventory item was not found in this household.` | No such item in this household. |

## Use quantity

`POST /use` is for any member and `QUANTITY` items only. This section covers items without opened tracking; for opened tracking see the [opened quantity contract](OPENED_QUANTITY_CONTRACT.md).

Body: `{ quantity }`, a positive decimal **string** in the item's primary unit, with at most six fractional digits (no rounding) and at most `999999999999.999999`.

- The server chooses batches by earliest expiry first. Undated batches follow dated ones, ordered by creation time, then ID. Dated batches with the same expiry are ordered by ID.
- A batch is usable through its expiry date in `Asia/Ho_Chi_Minh`. Expired batches are never consumed automatically.
- If eligible stock is short, the whole action is rejected: no stock change and no activity.
- Stock decrements, one `USE` action and its per-batch allocations commit in one transaction. The item row is locked, so concurrent Uses cannot spend the same stock.

Success is `201` with the action (`id`, `type`, `quantity`, `createdAt`, `allocations`, and related fields) plus `undoEligibility`; see the [Undo contract](UNDO_CONTRACT.md).

| Status | Message | When |
| --- | --- | --- |
| `400` | `Quantity is required.` | `quantity` is not a string. |
| `400` | `Use quantity must be a positive decimal number.` | Not a plain decimal. |
| `400` | `Use quantity cannot have more than six decimal places; no rounding is applied.` | Too precise. |
| `400` | `Use quantity must be greater than zero.` | Zero. |
| `400` | `Use quantity exceeds the Decimal(18,6) maximum of 999999999999.999999.` | Too large. |
| `400` | `Use quantity requires QUANTITY tracking.` | Item in another mode. |
| `404` | `Inventory item was not found in this household.` | No such item in this household. |
| `409` | `Insufficient eligible stock for this Use quantity.` | Eligible stock is short. |
| `409` | `Stock changed while using this item; retry the action.` | A batch could not be decremented. |

## State-mode items

These routes serve `FIVE_LEVEL` and `PRESENCE_BACKUP` items. Levels are `EMPTY`, `QUARTER`, `HALF`, `THREE_QUARTERS` and `FULL`.

| Route | Role | Mode | Body |
| --- | --- | --- | --- |
| `PUT /state/config` | Admin | `FIVE_LEVEL` | `{ lowAtLevel, buyAtLevel, neverRunOut }`, all required; `buyAtLevel` at or below `lowAtLevel`; `neverRunOut` boolean |
| `POST /state/level` | Member | `FIVE_LEVEL` | `{ level }` |
| `POST /state/backups` | Member | either | `{ count }`: positive integer (number or digit string) to **add**; the total may not exceed `2147483647` |
| `POST /state/open-refill` | Member | either | none |
| `POST /state/presence` | Member | `PRESENCE_BACKUP` | `{ present }` boolean |

`PUT /state/config` returns `200` with the updated item record.

| Status | Message | When |
| --- | --- | --- |
| `400` | `Thresholds must be one of the five stock levels.` | Bad `lowAtLevel` or `buyAtLevel`. |
| `400` | `Buy level must be at or below low level.` | Levels out of order. |
| `400` | `Never-run-out must be true or false.` | `neverRunOut` is not a boolean. |
| `404` | `Five-level item was not found in this household.` | No such item, or an item in another tracking mode. |

The `POST` routes return `201` with `{ item, action, undoEligibility }`. Each locks the item, changes its state and records one state action (actor, type, before and after level, presence and backup count) in one transaction. No quantity batch is created.

`open-refill` takes one backup. It requires an `EMPTY` five-level item or an absent presence item, and at least one backup; the current item becomes `FULL` or present.

| Status | Message | When |
| --- | --- | --- |
| `400` | `Level must be FULL, THREE_QUARTERS, HALF, QUARTER, or EMPTY.` | Bad `level`. |
| `400` | `Backup count must be a positive 32-bit integer.` | Bad `count`. |
| `400` | `Backup count exceeds the supported maximum.` | The new total is too large. |
| `400` | `Presence must be true or false.` | Bad `present`. |
| `400` | `State actions require five-level or presence/backup tracking.` | `QUANTITY` item. |
| `400` | `Level updates require five-level tracking.` | `level` on a presence item. |
| `400` | `Presence updates require presence/backup tracking.` | `presence` on a five-level item. |
| `404` | `Inventory item was not found in this household.` | No such item in this household. |
| `409` | `Open refill requires an Empty current container and available backup.` | `open-refill` on a five-level item that is not ready. |
| `409` | `Open backup requires no current item and available backup.` | `open-refill` on a presence item that is not ready. |
| `409` | `This action would not change stock state.` | Same level or presence as now. |

Only level and presence updates are eligible for [Undo](UNDO_CONTRACT.md).

## Sources

Paths are under `apps/api/src`; `service` is `inventory/inventory.service.ts`, `state` is `inventory/inventory-state.service.ts`.

- Routes and body fields: `inventory/inventory.controller.ts:46-47` (prefix, session), `:196-216` (`config`), `:244-257` (`use`), `:314-379` (`state/*`), `:24-29` (`Quantity is required.`).
- Session and household errors: `auth/session.guard.ts:23`, `households/active-household.ts:49-75`; `ITEM_ARCHIVED`: `service:515,866`, `state:85,163`.
- `config`: `service:108-122` (decimal errors), `:446-485` (validation), `:486-518` (Admin, `404`, mode), `:548-550` (response).
- `use`: `inventory/quantity-validation.ts:4-31`, `inventory/plan-use.ts:63-118` (order, expiry, shortage), `service:835-972` (lock, errors, transaction, response); `inventory/undo-eligibility.ts:3-15`.
- `state/config`: `state:54-106`.
- State `POST` routes: `state:13-19` (levels), `:27-40` (`count`), `:127-249` (validation, errors, transaction, response).
- Success statuses: `PUT` `200` and `POST` `201` are the NestJS defaults; the controller sets no override on these routes.

Not carried over from the removed specs: the notes listing Shopping, Undo and other work as outside the state-mode slice (Undo exists: `state:229-247`), and the assessment and `suggestion` notes (not part of these routes).
