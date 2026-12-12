# Increment 1 — portfolio and existing popup integration

Status: implemented and tested locally; not deployed. The migration plan was approved by Bass in this chat on 13 December 2026, with an explicit request to reuse existing project team functions.

## Result

- Added Project Management to the Project Teams navigation at `/project-management`.
- Portfolio views: All, My, Department, Marketing, Active, Upcoming, Completed and Needs attention. Filters: category, responsible/supporting department, manager, province, status, date range and search. Date ordering and compatible links to the existing calendar are available. Related tours are optional; partnership records remain in their existing workspace.
- The portfolio opens the existing RecordEditor/RecordPopup, not a new editor. Team shortcuts open the original ProjectTeam map under the same saved project ID and legacy kind. Directory references, responsibilities, coordination links, creator links, task editing/order/assignment and KPI panels continue through their existing APIs/components.
- Added Project setup inside the shared popup: category, account-linked manager, responsible department, supporting departments, province and visibility of existing Team/Tasks/KPI/Creator sections. Overview and History remain available; hidden sections retain records. Additional section panels are not presented as working toggles yet.
- Owner/Admin category controls add, rename, reorder, archive and restore stable category IDs. Explicit legacy Marketing Project and Exhibition types resolve to their approved category without rewriting their source rows; generic Project/Campaign remain Needs classification. Category changes do not change a project's legacy kind or team-map identity.
- Settings and category changes use the existing Marketing dataset row lock, properties, receipts and audit tables. Expected revisions reject stale edits; exact retries recover a lost acknowledgement; configuration/history/receipt/audit commit or roll back together. No second Project table or project copy is created.
- Added the explicit `workspace.projects` grant. Existing Marketing/Project role presets do not inherit it; only Owner/Admin have their existing all-pages privilege. Scoped project accounts still lose unrelated grants, cannot create other records or escape their selected IDs. No live member grant was changed.
- No sensitive finance fields were added to project/shared payloads. Metadata stays outside existing sharing allowlists. Existing finance and KPI financial approval boundaries are unchanged.

## Verification

- Full `npm run check` passed, including production build and existing source/history/sharing/privacy/finance regressions.
- `npm run test:unified-project-foundation` passed: category/model checks plus actual restricted-role Postgres persistence, receipts, history, replay, rollback on receipt failure, identity validation and unchanged original project cells/revisions.
- Project-scope tests additionally verify that the new organization grant is explicit, read-only grants cannot edit, edit grants work, and Marketing/Project presets remain ungranted. Original Team API regressions passed.
- `npm run test:unified-project-ui` passed in headless Chrome using synthetic project/finance-free fixtures: portfolio → original popup → existing team map; category/manager/department edit → Save Changes → reload; unchanged original project rows/team people; category filtering; desktop/mobile containment; no observed browser exceptions.
- Browser screenshots are saved at `/tmp/localalike-unified-projects/portfolio-desktop.png`, `existing-team.png`, `shared-project-setup.png`, `project-mobile.png` and `portfolio-mobile.png`. These contain synthetic data only. The browser fixture exercises the actual components with a synthetic HTTP service; restricted-role database/API testing is separate, not a claim of production end-to-end acceptance.

## Blocker / remaining work

This is the first approved increment, not completion of the full upgrade. No production deployment or data migration occurred. Complete encrypted backup/restore proof and source reconciliation before importing/backfilling live data. Source workbook remains unchanged. No financial approval, payment, email or public sharing action was submitted.

Remaining: contract milestones, central partner/product/client/document relationships, additional dashboard filters/personal saved views, detailed Finance mutations and credit notes/refunds, source import/reconciliation, Finance/Local Aroi/Local Alot receiving-head configuration, complete role acceptance and production verification. The staged calculator is not an authoritative financial writer.

Original development-task card remains unidentified; no unrelated task was used for Update visible progress and no original-card Work & history verification is claimed.

## Next

Continue the approved integration against existing expense/budget/Sales services, milestone/task links and central directories. Keep one authoritative writer per financial fact. Validate backups and rehearse the exact import manifest before live migration; preserve original IDs, URLs, source values and history.
