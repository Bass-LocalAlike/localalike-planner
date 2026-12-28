# Component registry

`lib/marketing-direction/workspace/registry.ts` holds one entry for each of the 99 component types. The entry gives the type its picker card, default content, form fields, validation, width limits and data needs. `app/marketing-direction/studio/blocks.tsx` draws it by its `view`.

## What an entry sets

| Part | Where |
|---|---|
| Type and schema version | `type`, `SCHEMA_VERSION` (1). Both are saved with the component |
| Schema and validation | `fields`; `cleanComponent` drops unknown fields and refuses bad colours, links, numbers and choices |
| Default content | `make()`, and `data()` for charts and tables |
| Renderer | `view`, in `blocks.tsx`; charts in `chart.tsx`; tables in `sheet-view.tsx` |
| Editor | On the canvas, and in `panel.tsx` from the same `fields` |
| Data | `needs: "dataset"` or `"media"` |
| Layout | `span` is the starting width and `min` the narrowest, out of 12 columns |
| Permissions | From its section, or a grant on the component itself; `sensitive` marks financial content |
| Export | Charts: picture and numbers. Tables: CSV. Files: the original. Everything: print |

## Add a type

1. Add an entry with `add(...)` in `registry.ts`. Reuse an existing `view` if one fits.
2. For a new `view`, draw it in `blocks.tsx`, including its empty state, and give it a slide limit in `present.tsx` when it can grow long.
3. Run `node tests/marketing-workspace.cjs` and `node tests/marketing-workspace-ui.mjs`. Both go through the whole registry, so the new type is included.

If the fields of an existing type change, raise the version and convert older content in `cleanComponent`. Never rename a `type`.

## Commercial blocks

`commercial-metric`, `commercial-chart` and `commercial-product` save only the chosen figure or product. `studio/commercial.tsx` reads `/api/pricing` in the viewer's browser, so each person sees what their own access to Products & Pricing allows and **Restricted** for the rest. A year without a costed trip shows a dash.

## Test matrix

**Yes** means the step ran for that type in the last full run. **By view** means it ran on other types that share the same editing code, not on this one.

- *Add and save*: added from the picker and saved in the browser, and saved and read back through the engine.
- *Draws*: drawn with sample Thai and English content in light and dark, without spilling out of its frame.
- *In the mix*: part of the 34-component page used for moving, resizing, undo, reload and all six screen sizes.
- *Bad input*: a wrong value for this type is refused in the engine test. The other types share the same field rules.

| Group | Type | Name | Width (min) | Needs | View | Add and save | Draws | Responsive | In the mix | Bad input |
|---|---|---|---:|---|---|---|---|---|---|---|
| Text | `heading` | Heading | 12 (3) | – | heading | Yes | Yes | Yes | Yes | By rule |
| Text | `subheading` | Subheading | 12 (3) | – | heading | Yes | Yes | By view | By view | By rule |
| Text | `richtext` | Rich text | 12 (3) | – | rich | Yes | Yes | By view | By view | By rule |
| Text | `bullets` | Bullet list | 6 (3) | – | list | Yes | Yes | Yes | Yes | By rule |
| Text | `numbered` | Numbered list | 6 (3) | – | list | Yes | Yes | Yes | Yes | By rule |
| Text | `quote` | Quote | 6 (3) | – | quote | Yes | Yes | Yes | Yes | By rule |
| Text | `callout` | Callout | 12 (3) | – | callout | Yes | Yes | Yes | Yes | By rule |
| Text | `highlight` | Highlight | 12 (3) | – | highlight | Yes | Yes | By view | By view | By rule |
| Text | `divider` | Divider | 12 (3) | – | divider | Yes | Yes | Yes | Yes | By rule |
| Text | `accordion` | Accordion | 12 (3) | – | accordion | Yes | Yes | By view | By view | By rule |
| Text | `expandable` | Expandable text | 12 (3) | – | accordion | Yes | Yes | By view | By view | By rule |
| Text | `infocards` | Information cards | 12 (3) | – | cards | Yes | Yes | Yes | Yes | By rule |
| Text | `steps` | Steps | 12 (3) | – | steps | Yes | Yes | Yes | Yes | By rule |
| Text | `notes` | Notes | 6 (3) | – | notes | Yes | Yes | By view | By view | By rule |
| Metrics | `kpi` | KPI card | 3 (3) | – | kpi | Yes | Yes | Yes | Yes | By rule |
| Metrics | `target-actual` | Target versus actual | 4 (3) | – | versus | Yes | Yes | By view | By view | By rule |
| Metrics | `progress` | Progress bar | 6 (3) | – | progress | Yes | Yes | By view | By view | By rule |
| Metrics | `percent-change` | Percentage change | 3 (3) | – | change | Yes | Yes | By view | By view | By rule |
| Metrics | `yoy` | Year-over-year growth | 4 (3) | – | yoy | Yes | Yes | Yes | Yes | By rule |
| Metrics | `achievement` | Achievement indicator | 3 (3) | – | ring | Yes | Yes | Yes | Yes | By rule |
| Metrics | `budget-use` | Budget utilisation | 6 (3) | – | progress | Yes | Yes | By view | By view | By rule |
| Metrics | `revenue-breakdown` | Revenue breakdown | 6 (3) | – | breakdown | Yes | Yes | By view | By view | By rule |
| Metrics | `forecast` | Forecast card | 4 (3) | – | forecast | Yes | Yes | By view | By view | By rule |
| Metrics | `scorecard` | Scorecard | 12 (3) | – | scorecard | Yes | Yes | Yes | Yes | By rule |
| Metrics | `performance-summary` | Performance summary | 12 (3) | – | summary | Yes | Yes | By view | By view | By rule |
| Metrics | `variance` | Financial variance | 12 (3) | – | summary | Yes | Yes | By view | By view | By rule |
| Charts | `bar` | Vertical bar | 6 (3) | dataset | chart | Yes | Yes | Yes | Yes | Yes |
| Charts | `hbar` | Horizontal bar | 6 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `grouped` | Grouped bar | 6 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `stacked` | Stacked bar | 6 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `stacked100` | 100% stacked bar | 6 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `line` | Line | 6 (3) | dataset | chart | Yes | Yes | Yes | Yes | By rule |
| Charts | `multiline` | Multi-series line | 8 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `area` | Area | 6 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `stackedarea` | Stacked area | 8 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `pie` | Pie | 4 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `donut` | Donut | 4 (3) | dataset | chart | Yes | Yes | Yes | Yes | By rule |
| Charts | `combo` | Bar and line | 8 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `waterfall` | Waterfall | 8 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `funnel` | Funnel | 6 (3) | dataset | chart | Yes | Yes | Yes | Yes | By rule |
| Charts | `radar` | Radar | 6 (3) | dataset | chart | Yes | Yes | Yes | Yes | By rule |
| Charts | `scatter` | Scatter | 6 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `bubble` | Bubble | 6 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `heatmap` | Heatmap | 8 (3) | dataset | chart | Yes | Yes | Yes | Yes | By rule |
| Charts | `treemap` | Treemap | 6 (3) | dataset | chart | Yes | Yes | Yes | Yes | By rule |
| Charts | `histogram` | Distribution | 6 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Charts | `sparkline` | Sparkline | 3 (3) | dataset | chart | Yes | Yes | By view | By view | By rule |
| Tables | `table` | Table | 12 (4) | dataset | table | Yes | Yes | Yes | Yes | By rule |
| Media | `image` | Image | 6 (3) | media | gallery | Yes | Yes | By view | By view | By rule |
| Media | `gallery` | Image gallery | 12 (3) | media | gallery | Yes | Yes | Yes | Yes | By rule |
| Media | `carousel` | Carousel | 12 (3) | media | carousel | Yes | Yes | By view | By view | By rule |
| Media | `masonry` | Masonry gallery | 12 (3) | media | masonry | Yes | Yes | By view | By view | By rule |
| Media | `side-by-side` | Side by side | 12 (3) | media | gallery | Yes | Yes | By view | By view | By rule |
| Media | `before-after` | Before and after | 8 (3) | media | before | Yes | Yes | Yes | Yes | By rule |
| Media | `video` | Video | 8 (3) | media | video | Yes | Yes | By view | By view | By rule |
| Media | `logos` | Logo collection | 12 (3) | media | logos | Yes | Yes | By view | By view | By rule |
| Media | `downloads` | Downloads | 6 (3) | media | downloads | Yes | Yes | By view | By view | By rule |
| Media | `moodboard` | Moodboard | 12 (3) | media | masonry | Yes | Yes | By view | By view | By rule |
| Media | `references` | Creative references | 12 (3) | media | refs | Yes | Yes | By view | By view | Yes |
| Media | `approved-rejected` | Approved and rejected | 12 (3) | media | verdict | Yes | Yes | By view | By view | By rule |
| Strategy | `swot` | SWOT matrix | 12 (3) | – | slots | Yes | Yes | Yes | Yes | By rule |
| Strategy | `positioning` | Positioning matrix | 6 (3) | – | matrix | Yes | Yes | By view | By view | By rule |
| Strategy | `canvas` | Business model canvas | 12 (3) | – | canvas | Yes | Yes | By view | By view | By rule |
| Strategy | `persona` | Customer persona | 6 (3) | – | persona | Yes | Yes | Yes | Yes | By rule |
| Strategy | `journey` | Customer journey map | 12 (3) | – | records | Yes | Yes | By view | By view | By rule |
| Strategy | `marketing-funnel` | Marketing funnel | 12 (3) | – | funnel | Yes | Yes | By view | By view | By rule |
| Strategy | `segmentation` | Audience segmentation | 12 (3) | – | records | Yes | Yes | By view | By view | By rule |
| Strategy | `value-proposition` | Value proposition | 12 (3) | – | slots3 | Yes | Yes | By view | By view | By rule |
| Strategy | `pillars` | Strategic pillars | 12 (3) | – | cards | Yes | Yes | By view | By view | By rule |
| Strategy | `competitors` | Competitor comparison | 12 (3) | – | records | Yes | Yes | By view | By view | By rule |
| Strategy | `okr` | Objectives and key results | 12 (3) | – | okr | Yes | Yes | Yes | Yes | By rule |
| Strategy | `decision-matrix` | Decision matrix | 12 (3) | – | decision | Yes | Yes | By view | By view | By rule |
| Strategy | `risk` | Risk matrix | 12 (3) | – | risk | Yes | Yes | Yes | Yes | Yes |
| Strategy | `brand-statement` | Brand positioning statement | 12 (3) | – | statement | Yes | Yes | By view | By view | By rule |
| Planning | `timeline` | Timeline | 12 (3) | – | timeline | Yes | Yes | Yes | Yes | By rule |
| Planning | `roadmap` | Roadmap | 12 (3) | – | roadmap | Yes | Yes | Yes | Yes | By rule |
| Planning | `milestones` | Milestones | 6 (3) | – | tracker | Yes | Yes | Yes | Yes | By rule |
| Planning | `calendar` | Calendar | 12 (3) | – | calendar | Yes | Yes | By view | By view | By rule |
| Planning | `quarterly` | Quarterly plan | 12 (3) | – | slots | Yes | Yes | By view | By view | By rule |
| Planning | `campaign` | Campaign overview | 6 (3) | – | sheetcard | Yes | Yes | Yes | Yes | By rule |
| Planning | `actions` | Action list | 6 (3) | – | tracker | Yes | Yes | Yes | Yes | By rule |
| Planning | `raci` | Responsibility matrix | 12 (3) | – | records | Yes | Yes | By view | By view | By rule |
| Planning | `linked-projects` | Linked projects | 6 (3) | – | links | Yes | Yes | By view | By view | By rule |
| Planning | `linked-content` | Linked content | 6 (3) | – | links | Yes | Yes | By view | By view | By rule |
| Planning | `linked-tasks` | Linked tasks | 6 (3) | – | links | Yes | Yes | By view | By view | By rule |
| Planning | `dependencies` | Dependencies | 12 (3) | – | records | Yes | Yes | By view | By view | By rule |
| Brand | `palette` | Colour palette | 12 (3) | – | palette | Yes | Yes | Yes | Yes | Yes |
| Brand | `type-specimen` | Typography specimen | 12 (3) | – | type | Yes | Yes | By view | By view | By rule |
| Brand | `logo-usage` | Logo guidelines | 12 (3) | – | cards | Yes | Yes | Yes | Yes | By rule |
| Brand | `spacing` | Spacing and sizing | 6 (3) | – | spacing | Yes | Yes | By view | By view | By rule |
| Brand | `tokens` | Design tokens | 12 (3) | – | records | Yes | Yes | By view | By view | By rule |
| Brand | `platform-specs` | Platform specifications | 12 (3) | – | records | Yes | Yes | By view | By view | By rule |
| Brand | `creative-templates` | Creative templates | 12 (3) | – | cards | Yes | Yes | By view | By view | By rule |
| Brand | `dos-donts` | Do and don’t | 12 (3) | – | dos | Yes | Yes | By view | By view | By rule |
| Brand | `brand-assets` | Brand assets | 6 (3) | media | downloads | Yes | Yes | By view | By view | By rule |
| Layout | `group` | Group | 12 (3) | – | group | Yes | Yes | By view | By view | By rule |
