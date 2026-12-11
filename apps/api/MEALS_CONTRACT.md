# Meals M1: Recipes API

Recipes are household-scoped saved dishes. M1 has no meals, stock checks, cooking, stock deductions, or changes to ShoppingEntrySource.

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

Input checks run in this order: top-level shape, name, servings, ingredient count, then per ingredient shape and duplication in array order. After active-household authorization (and recipe lookup on PUT), database checks run per ingredient in array order: existence, archive state, quantity rules. Active-name precheck follows ingredient validation. P2002 is handled outside the transaction.

M2: `RECIPE_IN_PLANNED_MEAL` (409) will be added to archive; not present in M1.
