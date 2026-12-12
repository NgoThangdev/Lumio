# Meals API

Recipes are household-scoped saved dishes. Meals plan those dishes and provide a read-only stock check; M3 adds cooking with stock deductions and whole-cook undo.

## Routes and permissions

Base: `/api/households/:householdId/recipes`. All routes require a session (401 otherwise). Both ADMIN and MEMBER can read and write. Active-household authorization returns `403 HOUSEHOLD_MEMBERSHIP_REQUIRED` for outsiders, `404 HOUSEHOLD_NOT_FOUND` if an authorized household is missing, and `409 HOUSEHOLD_PENDING_DELETION` while deletion is pending.

| Method | Suffix | Response |
| --- | --- | --- |
| GET | `/` | 200 active recipe summaries, ordered nameKey ascending then id ascending |
| GET | `/:recipeId` | 200 detail |
| POST | `/` | 201 detail |
| PUT | `/:recipeId` | 200 detail; full replacement |
| DELETE | `/:recipeId` | 204, no body; archive |

Unknown, archived, and other-household recipes return `404 RECIPE_NOT_FOUND` for detail, update, and archive. Archive retains ingredients and sets archivedAt. Repeating archive returns 404.

## Bodies and responses

POST and PUT accept only `{ name: string, servings: number, ingredients: [{ itemId: string, quantity?: string | null }] }`. PUT replaces name, servings, and all ingredients atomically. Omitted quantity becomes null. No ingredient order is stored; detail orders ingredients by current item.name ascending then ingredient id ascending.

Summary: `{ id, name, servings, ingredientCount, createdAt, updatedAt }`.

Detail: `{ id, name, servings, createdAt, updatedAt, ingredients: [{ id, itemId, quantity: string | null, item: { id, name, trackingMode, primaryUnit, archivedAt, illustrationKey } }] }`. Dates are ISO strings; nullable dates are null. Decimal quantities are serialized as strings without guaranteed trailing zeros.

Names use the shared catalog normalizer: NFKC, trim, collapse whitespace, then nameKey = name.toLocaleLowerCase('en-US'). Normalized name must have 1-80 characters. Only active recipes block the same name in the same household; an unchanged name on PUT is allowed, and archived names can be reused. The migration must provide a partial unique index on `(householdId, nameKey) WHERE archivedAt IS NULL`; create/update map Prisma P2002 to RECIPE_NAME_EXISTS, including races after the precheck.

Servings must be a JSON integer from 1 through 50 (numeric strings are rejected). Ingredients must contain 1-50 distinct itemIds. Every referenced item must belong to this household and be active on both create and PUT, including items retained from the previous version. Clients must drop archived ingredients before saving.

QUANTITY items require a positive decimal string, at most six fractional digits, at most `999999999999.999999`, without rounding. FIVE_LEVEL and PRESENCE_BACKUP items require null or omitted quantity. Reads never revalidate ingredients: later item archive or tracking-mode change leaves the recipe readable with its original saved quantity and current item metadata. A subsequent save must satisfy the current mode rules.

Writes lock the household, the recipe on update/archive, and ingredient items during validation. Inventory permanent deletion returns `409 ITEM_IN_RECIPE` for any reference, including archived recipes.

## Errors

Errors use the existing Nest item-validation shape: `{ statusCode, message: "CODE", error }`.

| Code | Status | Trigger |
| --- | --- | --- |
| RECIPE_INPUT_INVALID | 400 | Non-object body, unknown keys, non-object ingredient, itemId not a nonempty string, or quantity neither string, null nor omitted |
| RECIPE_NAME_REQUIRED | 400 | Non-string name or empty normalized name |
| RECIPE_NAME_TOO_LONG | 400 | Normalized name exceeds 80 characters |
| RECIPE_SERVINGS_INVALID | 400 | Servings not a numeric integer in 1-50 |
| RECIPE_INGREDIENTS_COUNT_INVALID | 400 | Ingredients not an array of 1-50 entries |
| RECIPE_INGREDIENT_DUPLICATE | 400 | Repeated itemId |
| RECIPE_INGREDIENT_ITEM_NOT_FOUND | 404 | Missing or foreign-household item |
| RECIPE_INGREDIENT_ITEM_ARCHIVED | 409 | Archived item |
| RECIPE_INGREDIENT_QUANTITY_REQUIRED | 400 | QUANTITY item with missing/null quantity |
| RECIPE_INGREDIENT_QUANTITY_INVALID | 400 | Invalid positive decimal string or outside Decimal(18,6) |
| RECIPE_INGREDIENT_QUANTITY_NOT_ALLOWED | 400 | Non-null quantity for either state mode |
| RECIPE_NAME_EXISTS | 409 | Name used by another active recipe |
| RECIPE_NOT_FOUND | 404 | Missing, archived, or foreign-household recipe |
| RECIPE_IN_PLANNED_MEAL | 409 | Archive requested for a recipe in a PLANNED meal |

Input checks run in this order: top-level shape, name, servings, ingredient count, then per ingredient shape and duplication in array order. After active-household authorization (and recipe lookup on PUT), database checks run per ingredient in array order: existence, archive state, quantity rules. Active-name precheck follows ingredient validation. P2002 is handled outside the transaction.

Archive checks for a PLANNED meal after household authorization and recipe lookup; if found it returns `RECIPE_IN_PLANNED_MEAL`.

## M2: Meals

Base: `/api/households/:householdId/meals`. Session and active-household authorization follow the recipe rules above; both ADMIN and MEMBER can read and write.

| Method | Suffix | Response |
| --- | --- | --- |
| GET | `/` | 200 array of PLANNED summaries, ordered by plannedDate then id ascending |
| GET | `/:mealId` | 200 detail, including cancelled or cooked meals |
| POST | `/` | 201 detail |
| PUT | `/:mealId` | 200 detail; full replacement |
| POST | `/:mealId/cancel` | 200 detail |
| POST | `/:mealId/shortages-to-trip` | 200 shortage result |

POST and PUT accept `{ plannedDate: "YYYY-MM-DD", dishes: [{ recipeId: string, servings?: number }] }`. The valid calendar date must be today through today + 14 days inclusive in `Asia/Ho_Chi_Minh`; this window applies only on create and update. There must be 1-10 distinct recipes, each belonging to the household and active. Servings, if supplied, is a JSON integer from 1 to 50; otherwise the current recipe servings is used. Extra fields are ignored. PUT replaces the date and all dishes and requires a PLANNED meal with no cooked dish. Cancel requires PLANNED, changes status to COOKED if any dish is cooked and otherwise CANCELLED, and leaves existing RECIPE shopping entries intact. A PLANNED meal does not automatically cancel when overdue.

Summary: `{ id, plannedDate, overdue, dishes: [{ recipeId, name, servings, cookedAt, cookedByUserId, cookId }], shortageCount }`. The count includes rows in `SHORT`, `MISSING`, or `NEEDS_AMOUNT`. Dishes are ordered by recipe name then dish id.

Detail: `{ id, plannedDate, status, overdue, createdAt, updatedAt, dishes: [{ id, recipeId, name, servings, recipeServings, cookedAt, cookedByUserId, cookId }], stockCheck: { checkDate, items: [{ itemId, name, trackingMode, unit, required, available, shortage, status, expiresBeforeMeal, inActiveTrip, dishes: [{ recipeId, name }] }] } }`. Dates are calendar strings for plannedDate and checkDate, ISO timestamps for createdAt, updatedAt and non-null cookedAt. Quantities are decimal strings or null, with up to six fractional digits and no guaranteed trailing zeros. Rows are ordered by Vietnamese name comparison, then item id. For non-PLANNED meals, overdue is false and stockCheck has the planned date and an empty items array.

The stock check is recomputed on every PLANNED detail read, does not lock or change inventory, and reserves no stock for other meals. It uses the current recipes and only uncooked dishes. For each item it aggregates ingredient quantity * dish servings / current recipe servings, without unit conversion. The check date is plannedDate, or today in `Asia/Ho_Chi_Minh` when overdue. QUANTITY availability sums positive batches usable on that date, including undated batches and effective expiry after opening; expiry on the check date is eligible. FIVE_LEVEL is enough when the current level is non-null and not EMPTY or backupCount > 0; PRESENCE_BACKUP is enough when isPresent is true or backupCount > 0. State-mode quantities are null.

Statuses are `ENOUGH`, `SHORT` (some quantity available but below known requirement), `MISSING` (zero available against a known requirement, or state item absent), `NEEDS_AMOUNT` (a quantity ingredient has unknown amount and availability is zero), and `ITEM_ARCHIVED` (archived item, not counted). For NEEDS_AMOUNT, required and available are returned as null. When an unknown amount coexists with known requirements and stock is positive, the known total determines sufficiency. Shortage is null except for a known quantity gap; with opened tracking that gap rounds up to whole containers. `expiresBeforeMeal` is true when a non-overdue quantity item is not ENOUGH and usable stock today exceeds usable stock on the check date. `inActiveTrip` is `{ tripId, status }` for a PENDING or PURCHASED entry on a non-archived DRAFT or SHOPPING trip, otherwise null; if several match, the newest trip by createdAt then tripId descending wins.

### Add shortages to a trip

`POST /:mealId/shortages-to-trip` accepts `{ tripId: string, itemIds: string[] }`, with 1-500 distinct nonblank item IDs. In one transaction it locks the household's trip first, checks that it is unarchived and DRAFT or SHOPPING, then locks the PLANNED meal and selected inventory items and recomputes the check. Selected IDs must occur in the uncooked meal check. Existing entries in that trip take precedence regardless of current status and remain unchanged. Other selected rows in SHORT, MISSING or NEEDS_AMOUNT create entries with `source: RECIPE`, `priority: MUST_BUY`, `mealId`, `suggestedQuantity` equal to the current shortage (null for state items and NEEDS_AMOUNT), and null `suggestedReason`. Remaining rows, including archived items, are not added. Response: `{ tripId, added: string[], alreadyInTrip: string[], notShort: string[] }`; each array contains item IDs in request order.

### Meal validation and errors

The session guard runs first. Create/update parse the body before active-household authorization: date format/calendar validity, date window, dish array/count and recipeId types, duplicate recipes, then servings. After authorization, update locks and checks the meal and cooked dishes; both writes then check recipe existence before archive state. Shortages parses tripId then itemIds before authorization; after authorization it checks the locked trip, then the meal, then item membership in the check. Cancel authorizes then checks the meal. Missing or foreign meals return `MEAL_NOT_FOUND`.

| Code or message | Status | Trigger |
| --- | --- | --- |
| INVALID_PLANNED_DATE | 400 | Invalid date format or calendar date |
| PLANNED_DATE_OUT_OF_RANGE | 400 | Create/update date outside today through +14 days |
| INVALID_DISHES | 400 | Invalid dish array/count or non-string recipeId |
| DUPLICATE_RECIPE | 400 | Repeated recipeId |
| INVALID_SERVINGS | 400 | Supplied servings is not an integer in 1-50 |
| RECIPE_NOT_FOUND | 404 | A recipe is missing or belongs to another household |
| RECIPE_ARCHIVED | 409 | A selected recipe is archived |
| MEAL_NOT_FOUND | 404 | Missing or foreign-household meal |
| MEAL_NOT_EDITABLE | 409 | Meal is not PLANNED, or update finds a cooked dish |
| INVALID_TRIP_ID | 400 | Trip ID is not a nonblank string |
| INVALID_ITEM_IDS | 400 | Invalid, empty, over 500, blank, or duplicate item IDs |
| Shopping trip was not found in this household. | 404 | Missing or foreign-household trip |
| TRIP_ARCHIVED | 409 | Trip is archived |
| This trip is already finished. | 409 | Trip is neither DRAFT nor SHOPPING |
| ITEM_NOT_IN_MEAL | 400 | Selected IDs absent from the check; response includes `itemIds` |


## M3: Cook and undo

All routes use the meals base and session/active-household permissions above. Both ADMIN and MEMBER may cook. There is no cooked-meal list; detail remains readable for ended meals.

| Method | Suffix | Response |
| --- | --- | --- |
| GET | `/:mealId/cook-preview?dishIds=id1,id2` | 200 preview, no writes |
| POST | `/:mealId/cook` | 200 cook result |
| POST | `/:mealId/cooks/:cookId/undo` | 200 undo result; no body required |

### Preview

`dishIds` is a nonempty comma-separated list; whitespace and duplicates are removed. Dishes must belong to this PLANNED meal and must not already be cooked. Response: `{ items, archivedItems, undoable, notUndoableItems: [{ itemId, name }] }`.

Each item is `{ itemId, name, trackingMode, unit, recipeQuantity, dishes: [{ dishId, recipeId, name }] }`, plus `usableToday` for QUANTITY or `currentLevel`, `isPresent`, `backupCount` for state items. Quantities are decimal strings or null. Planned quantities reuse stock-check scaling: ingredient quantity * dish servings / current recipe servings. Unknown ingredient quantity makes the merged recipeQuantity null. Items are aggregated and ordered by item id; archived items appear separately and are not deducted. Availability is usable stock today in Asia/Ho_Chi_Minh, regardless of the planned meal date.

`undoable` is pessimistic: false when any active planned item has opened tracking enabled, even if the submitted quantity will be zero. `notUndoableItems` lists those items. Actual cook eligibility is based on the actions produced; a zero-action cook is undoable.

### Cook

Body: `{ dishIds: string[], quantities: [{ itemId: string, quantity: string }], states?: [{ itemId: string, level: StockLevel } | { itemId: string, present: boolean }] }`.

Supply every active QUANTITY ingredient item exactly once, even for zero. Quantity is a non-negative plain decimal string with 1-12 integer digits and up to 6 fractional digits. Edited quantities are accepted. Dish IDs are deduplicated; quantity and state item duplicates are rejected. State updates are optional and must reference an active ingredient of the matching mode. Omitted states and same-as-current states produce no state action. Levels are EMPTY, QUARTER, HALF, THREE_QUARTERS, FULL. Presence is boolean. Backup counts are unchanged.

In one transaction, authorize the household, lock the meal, then lock ingredient items ordered by id. Re-read selected dishes and ingredients; reject cooked dishes or a changed set of active QUANTITY item IDs (`COOK_PREVIEW_CHANGED` includes `missing` and `extra`). This is an ingredient-set check, not a recipe version check: changing only recipe quantities does not invalidate submitted edited quantities. No ingredients outside the selected recipes are accepted.

For each quantity item, deduct min(requested, usableToday) and report shortfall = requested - deducted. Zero deductions create no inventory action. Use follows existing FEFO, opened-first and auto-open rules; expired batches are never deducted. Apply changed states through the existing state transition core. Link all generated USE, automatic OPEN and state actions to MealCook via mealCookId. Mark selected dishes with cookedAt, cookedByUserId and cookId. The meal becomes COOKED only once every dish is cooked; otherwise it remains PLANNED. Any failure rolls back stock, actions, the cook and dish markers together.

Response: `{ meal: detail, cookId, items: [{ itemId, requested, deducted, shortfall }], undo: { eligible, expiresAt, reason } }`. All quantity values are decimal strings. Detail adds `cooks: [{ id, cookedAt, userId, undoneAt, undo: { eligible, expiresAt, reason } }]`, ordered by createdAt then id. Dish summaries and detail include cookedAt, cookedByUserId and cookId, nullable before cooking or after undo. Stock checks count only uncooked dishes.

### Whole-cook undo

Only the cook's actor may undo, within 2 minutes by server time (inclusive deadline). Lock order is meal first, then involved inventory items ordered by id. Check every action without writes before applying any inverse. Every action must pass the existing undo checks, including current configuration, revision and exact batch/state targets. Any opened-tracking item or multiple actions for one item makes the cook unsupported. Each reversed action gets its own InventoryUndo row. Restore only this cook's dishes by clearing cookedAt, cookedByUserId and cookId, set MealCook.undoneAt, and return the meal to PLANNED. A zero-action cook only unmarks dishes and records undoneAt.

Response: `{ meal: detail, cookId, undoneAt, undos: [{ undoId, originalActionId, actionKind: "INVENTORY" | "STATE", itemId, stockRevision }], alreadyUndone }`. A repeat by the original actor returns the stored undoneAt and reversal rows with alreadyUndone true, without adding stock, even after the window expires. Membership and actor checks still apply.

Undo is allowed for a PLANNED meal, or a COOKED meal with no uncooked dishes. A partly cooked meal ended by Cancel cannot be revived by undo and returns MEAL_NOT_EDITABLE. Undo after another dish's later cook clears only this cook's dishes. Meal locking serializes concurrent cook/undo requests.

`cooks[].undo` is caller-specific and advisory. Checks are: already undone (eligible false, expiresAt null, reason null), actor, cook deadline, meal editability, archived items, unsupported configuration/action type, then changed revision. Otherwise eligible is true and reason null. For a non-undone cook expiresAt is createdAt + 2 minutes. The route repeats full batch/state checks, so the flag does not guarantee success.

### Cook and undo errors

String errors use `{ statusCode, message: "CODE", error }`. Dish and ingredient-set errors instead carry `code` plus the indicated arrays.

| Code | Status | Trigger |
| --- | --- | --- |
| INVALID_DISH_IDS | 400 | Empty or invalid selected dish IDs |
| DISH_NOT_IN_MEAL | 400 | Selected dishes absent from meal; includes dishIds |
| INVALID_QUANTITY | 400 | Missing quantity array, duplicate item, invalid ID or non-negative decimal string |
| INVALID_STATE_UPDATE | 400 | Invalid/duplicate state item, wrong mode, or non-ingredient item |
| DISH_ALREADY_COOKED | 409 | Selected dish already cooked; includes dishIds when checked before updates |
| COOK_PREVIEW_CHANGED | 409 | Changed active quantity ingredient set, missing item or archived state target |
| MEAL_NOT_EDITABLE | 409 | Cook requires PLANNED; undo cannot revive an ended partly cooked meal |
| MEAL_NOT_FOUND | 404 | Missing or foreign-household meal |
| MEAL_COOK_NOT_FOUND | 404 | Cook does not belong to the selected meal or does not exist |
| UNDO_ACTOR_REQUIRED | 403 | Caller is not the cook's actor |
| UNDO_WINDOW_EXPIRED | 409 | Cook or action is older than 2 minutes |
| ITEM_ARCHIVED | 409 | An affected item is archived |
| UNDO_UNSUPPORTED | 409 | Opened tracking, unsupported action/configuration, missing snapshots or multiple actions per item |
| UNDO_STOCK_CHANGED | 409 | An item's revision differs from the action's recorded postStockRevision |
| UNDO_TARGET_CHANGED | 409 | Batch/state snapshot mismatch or individually reversed cook action |
| ITEM_NOT_FOUND / ACTION_NOT_FOUND | 404 | An involved undo item or action is missing |

Cook also propagates existing Use and state-core failures from INVENTORY_ACTIONS_CONTRACT.md and OPENED_QUANTITY_CONTRACT.md, including automatic-opening limits. Every rejected transaction changes nothing. Per-item undo always rejects cook-linked actions with 409 UNDO_PART_OF_MEAL_COOK; use the whole-cook route instead.
