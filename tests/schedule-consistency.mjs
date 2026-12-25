// One publishing status everywhere, and approval recognised the same way everywhere (25 Dec 2026 regression).
// M305 and M308 were approved and scheduled, yet the calendar showed an orange "Production tasks incomplete" warning
// within 24 hours, and M308's Creative still offered "Approve media". No network, no database.
import assert from "node:assert/strict";
import { evaluatePlan, fingerprint, packageSnapshot, publishDisplay } from "../lib/studio/publishing/plan.ts";
import { contentPlan, planStates, contentSignal, OVERDUE_GRACE } from "../lib/studio/content-plan.ts";
import { contentReadiness, PRODUCTION_DONE } from "../lib/studio/workflow.ts";
import { finalApprovals, mediaFinalApproval, mediaApproved } from "../lib/studio/publishing/final-approval.ts";
import { creativeManifest } from "../lib/studio/creative-model.ts";
import { advancePublishing } from "../lib/studio/publishing/engine.ts";

const HOUR = 3600000, now = Date.parse("2026-12-25T09:00:00Z");
const v = (id, digest) => ({ id, original: "o", preview: "p", thumbnail: "t", name: id + ".png", width: 1080, height: 1350, size: 1000, by: "maker@example.test", at: "2026-12-20T00:00:00Z", digest });
const creative = { revision: 3, assets: [{ id: "a1", versions: [v("v1", "d1")] }], comments: [], approvals: [] };
const dest = (extra = {}) => ({ id: "ig", channel: "Instagram", pageId: "p1", account: "Local Alike", language: "English", format: "Photo", caption: "Dear Santa, I have been good.", assets: ["a1"], plannedAt: now + 9.5 * HOUR, autoPublish: true, rightsConfirmed: true, rightsNote: "Confirmed at approval", ...extra });
const approvalOf = (d, c = creative, extra = {}) => { const s = packageSnapshot(d, c, ""); return { id: "A1", contentId: "M305", destinationId: d.id, approvalTask: "T548", fingerprint: fingerprint(s), snapshot: JSON.stringify(s), approvedBy: "bass@localalike.com", approvedAt: "2026-12-24T19:48:17Z", state: "valid", ...extra }; };
const approvalOnly = [{ id: "T548", title: "Final creative & auto-publish", owner: "Bass", done: true, cancelled: false, approval: true }];
const ctx = { contentId: "M305", now, connected: true, hasLiveLink: false, otherActiveJob: false, otherPosts: [] };
const evaluate = (d, extra = {}) => evaluatePlan({ destination: d, creative, cta: "", tasks: approvalOnly, ctx, approver: { name: "Bass", task: "T548" }, ...extra });
const queued = (d) => ({ id: "J1", status: "ready", scheduledAt: d.plannedAt, destinationId: d.id, planApproval: "A1" });
// The calendar as the post card builds it: server states → contentPlan → contentSignal.
const signal = (d, state, complete, at = now) => contentSignal(contentPlan([d], [], undefined, new Map([[d.id, state]])).posts, complete, at);

// 1. Approved and scheduled, 9.5 hours away, approval as the only task: the server says scheduled, the calendar stays blue
//    even when the content's own readiness reads false (the old override turned it orange).
const scheduled = evaluate(dest(), { approval: approvalOf(dest()), job: queued(dest()) });
assert.equal(scheduled.status, "scheduled", "approval task alone, approved, queued: scheduled");
const state = { status: "scheduled", done: 1, total: 1, blockers: [] };
assert.equal(signal(dest(), state, false).tone, "ready", "within 24h, scheduled: blue, never orange");
assert.equal(signal(dest(), state, true).tone, "ready");
// 2. More than 24 hours away: the same.
assert.equal(signal(dest({ plannedAt: now + 50 * HOUR }), state, false).tone, "ready");
// 3. The content status that follows production counts as production complete (the old rule accepted only Ready to Post).
const entry = (label) => ({ source: "Planner", status: "", record: { id: "M305", taskProgress: { completed: 1, total: 1 }, presentation: { label } } });
for (const label of ["Ready to Post", "Approved", "Scheduled", "Publishing"]) assert.equal(contentReadiness({ tables: {} }, entry(label)).ready, true, label + " is production complete");
for (const label of ["In production", "Needs Approval", "Blocked"]) assert.equal(contentReadiness({ tables: {} }, entry(label)).ready, false, label + " is not");
assert.ok(!PRODUCTION_DONE.has("Published"), "published is posted, not ready");

// 4. A genuine missing requirement inside 24 hours still warns, and says what is missing and where.
const waiting = signal(dest(), { status: "awaiting_approval", done: 0, total: 1, blockers: [{ kind: "approval", label: "Bass approval" }] }, false);
assert.equal(waiting.tone, "urgent");
assert.match(waiting.label, /Waiting for approval.*approve in Tasks/);
const tasks = signal(dest({ plannedAt: now + 50 * HOUR }), { status: "in_production", done: 0, total: 2, blockers: [{ kind: "task", label: "Design", owner: "Designer" }] }, false);
assert.equal(tasks.tone, "pending", "open task more than 24h away: grey");
assert.match(tasks.label, /finish in Tasks/);
assert.equal(signal(dest({ plannedAt: now + 50 * HOUR }), { status: "awaiting_approval", done: 1, total: 1, blockers: [{ kind: "approval", label: "Bass approval" }] }, false).tone, "approval", "awaiting approval: purple");

// 5. Publishing, published, failed, overdue and cancelled.
assert.equal(signal(dest(), { status: "publishing", done: 1, total: 1, blockers: [] }, false).tone, "publishing");
assert.equal(signal(dest(), { status: "published", done: 1, total: 1, blockers: [] }, false).tone, "published");
assert.equal(signal(dest(), { status: "failed", done: 1, total: 1, blockers: [{ kind: "check", label: "Meta rejected the image" }] }, false).tone, "error");
assert.equal(signal(dest(), { status: "cancelled", done: 0, total: 0, blockers: [] }, false).tone, null, "cancelled: no publishing alert");
// A scheduled post at its time is waiting for the minute scheduler, not overdue; after the grace it is.
assert.equal(signal(dest(), state, true, dest().plannedAt + 5 * 60000).tone, "ready");
assert.equal(signal(dest(), state, true, dest().plannedAt + OVERDUE_GRACE + 1).tone, "error");

// 6. Facebook and Instagram keep their own states; the least advanced decides the shared icon.
const fb = dest({ id: "fb", channel: "Facebook" }), ig = dest();
const mixed = contentPlan([ig, fb], [], undefined, new Map([["ig", state], ["fb", { status: "awaiting_approval", done: 1, total: 1, blockers: [{ kind: "approval", label: "Bass approval" }] }]])).posts;
assert.deepEqual(mixed.map((p) => p.display.key), ["scheduled", "waiting_approval"]);
assert.equal(contentSignal(mixed, false, now).tone, "urgent");
assert.match(contentSignal(mixed, false, now).label, /Instagram · Scheduled.*Facebook · Waiting for approval/);

// 7. A page refresh rebuilds the same status from the saved states.
const first = contentPlan([ig, fb], [], undefined, new Map([["ig", state], ["fb", state]]));
const again = contentPlan([ig, fb], [], undefined, planStates(first.posts));
assert.deepEqual(again.posts.map((p) => [p.display.key, p.progress]), first.posts.map((p) => [p.display.key, p.progress]));
assert.equal(contentSignal(again.posts, false, now).tone, "ready");

// 8. Media approved through Approve & schedule counts as media approval; the legacy record still counts on its own.
const covered = finalApprovals([approvalOf(dest())], [dest()], creative);
assert.deepEqual(Object.keys(covered), ["ig"]);
const media = mediaFinalApproval(creative, [dest()], covered);
assert.equal(media?.by, "bass@localalike.com");
assert.equal(mediaApproved(creative, media), true, "combined flow approves the media");
assert.equal(mediaApproved(creative, null), false, "no approval: Approve media stays");
const legacy = { ...creative, approvals: [{ manifest: creativeManifest(creative), by: "head@example.test", at: "2026-12-01T00:00:00Z" }] };
assert.equal(mediaApproved(legacy, null), true, "legacy media approval still counts");
// An invalidated or replaced approval does not.
assert.deepEqual(finalApprovals([approvalOf(dest(), creative, { state: "invalidated" })], [dest()], creative), {});

// 9. Any change to the approved package needs approval again: media, order, caption, account or time.
const changed = {
 media: [dest(), { ...creative, assets: [{ id: "a1", versions: [v("v1", "d1"), v("v2", "d2")] }] }],
 caption: [dest({ caption: "New words" }), creative],
 account: [dest({ pageId: "p2" }), creative],
 time: [dest({ plannedAt: dest().plannedAt + HOUR }), creative],
};
for (const [what, [d, c]] of Object.entries(changed)) {
 assert.deepEqual(finalApprovals([approvalOf(dest())], [d], c), {}, what + " changed: final approval no longer covers it");
 assert.ok(evaluate(d, { creative: c, approval: approvalOf(dest()) }).invalidate, what + " changed: the scheduler invalidates the approval");
}
// Media the approval never covered keeps its Approve media button.
const extra = { ...creative, assets: [...creative.assets, { id: "a2", versions: [v("v9", "d9")] }] };
assert.equal(mediaFinalApproval(extra, [dest()], finalApprovals([approvalOf(dest(), extra)], [dest()], extra)), null, "an unapproved upload is not approved by someone else's approval");
// An open review comment on the media also blocks it.
const commented = { ...creative, comments: [{ id: "c1", asset: "a1", version: "v1", text: "Crop", resolved: false }] };
assert.equal(mediaFinalApproval(commented, [dest()], covered), null);

// 10. Approval before production is complete waits for tasks; completing them makes it eligible to queue once.
const open = [{ id: "T1", title: "Design", owner: "Designer", done: false, cancelled: false }, ...approvalOnly];
assert.equal(publishDisplay(evaluate(dest(), { tasks: open, approval: approvalOf(dest()) }).status).key, "planned");
const ready = evaluate(dest(), { tasks: [{ ...open[0], done: true }, ...approvalOnly], approval: approvalOf(dest()) });
assert.equal(ready.action.kind, "queue");
assert.equal(evaluate(dest(), { approval: approvalOf(dest()), job: queued(dest()) }).action.kind, "none", "already queued: never queued again");

// 11. The engine: a Meta timeout after the post was sent is uncertain, never retried; finished jobs are never advanced.
const job = (status, checkpoint = {}) => ({ id: "J1", contentId: "M305", status, revision: 0, lease: "", leaseUntil: 0, createdAt: "", payload: { platform: "instagram", targetId: "ig1", pageId: "p1", caption: "c", graphics: ["g"], assets: ["a1"] }, checkpoint: { media: ["m1"], container: "k1", ...checkpoint } });
let posts = 0;
const port = (fail) => ({ save: async () => {}, read: async () => ({ status_code: "FINISHED" }), mediaUrl: async () => "https://example.test/m.jpg", post: async () => { posts++; if (fail) { const e = Error("timeout"); throw e; } return "post1"; } });
const timedOut = job("publishing");
await advancePublishing(timedOut, port(true));
assert.equal(timedOut.status, "uncertain", "accepted-maybe: held for verification");
assert.match(timedOut.checkpoint.error, /do not repost/);
for (const status of ["published", "uncertain", "failed", "cancelled"]) { const j = job(status); posts = 0; await advancePublishing(j, port(false)); assert.equal(posts, 0, status + ": never sent again"); assert.equal(j.status, status); }
// A step interrupted mid-request is never repeated blindly.
const interrupted = job("publishing", { inflight: true }); posts = 0;
await advancePublishing(interrupted, port(false));
assert.equal(interrupted.status, "uncertain"); assert.equal(posts, 0);

console.log("PASS schedule consistency: scheduled stays blue inside 24h, Scheduled/Approved/Publishing count as production done, genuine gaps warn with where to fix them, purple/grey/blue/green/red/cancelled, scheduler grace, independent Facebook/Instagram, refresh-stable, combined and legacy media approval, changed media/caption/account/time need reapproval, unapproved uploads stay unapproved, approval before and after production, Meta timeout held as uncertain, finished jobs never re-sent.");
