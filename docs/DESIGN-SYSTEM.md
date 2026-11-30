# Local Alike interface system

The shared interface follows Apple's principles of legibility, spatial consistency and restraint. The supplied dashboard reference informs compact navigation, grouped panels and large summary figures. Business content remains opaque and readable; translucency is reserved for the fixed navigation bar.

`app/design-system.css` defines semantic light/dark tokens, spacing, typography and the shared shell. Existing module styles use these same tokens: calendar, content editor, tasks, projects, KPI, sales, itineraries, finance, creators, ideas, connections and save notifications. Category/project colors remain data; do not use them as arbitrary navigation decoration. User-selected idea note colors retain their own contrast-aware text.

Appearance in the header offers System (default), Light and Dark. The choice is browser-local, persists across navigation and reload, and uses next-themes' pre-paint class initialization. Native inputs respect color-scheme. No settings API or role change is involved. Public project/report pages inherit the same appearance foundation.

Use foreground/card for primary text, muted-foreground for secondary text, primary for links and accent-foreground/accent for selection. Legacy solid actions use action-fill/on-accent; shared UI buttons use primary/primary-foreground. Semantic success, warning and danger each have foreground, soft background, border and solid variants. Do not reintroduce literal white content panels or blue-gray text values in module CSS.

The base uses the system font stack, an 8-point spacing rhythm, restrained corners and tabular numerals for data. Desktop navigation supports expanded/collapsed modes. Phones retain a labelled menu, scrolling data tables and a full-width content column. Reduced motion, reduced transparency, increased contrast and printing have explicit styles.

Validation: `npm run check` includes 4.5:1 contrast checks for both palettes. Browser verification uses a read-only fixture rendering the actual application components with synthetic data; it cannot write to production services. Check representative dashboards, forms/dialogs, tables and workspace metrics in both modes at desktop and phone sizes. Theme changes do not alter business logic, permissions, stored records or Apps Script deployments.

## Studio calendar density

The Studio command bar keeps view, date, search and New Record visible. Filters, Overview and Options use floating panels: mouse hover previews them, while click/keyboard/touch pins them until dismissed. Detailed filters remain in the existing sheet. Avoid putting summaries back above the calendar.

Month view shows a small active daily sample and one active timeline lane. Extra active records and Done/Published/Cancelled history remain accessible in labelled count popovers, without increasing week height. Week view allows more active entries; Expanded density reveals all active entries. History grouping is a presentation change and must not alter records or move dates. Other quiet states, such as past active tours, must stay active rather than being mistaken for completed work.

Calendar events use borderless soft filled chips: blue readiness, lavender blocked work, amber urgency, red attention, and neutral drafts. Timeline ribbons use category/project tints and one small category marker. Keep the grid faint and avoid repeating edges, dots, boxed icons and outlines on the same event. Status text remains accessible, with short visible status labels in wider day cells. Detail and overflow panels have their own theme surfaces because they render outside the Studio DOM. Never use muted-foreground as a card background. The calendar partition/layout regression runs in `npm run check`; browser checks must include busy finished records in both themes, not only new active records.

## Compact company shell

The desktop shell reserves a 64px icon rail and a 56px header. Navigation labels appear in tooltips and in a floating page menu; no submenu reserves canvas width. Hover previews the menu, click/keyboard pins it, and page selection always closes it. Pinning applies only until navigation/reload; the old persistent sidebar-expansion preference is ignored. Mobile keeps an explicit drawer with focus containment and closes/restores scrolling after selection. The current page name opens its section menu, and the search icon / Cmd-or-Ctrl K opens page search on demand. Keep accessible labels, keyboard focus restoration, permission-filtered entries, favourites and recent pages.

Shared cards, metric panels and secondary controls use quiet fills instead of perimeter borders. Tables retain faint row separators. Input focus, invalid states, workflow colors and increased-contrast boundaries remain explicit. Repeated Studio headings are visually hidden while distinct selected-project names remain visible; UGC uses one main content heading and keeps financial/reporting context.

## Workspace hiker mascot

The loading mascot is an original blue-haired outdoor character. Keep its rounded three-quarter face, swept blue hair, optimistic open smile, sage jacket with cream collar/cuffs, slate trousers and boots, blue backpack with shoulder strap/buckle and rolled mat. Outline color is a consistent muted navy; the illustration palette stays the same between themes. Only supporting trail surfaces follow semantic theme colors. Do not revert to a rectangular office-worker silhouette or stick limbs.

`WorkspaceOpening` owns the inline illustration, not readiness/authentication. The viewBox is 260 × 240; responsive CSS preserves that aspect ratio with automatic height. The default static pose must remain usable when animation is disabled. The SVG is decorative; the existing live loading message and Retry state carry accessible meaning. No progress bar or artificial wait.

Motion is generated offline by `scripts/generate-hiker-motion.cjs` into `app/workspace-hiker-motion.css`. Regenerate after changing hips, leg lengths or trail slope. Both leg segments stay rigid and meet at the knee; stance targets follow the scrolling trail speed, while swing targets lift and return along a smooth arc. The complete stride is 1.8 seconds, with a small half-stride body/pack/hair movement. Elbows articulate separately. Repeating terrain tiles use the same slope and period as their translation. `npm run check` validates the generated output and joint reconstruction. There is no animation runtime/library or per-frame React update.

Reduced-motion and failure stop all mascot/environment motion together, leaving the composed static illustration. Existing startup, auth, readiness, routing, retries and workspace reveal are retained. Future poses should preserve this face/outfit/silhouette; no additional mascot states are implemented here.

Placement: the illustrated hiker is reserved for the content variant of WorkspaceOpening while Studio records are initially pending. Root authentication/client-access fallbacks are text-only. Keep the global navigation and workspace command bar visible around record loading; preserve cached content during background refresh.
