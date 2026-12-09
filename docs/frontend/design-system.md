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
- Home attention cards, Inventory rows, Item Detail, Shopping items, and Quick Purchase share `ItemVisual` or the same item-name resolver. Home, Inventory, Shopping, and Households navigation use their corresponding controls SVGs.
- Add new artwork under the matching directory and update the alias list only when a filename needs another item name. Do not create icons in component code.
- Import SVG URLs through Vite; never hardcode generated build filenames or local disk paths in screen components. Keep a square viewBox, transparent background, and no embedded text so artwork scales cleanly.
- Decorative images use empty alt text; visible item names and navigation labels carry meaning. Keep status symbols and labels independent of the illustration.
- The supplied SVGs are decorative and do not encode stock health or available actions. Do not draw additional assets until requested.

## Screen hierarchy

- **Home:** follow the approved reference layout: prominent search below the brand, Needs Attention, adjacent green Use and pale sage Restock shortcuts, one Shopping Trip summary card, and bottom navigation. **Keep the attention and quick-action cards in two equal columns even on smartphones.** Show at most two Needs Attention entries in API order; each card contains only the backend status label, matching item illustration or placeholder, item name, and backend stock amount or backup count. Hide the section when empty. Warm alert colors are limited to the supplied attention state. The See all link opens Inventory; individual cards open Item Detail. Use and Restock open Inventory with `?intent=use|restock`, which shows a dismissible “choose an item” banner without changing filters; choosing an item opens Item Detail with `?action=` and focuses the matching Use, Restock, level, or backup control once. The Use form offers fixed −1/−2 chips that only fill the quantity; the user still confirms. No stock action or priority calculation runs on Home. Treat reference-image sample counts and product stickers as decorative, not API evidence.
- **Inventory:** keep search and common quick filters near the top. Put Check Location links in the clearly labeled “More filters” area; these are distinct from filtering by location. Place the primary Add Item launcher above the list. On smartphones it opens the existing accessible Add Item modal; desktop keeps the form layout. Grouped quantity amounts come from the API's per-location `quantity`; ungrouped amounts and assessment chips come from the API. Suggestions and Use Soon remain API results below the list. Rows provide a quick-use button when supported by the API fields: simple QUANTITY items (opened tracking off, stock above zero) use “−1”; FIVE_LEVEL items above EMPTY move down one level; present PRESENCE_BACKUP items become “Out”. There is no row quick-use action for opened-tracking or zero-stock QUANTITY items, EMPTY FIVE_LEVEL items, or absent PRESENCE_BACKUP items. Keep the button target at least 44px and the row usable at 320px without horizontal scrolling. Activating the button does not activate the row Link or lifecycle swipe. After successful use, show a `role=status` bar with the item and use summary; quantity use notes “earliest expiry first”. Show Undo only while the server reports it eligible, and refresh the list after Undo.
- **Item Detail:** item name and illustration lead, followed immediately by the active item's daily actions on mobile and desktop. Quantity Use / Restock disclosures and applicable opened-stock actions stay together; forms expand only when needed. Five-level and presence/backup items show their mode-specific state actions and backup addition in the same position; Open refill appears only when the assessment recommends it. Current stock/state and assessment follow the actions. Batch breakdown and activity remain in a disclosure below them; Admin stock settings remain secondary and collapsed. Show a batch location name only when the detail response supplies one.
- **Settings:** personal, browser-level sections come first (Appearance and language, Notifications, Push), then the selected household (name open; shopping defaults, inventory defaults, and catalog in collapsed disclosures), Offline use, pending deletion requests, an Admin-only collapsed Danger zone for Delete household, and Sign out last. Jump links form one horizontally scrolling row on phones.
- **Auth, households, Shopping:** reuse the ivory canvas, warm surfaces, green actions, type scale, focus ring, and responsive spacing while retaining existing workflows.

Primary navigation is Home, Inventory, Shopping, and Households; Settings is the gear link in the top bar. This intentionally differs from the master prompt's “More / Settings” tab (owner decision, 2026-12-08); the Households tab may later become a broader menu.

Below 700px, the main content uses a single-column layout and shared navigation moves to the bottom with safe-area padding. Home keeps its two-column attention/quick-action card layout on phones. The top bar is sticky; it shows the tagline at the top and hides it only in the compact scrolled state. Main content reserves space for fixed navigation and scroll targets account for the sticky header. Quantity Use / Restock buttons share a row when closed and expand to full width for forms. Treat 320 and 390 CSS px as review widths. Touch targets should remain roughly 44 px or more. Inventory uses the queried read response for search, filtering, and location/category groups; named location groups and per-location stock come from the API.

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
