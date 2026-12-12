# Meals API

Recipes are household-scoped saved dishes. Meals plan those dishes and provide a read-only stock check; cooking and stock deductions are outside M2.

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

Names use the shared catalog normalizer: NFKC, trim, collapse whitespace, then nameKey = name.toLocaleLowerCase('en-US'). Normalized name must have 1–80 characters. Only active recipes block the same name in the same household; an unchanged name on PUT is allowed, and archived names can be reused. The migration must provide a partial unique index on `(householdId, nameKey) WHERE archivedAt IS NULL`; create/update map Prisma P2002 to RECIPE_NAME_EXISTS, including races after the precheck.

Servings must be a JSON integer from 1 through 50 (numeric strings are rejected). Ingredients must contain 1–50 distinct itemIds. Every referenced item must belong to this household and be active on both create and PUT, including items retained from the previous version. Clients must drop archived ingredients before saving.

QUANTITY items require a positive decimal string, at most six fractional digits, at most `999999999999.999999`, without rounding. FIVE_LEVEL and PRESENCE_BACKUP items require null or omitted quantity. Reads never revalidate ingredients: later item archive or tracking-mode change leaves the recipe readable with its original saved quantity and current item metadata. A subsequent save must satisfy the current mode rules.

Writes lock the household, the recipe on update/archive, and ingredient items during validation. Inventory permanent deletion returns `409 ITEM_IN_RECIPE` for any reference, including archived recipes.

## Errors

Errors use the existing Nest item-validation shape: `{ statusCode, message: "CODE", error }`.

| Code | Status | Trigger |
| --- | --- | --- |
| RECIPE_INPUT_INVALID | 400 | Non-object body, unknown keys, non-object ingredient, itemId not a nonempty string, or quantity neither string, null nor omitted |
| RECIPE_NAME_REQUIRED | 400 | Non-string name or empty normalized name |
| RECIPE_NAME_TOO_LONG | 400 | Normalized name exceeds 80 characters |
| RECIPE_SERVINGS_INVALID | 400 | Servings not a numeric integer in 1–50 |
| RECIPE_INGREDIENTS_COUNT_INVALID | 400 | Ingredients not an array of 1–50 entries |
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

POST and PUT accept `{ plannedDate: "YYYY-MM-DD", dishes: [{ recipeId: string, servings?: number }] }`. The valid calendar date must be today through today + 14 days inclusive in `Asia/Ho_Chi_Minh`; this window applies only on create and update. There must be 1-10 distinct recipes, each belonging to the household and active. Servings, if supplied, is a JSON integer from 1 to 50; otherwise the current recipe servings is used. Extra fields are ignored. PUT replaces the date and all dishes and requires a PLANNED meal with no cooked dish. Cancel requires PLANNED, changes status to CANCELLED, and leaves existing RECIPE shopping entries intact. A PLANNED meal does not automatically cancel when overdue.

Summary: `{ id, plannedDate, overdue, dishes: [{ recipeId, name, servings }], shortageCount }`. The count includes rows in `SHORT`, `MISSING`, or `NEEDS_AMOUNT`. Dishes are ordered by recipe name then dish id.

Detail: `{ id, plannedDate, status, overdue, createdAt, updatedAt, dishes: [{ id, recipeId, name, servings, recipeServings, cookedAt }], stockCheck: { checkDate, items: [{ itemId, name, trackingMode, unit, required, available, shortage, status, expiresBeforeMeal, inActiveTrip, dishes: [{ recipeId, name }] }] } }`. Dates are calendar strings for plannedDate and checkDate, ISO timestamps for createdAt, updatedAt and non-null cookedAt. Quantities are decimal strings or null, with up to six fractional digits and no guaranteed trailing zeros. Rows are ordered by Vietnamese name comparison, then item id. For non-PLANNED meals, overdue is false and stockCheck has the planned date and an empty items array.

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
