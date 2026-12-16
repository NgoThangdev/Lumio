# Frontend visual foundation

This is an implementation guide for the current web screens, subordinate to the [master product specification](../specs/master-prompt.md). Atomic Design guides how small pieces compose into screens; it does not prescribe folders. Global resets, shared layout rules, themes, and semantic tokens live in `apps/web/src/index.css`; feature-only rules live beside their owning feature (currently `features/attention/attention.css`). Shared wrappers live in `shared/ui/primitives.tsx`. Import the global stylesheet before feature styles so shared rules and tokens are available without overriding feature ownership. No shadcn/ui system or production icon library is integrated.

## Tokens and components

| Purpose          | Current convention                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Canvas and cards | Ivory `--canvas: #faf9f5`, white `--surface: #ffffff`, sage tint `--surface-soft: #edf2e5`                                     |
| Text and action  | Deep ink `--ink: #233c32`, secondary `--muted: #67736c`, sage action `--green: #5b7c5e`, dark green `--green-deep: #395b40`    |
| Shape and depth  | Cards `--radius: 28px` (25px on mobile), controls 17px, light `--border: #e6e8df`, restrained `--shadow`; section gaps 20–30px |
| Typography       | Nunito with rounded/system fallbacks; headings 800–900 weight, body 16px, form controls at least 16px                          |
| Focus            | Visible 3 px `--focus` outline with offset; inputs also gain a green border                                                    |

Use `Card` for contained sections, `Button` (primary, secondary, link) for actions, `Notice` for API success/error feedback, and `StockBadge` to label a server-provided status. White text on the primary sage button has approximately 4.68:1 contrast. Existing Shopping controls also use the matching native `.primary`/`.secondary` classes. Buttons, navigation, disclosures, inputs, and selects target at least about 44 px. Keep forms short, labels explicit, and errors beside the affected action.

Status chips show **API-provided** stock health: green `OK`, yellow `LOW`, orange `BUY`, red `OUT`; neutral gray means data is unavailable. Warm colors appear only for these states, Use Soon, purchase priority, or errors. They are not decoration. Do not infer risk, priority, FEFO, or suggestions from client data.

### Illustration assets

The user-provided kawaii SVGs now replace the shared placeholder where a matching illustration exists.

- Item artwork lives in `apps/web/src/shared/assets/illustrations/inventories`; navigation artwork lives in `controls`. The existing `placeholder.svg` remains the fallback.
- `shared/ui/Doodle.tsx` resolves these SVG URLs through Vite. `ItemVisual` selects a matching item illustration from the visible item name, including a small list of English and Vietnamese aliases. This is only a presentation heuristic, not an inventory category or backend field; unknown names use the placeholder.
- Home attention cards, Inventory rows, Item Detail, Shopping items, and Quick Purchase share `ItemVisual` or the same item-name resolver. Household navigation tabs use their corresponding controls SVGs.
- Add new artwork under the matching directory and update the alias list only when a filename needs another item name. Do not create icons in component code.
- Import SVG URLs through Vite; never hardcode generated build filenames or local disk paths in screen components. Keep a square viewBox, transparent background, and no embedded text so artwork scales cleanly.
- Decorative images use empty alt text; visible item names and navigation labels carry meaning. Keep status symbols and labels independent of the illustration.
- The supplied SVGs are decorative and do not encode stock health or available actions. Do not draw additional assets until requested.

## Screen hierarchy

- **Home:** follow the approved reference layout: prominent search below the brand, Needs Attention, adjacent green Use and pale sage Restock shortcuts, one Shopping Trip summary card, and bottom navigation. **Keep the attention and quick-action cards in two equal columns even on smartphones.** Show at most two Needs Attention entries in API order; each card contains only the backend status label, matching item illustration or placeholder, item name, and backend stock amount or backup count. Hide the section when empty. Warm alert colors are limited to the supplied attention state. The See all link opens Inventory; individual cards open Item Detail. Use and Restock open Inventory with `?intent=use|restock`, which shows a dismissible “choose an item” banner without changing filters; choosing an item opens Item Detail with `?action=` and focuses the matching Use, Restock, level, or backup control once. The Use form offers fixed −1/−2 chips that only fill the quantity; the user still confirms. No stock action or priority calculation runs on Home. Treat reference-image sample counts and product stickers as decorative, not API evidence.
- **Inventory:** keep search and common quick filters near the top. Put Check Location links in the clearly labeled “More filters” area; these are distinct from filtering by location. Place the primary Add Item launcher above the list. On smartphones it opens the existing accessible Add Item modal; desktop keeps the form layout. Grouped quantity amounts come from the API's per-location `quantity`; ungrouped amounts and assessment chips come from the API. Suggestions and Use Soon remain API results below the list. Rows provide a quick-use button when supported by the API fields: simple QUANTITY items (opened tracking off, stock above zero) use “−1”; FIVE_LEVEL items above EMPTY move down one level; present PRESENCE_BACKUP items become “Out”. There is no row quick-use action for opened-tracking or zero-stock QUANTITY items, EMPTY FIVE_LEVEL items, or absent PRESENCE_BACKUP items. Keep the button target at least 44px and the row usable at 320px without horizontal scrolling. Activating the button does not activate the row Link or lifecycle swipe. After successful use, show a `role=status` bar with the item and use summary; quantity use notes “earliest expiry first”. Show Undo only while the server reports it eligible, and refresh the list after Undo.
- **Empty inventory:** when the household has no active items and no inventory filters are applied, show the shared empty-household panel on Home and Inventory, with “Quick start” and “Add one item” actions. Quick start opens the household Quick start route; Add one item opens the Add Item flow. An empty result caused by search or filters keeps the existing matching-items message and try-different-search guidance, rather than showing the new-household actions.
- **Quick start:** group template rows under their household category names; templates without a matching category are in “Needs choosing”. Each row has an unchecked-by-default checkbox, item illustration via `ItemVisual`, name, tracking mode, and unit. Selecting a row reveals the mode-specific starting-stock editor seeded from the template: quantity and unit input, five level choices, or present/absent with backup count. When a selected template needs an existing category or location, show the catalog selector; missing required choices and invalid stock are explained and keep “Add N items” disabled. The selection counter and bulk action support up to 30 selected templates. The action stays disabled while data is loading, an error is present, or submission is pending. Success shows the added count, any skipped templates with translated reasons, and a link back to Inventory. A 400 displays the localized error while preserving selections. An unknown mutation outcome says it is unclear whether items saved and links to Inventory to check; it does not retry automatically. Keep checkbox, selector, editor, and action targets at least 44px and let rows and the footer wrap so the screen works at 320px without horizontal scrolling.
- **Item Detail:** item name and illustration lead, followed immediately by the active item's daily actions on mobile and desktop. Quantity Use / Restock disclosures and applicable opened-stock actions stay together; forms expand only when needed. Five-level and presence/backup items show their mode-specific state actions and backup addition in the same position; Open refill appears only when the assessment recommends it. Current stock/state and assessment follow the actions. Batch breakdown and activity remain in a disclosure below them; Admin stock settings remain secondary and collapsed. Show a batch location name only when the detail response supplies one.
- **Personal Settings:** the gear link opens `/settings`, which contains Appearance and language, Notifications, Push, Offline use, and Sign out. It has no household-specific sections.
- **Household tab:** the fourth household navigation tab is **Household** and opens `/households/:h/manage`. It shows the household name and the signed-in user's API-provided role. Admins can edit the household name, see members and invitations, configure shopping defaults and inventory defaults, and use the Danger zone. Members see the name and role, without edit controls, defaults, or Danger zone; the member list API is Admin-only, so Members see an explanation instead of the list. Category inventory defaults live with each category in catalog management. **Categories & locations** opens [household catalog management](#household-catalog-management).
- **Household switcher:** the top bar shows the open household name, or **Choose household** on pages without an open household. It opens the user's household list and switches to the selected household while preserving the current household tab when that route is valid; otherwise it opens Home. **Create / manage households** opens `/households`. The switcher supports keyboard use, closes with Escape, and its controls have at least 44px tap targets.
- **Meals:** the Meals tab lists upcoming meals above saved recipes. A meal page groups the server stock check into missing, enough, and needs-review ingredients, adds missing ones to a shopping trip, and opens the cook sheet. Cooking, whole-cook Undo, and shortfalls follow the API; see [the Meals spec](../specs/meals-mvp.md) and [contract](../../apps/api/MEALS_CONTRACT.md).
- **Auth, households, Shopping:** reuse the ivory canvas, warm surfaces, green actions, type scale, focus ring, and responsive spacing while retaining existing workflows.

Primary navigation within a household has five tabs: Home, Inventory, Meals, Shopping, and Household; personal Settings is the gear link in the top bar. The household list remains at `/households` and is available from the household switcher.

Below 700px, the main content uses a single-column layout and shared navigation moves to the bottom with safe-area padding. Home keeps its two-column attention/quick-action card layout on phones. The top bar is sticky; it shows the tagline at the top and hides it only in the compact scrolled state. Main content reserves space for fixed navigation and scroll targets account for the sticky header. Quantity Use / Restock buttons share a row when closed and expand to full width for forms. Treat 320 and 390 CSS px as review widths. Touch targets should remain roughly 44 px or more. Inventory uses the queried read response for search, filtering, and location/category groups; named location groups and per-location stock come from the API.

## Household catalog management

The Household page links to `/households/:householdId/manage/catalog` as
**Categories & locations**. `CatalogManagePage` presents Categories, Locations
and Tags as accessible tabs. The selected tab is stored in `?tab=`; a missing or
invalid value is replaced with `categories`. Arrow keys, Home and End move focus
and selection between tabs, and tab changes participate in browser history.
`CatalogKindPanel` loads the selected catalog and shows distinct loading, error,
empty and saved states.

Admins can add entries and rename them through inline name forms. Drafts remain
in the input on failure, and duplicate-name errors appear beside the affected
input (`settings:catalogNameExists`). Categories and locations have a delete
action with an inline confirmation; tags do not have a delete action. When a
category is in use, its error is `settings:catalogCategoryInUse`: EN “In use by
items or shopping trips, change the category of those items first”; VI “Đang
được vật dụng hoặc chuyến mua sắm sử dụng, hãy đổi danh mục của các vật dụng đó
trước”. API reference counts are displayed when provided. API rejections also
refresh household and household-list data so the role is current. Offline-before-
send errors and unknown mutation outcomes use the shared localized error copy;
unknown outcomes also reload the catalog before retry decisions. Category Settings
expands a `CategorySettingsPanel` with the shopping-section and inventory-default
editors. Members see the same catalog names without add, rename, delete or
category settings controls. These views use the household role returned by the
API.

The Add Item form retains inline category, location and tag creation. Admins
also see the **Manage categories** link beside the category selector; Members do
not. Use shared Button/Notice primitives, wrapping action rows, inputs that can
shrink, and names that wrap anywhere. Controls are at least 44px tall. Keep the
catalog usable at 320px without horizontal scrolling.

## Shared patterns

### Submit feedback

`shared/ui/Snackbar.tsx` exports `SnackbarProvider` and `useSnackbar`. The provider
is mounted once in `App`, above session routing, so notifications persist across
navigation. Feature components can call
`notify({ kind: 'success' | 'error', message, action?: { label, onClick } })`.
Translate messages and action labels through i18n; keep messages short, name the
item when available, and never show raw API codes. Use `common:retry` for a generic
Retry action. The dismiss label is `common:snackbarClose` in English and Vietnamese.

Only one snackbar is visible; a new notification replaces the current one.
Success lasts 4.5 seconds, or 9 seconds with an action. Errors stay until dismissed
or replaced. Activating an action dismisses that notification before invoking its
callback. A close button dismisses persistent errors; errors may include an optional
Retry action. Pointer hover or keyboard focus pauses the success timer and leaving
or moving focus resumes the remaining time. A permanently mounted live region uses
`role=status` with `aria-live=polite` for success and `role=alert` for errors. The
component uses theme-aware status tokens in both light and dark themes, 44px
controls, wrapping text, and animation only when reduced motion is off.

The snackbar sits above the safe-area inset and fixed household navigation.
`HouseholdShell` measures the navigation's occupied height (including safe-area
padding) into `--snackbar-navigation-height`, updating on resize and clearing it
on unmount. Without fixed navigation, only the safe-area inset and gap apply.
The snackbar does not intercept clicks outside its own surface.

Use snackbars for submit outcomes and non-field server/network errors. Keep field
validation inline and scroll/focus the first invalid field. Use dialogs only for
destructive confirmation. Keep persistent Notices/banners for ongoing state,
including unknown mutation outcomes and pending household deletion. An unknown
mutation outcome must remain visible inline so the user can check before retrying.
The inventory quick-use Undo bar (`InventoryQuickUseStatus`) remains a separate
component with its existing behavior and positioning.

Wave 1 uses this feedback pattern for Add Item, Quick start bulk add, Shopping
finish trip, catalog create/rename/delete, and settings saves (household name,
inventory defaults, shopping defaults, and notification preferences). Quick start
may retain its result card alongside the success snackbar. Keep catalog conflict
messages, including category-in-use errors, understandable. The P2 inventory
quick-use Undo bar is not a snackbar adoption target.

### Bottom sheet

Mount `shared/ui/BottomSheet` conditionally outside any parent form. Pass a
translated `title`, body `children`, optional `footer` actions, and `onClose`
that unmounts it. The native modal dialog traps focus, closes on Escape or a
backdrop click, and returns focus to its opener. Its body scrolls independently
of the header and footer, with safe-area padding. The sheet follows the visual
viewport so the phone keyboard does not cover it. By default it is as tall as
its content, up to 85% of the visible height; pass `fill` for searchable lists
to keep it 30px below the top however short the results are, and put
`bottom-sheet-search` on the search field so it stays put.
The slide-up animation respects reduced motion. Use it for focused picker flows;
keep selection and creation state in the feature component. Label every control
and use explicit button types so picker actions cannot submit another form.

`shared/ui/modalGuard` (installed once in `main.tsx`) stops the page behind any
modal dialog from scrolling and keeps the field focused when a button is pressed
with the phone keyboard open. A new overlay that is not a modal `<dialog>` has to
be added to its selector. It also publishes `--visual-top` and
`--visual-height`; other modal dialogs are centred in that area, and a custom
overlay should use both so the phone keyboard does not cover it.

## Adding a screen or component

Follow master prompt section 3 (friendly, calm, mobile-first, low information density) and the user-approved Home / Inventory / Item Detail references. The images guide presentation; they do not establish API support for depicted actions.

1. Reuse tokens, primitives and the shared illustration mapping. Do not introduce another palette, card radius, font family or icon set per feature. Write colors, shadows and overlays as `var(--token)`, not hex or `rgba` literals; add a token only when it is used in two or more places or needs its own dark-mode value, and define it in both the light `:root` and `:root[data-theme='dark']` blocks unless one value fits both themes.
2. Lead with the next useful action and essential stock/state. Put history, batch detail and settings behind native disclosures. Keep labels next to decorative images.
3. Use semantic buttons/links and visible focus. Targets should be at least 44px, with 48px or more for main actions; support reduced motion.
4. Loading, empty and unavailable states must remain distinct from healthy stock. Error messages must not imply a saved mutation. Disabled forms should explain missing prerequisites.
5. Status text is an explicit display mapping (e.g. API `USE_SOON` → “Use soon”). Never derive expiry risk, shopping quantity or priority from dates/counts in CSS or JSX.
6. Check the screen at an actual 390 CSS px and a desktop width, including expanded forms and long names. Browser zoom can make an emulated device width differ from `innerWidth`; record the actual value.

## UI review standard

Review UI changes with the project skill `.claude/skills/web-design-guidelines` (Vercel Web Interface Guidelines, pinned snapshot in `references/command.md`). Precedence: master prompt → this guide and [conventions](conventions.md) → the skill. When a skill rule conflicts with an approved decision here, keep the decision and do not report it as a defect:

- Card layout, radii, the sage/ivory palette, Nunito, and the kawaii illustrations are approved identity; the skill has no rule on them and must not be used to restyle them.
- Copy rules for Title Case and `&` do not apply; EN and VI copy follow the locale files.
- URL state follows conventions: filters, selected IDs, and deep-link context go in the URL; temporary input and disclosure state stays local.
- Hydration rules do not apply (Vite SPA, no SSR). Virtualize a list only when a measured list size justifies it.
- The skill does not check color contrast or touch-target size. Check both in the browser against the rules above (44px targets, status text not carried by color alone).

Atomic Design remains a composition guideline: primitives compose into feature sections and pages inside `app/features/shared`. No atoms/molecules folder hierarchy or additional UI dependency is required for this style.
