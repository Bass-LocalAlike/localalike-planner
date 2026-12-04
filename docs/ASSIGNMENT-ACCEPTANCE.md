# Assignment intake: human acceptance

User decision: every department request requires human acceptance initially. No automatic agent acceptance. This release implements a tested domain policy and a non-submitting brief preview. It does not activate intake persistence, grant department access, select leads, start coordinators, or create execution records.

## Flow

1. A signed-in human prepares and submits the original request. Record their verified email and personal identity or explicitly authorised represented department. Original source system/type/ID is optional; never invent an existing record for an unlinked request.
2. The receiving coordinator prepares a summary and proposed deliverables, asks missing questions and may suggest an owner/date. Suggestions do not become commitments. Clarification replies are recorded without replacing the submitted brief.
3. When essential clarification is resolved, put the request in Awaiting human acceptance. The coordinator can reach this state but cannot accept, even if a permission payload accidentally includes a lead department for an agent actor.
4. A configured human lead for the receiving department confirms acceptance, an authorised active owner, agreed scope and agreed deadline. Keep requested and agreed dates separate. A missing lead blocks acceptance.
5. Only after acceptance may an authorised execution adapter create/link the actual work. Acceptance itself has no creation side effect. Link by domain and permanent ID, retaining request ID, submitting person and represented department on every link. Marketing projects and company projects remain distinct domains.
6. Declining requires a human receiving lead and reason. A requester may withdraw before acceptance; cancelling accepted work needs its own future execution-aware process. No silent removal or reopening.

Acceptance authorises work intake only. It is not publishing permission, spending authority, a financial approval, final content approval or permission to communicate externally. Existing safeguards apply independently.

## Trusted authority boundary

lib/assignments/model.ts is a pure server-side policy module with explicit Actor and Authority context. Actor kind, verified email, receiving lead/coordinator departments, visible departments, assignable owner emails and representation authorisation references must be resolved from trusted server configuration. Never accept these as browser-submitted authority or infer them from an ordinary page permission, job title or display name. Roles & Access now supports explicit per-person department acceptance configuration; role presets alone grant nothing. See docs/DEPARTMENT-HEAD-ACCESS.md. No actual lead assignments were made during implementation.

The policy preserves immutable original identity, receiving department, source and submitted brief. Transitions check scope, human/agent distinction, state and expected revision. Request-specific fingerprints preserve exact retry identity; a replay returns the latest state and cannot roll back later links. Execution links deduplicate by domain+ID. Requester and assignee are separate identities.

This pure model is not durable persistence. Before activation, use a transactionally stored expected revision, durable request receipts and audit events, with a pending execution outbox for acceptance-to-record creation. The outbox must recheck acceptance/current request revision and permissions and use a stable execution-create request ID. A worker retry must reconcile the same existing record, not create another. Validate every existing source and target record through its original access boundary. Do not treat link metadata alone as proof of an existing or authorised business record.

## Preview behaviour

Assign Work retains department selection and now offers an on-page brief preview: outcome, deliverables, context/references and optional requested date. Review lists missing essentials. It clearly identifies the human acceptance boundary and lead setup as pending. It sends nothing and creates no request/task/content record. Preview text is not persisted, sent to an AI provider or represented as an AI review. Leaving/switching department clears it. My Requests remains Updating; work hubs still show existing records.

## Activation gates

- Configure department heads in Roles & Access using Department head acceptance. One person can cover several departments. Save the explicit scopes for verified active accounts; the setting records the manager, expected revision and request receipt.
- Resolve real department memberships, coordinator identities, representation/delegation rights and allowed execution owners, without broadening existing source access implicitly.
- Add durable request/receipt/outbox storage, server-checked intake APIs and request-specific visibility. No API is exposed in this preparation release.
- Implement source-validated request links, notifications, sent/incoming views and human acceptance UI against the same policy. Keep existing production records and source writers intact while Tracker migration remains staged.
- Verify submit/clarify/accept/create/retry/revoke flows end to end with authorised accounts before enabling submission. Publishing, finance and message sending remain separate.

## Request storage phase — 4 December 2026

The current runtime now supports private personal drafts, submission to an explicitly configured active head, and sender/head inbox views. See [Saved requests](SAVED-REQUESTS.md) for the current authority, recovery and release boundaries. Earlier non-submitting descriptions are historical. Human acceptance and execution creation are still not exposed; no real grants were created.

Human review is now implemented in the request API/detail panel: prepare, respond, accept and decline. Owner choices currently use explicit effective receiving heads; staff delegation remains separate. See SAVED-REQUESTS.md for current authority/fencing and release limits. Earlier disabled-acceptance descriptions are historical.
