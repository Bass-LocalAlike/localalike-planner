# Department head acceptance in Roles & Access

User decision: department heads accept intake, and the permitted departments must be configurable in Roles & Access. This setting is separate from ordinary page editing and other approvals. No existing person receives an automatic acceptance grant in this release.

## Configuration

Roles & Access now contains Department head acceptance. Choose an existing person and explicitly select C-Levels, Marketing, Central Team, Sales, Operations and/or Project Teams, then Save head acceptance. A head may cover several departments. Marketing Head, Sales Head and Project Team Head presets offer on-screen suggestions only; they do not save or grant anything automatically. Owner acceptance can be configured here without changing the immutable Owner role.

Save sign-in, role and page access first. Each saved acceptance policy is bound to that account's current access version. Any later account access save suspends acceptance until explicitly reconfirmed. The setting does not grant access to unrelated source records, publishing, spending, finance approval, final approval or external communications.

An existing non-Owner account must have sign-in access, exactly one matching active Directory entry and unrestricted company-account scope. Selected-project-only accounts cannot receive department-wide authority. Inactive, missing or ambiguous directory accounts fail closed. Revocation to no departments remains available for old/ineligible policies. Deleting/recreating an account does not reactivate its old policy. No saved configuration is a new sign-in grant.

## Storage and server boundary

Uses the existing private application D1 connection, with lazy tables assignment_head_policies and assignment_head_receipts. No new provider, paid plan, browser database credential or public SQL route. Policies have expected revisions; an atomic policy+receipt batch retains actor, before/after departments and request fingerprint. A database membership-version fence rejects an account change during save. Exact retries return acknowledgement without rolling newer policy state back. Receipt history is retained for audit; do not delete these tables as a rollback shortcut.

GET/POST /api/roles/department-acceptance require the existing settings.roles edit permission. POST also validates same-origin requests and takes the manager actor from the authenticated server session, never form fields. Settings are no-store. Directory/role errors do not enable acceptance.

acceptanceDepartmentsFor accepts only a trusted authenticated server Actor. It returns no departments for agents/workflows, malformed configuration, missing/inactive/scoped accounts or changed access versions. Future intake APIs must call it for each human decision and recheck original request/source permissions. Never pass browser-supplied actor kind or configured authority into transitionIntake. A displayed role label or client checkbox is not decision authority.

## Frontend recovery

The settings form retains an uncertain write's original request in manager-scoped session storage and retries it unchanged. It has bounded reads/writes and always releases Saving after confirmation/failure. A confirmed save refreshes current policy; stale settings cannot silently overwrite a newer revision. Refresh rebinds the displayed draft to the current policy. Account changes remount the component. If the directory is unavailable, show the failure and do not invent eligible people.

## Activation boundary

This release enables configuration of acceptance scope, not request sending. The Assign Work brief remains a non-submitting preview. Request persistence/outbox, source-validated intake, notifications and an acceptance UI still require the documented intake activation gates. No grant has been made to a real user during verification. The existing Google sign-in handoff still blocks signed-in live browser verification; do not work around it or claim that browser check passed.

## Request storage phase — 4 December 2026

The current runtime now supports private personal drafts, submission to an explicitly configured active head, and sender/head inbox views. See [Saved requests](SAVED-REQUESTS.md) for the current authority, recovery and release boundaries. Earlier non-submitting descriptions are historical. Human acceptance and execution creation are still not exposed; no real grants were created.

Human review is now implemented in the request API/detail panel: prepare, respond, accept and decline. Owner choices currently use explicit effective receiving heads; staff delegation remains separate. See SAVED-REQUESTS.md for current authority/fencing and release limits. Earlier disabled-acceptance descriptions are historical.
