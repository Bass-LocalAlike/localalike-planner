// One publishing status everywhere. The server evaluation (lib/studio/publishing/plan.ts) decides; the Tasks tab, the
// record's overview card, the content status, the calendar and My Approvals all read it through publishDisplay.
// Regression for the M311–M316 case: approved and scheduled on the server, "Waiting for approval" on the overview card.
import assert from "node:assert/strict";
import { evaluatePlan, fingerprint, packageSnapshot, publishDisplay } from "../lib/studio/publishing/plan.ts";
import { contentPlan, planStates } from "../lib/studio/content-plan.ts";
import { milestones } from "../lib/studio/publishing-schedule.ts";
import { advance } from "../lib/workforce/model.ts";
import { latestProgress } from "../lib/workforce/work-status.ts";

const HOUR = 3600000, now = Date.parse("2026-12-25T02:00:00Z"), at = Date.parse("2026-12-30T18:30:00+07:00");
const version = { id: "v1", original: "o", preview: "p", thumbnail: "t", name: "a.png", width: 1080, height: 1350, size: 1000, by: "maker@example.test", at: "2026-12-20T00:00:00Z", digest: "d1" };
const creative = { revision: 3, assets: [{ id: "a1", versions: [version] }], comments: [], approvals: [] };
const dest = (extra = {}) => ({ id: "ig", channel: "Instagram", pageId: "p1", account: "@localalike", format: "Photo", caption: "2026 was a lot. Thailand was the good part.", assets: ["a1"], plannedAt: at, autoPublish: true, rightsConfirmed: true, ...extra });
const ctx = { contentId: "M311", now, connected: true, hasLiveLink: false, otherActiveJob: false, otherPosts: [] };
const tasksDone = [{ id: "T1", title: "Design", owner: "Designer", done: true, cancelled: false }, { id: "AP", title: "Final creative & auto-publish", owner: "Bass", done: true, cancelled: false, approval: true }];
const tasksOpen = [{ ...tasksDone[0], done: false }, tasksDone[1]];
const approvalFor = (d) => ({ id: "A1", contentId: "M311", destinationId: d.id, approvalTask: "AP", fingerprint: fingerprint(packageSnapshot(d, creative, "")), snapshot: "{}", approvedBy: "bass@localalike.com", approvedAt: "2026-12-24T10:00:00Z", state: "valid" });
const evaluate = (d, extra = {}) => evaluatePlan({ destination: d, creative, cta: "", tasks: tasksDone, ctx, approver: { name: "Bass", task: "AP" }, ...extra });
const shown = (e) => publishDisplay(e.status, e.blockers);

// The fixture itself passes every check, so each case below changes one thing.
assert.deepEqual(evaluate(dest()).checks.filter((c) => !c.ok && c.id !== "language"), [], "fixture checks pass");

// 1. Approval outstanding: waiting for approval, even while tasks are open too.
assert.equal(shown(evaluate(dest())).label, "Waiting for approval");
assert.equal(shown(evaluate(dest(), { tasks: tasksOpen })).label, "Waiting for approval");

// 2. Approved before production is complete: waiting for tasks, never scheduled.
let e = evaluate(dest(), { tasks: tasksOpen, approval: approvalFor(dest()) });
assert.equal(shown(e).label, "Waiting for tasks"); assert.equal(e.action.kind, "none"); assert.match(shown(e).reason, /Design/);

// 3. Production finished after approval: eligible, the server queues one job.
e = evaluate(dest(), { approval: approvalFor(dest()) });
assert.equal(e.eligible, true); assert.equal(e.action.kind, "queue");

// 4. Approval with the job created: Scheduled. A second evaluation asks for nothing, so no duplicate job.
const job = { id: "J1", status: "ready", scheduledAt: at, destinationId: "ig", planApproval: "A1" };
e = evaluate(dest(), { approval: approvalFor(dest()), job });
assert.equal(e.status, "scheduled"); assert.equal(shown(e).label, "Scheduled"); assert.equal(e.action.kind, "none", "no second job");

// 5. A creative change after approval: the job is withdrawn and the post needs a new approval.
e = evaluate(dest({ caption: "A different caption" }), { approval: approvalFor(dest()), job });
assert.equal(e.action.kind, "cancel_job"); assert.equal(shown(e).label, "Reapproval required"); assert.match(shown(e).reason, /caption/i);

// 6. Missing media or rights: blocked, with the reason.
assert.equal(shown(evaluate(dest({ rightsConfirmed: false }), { approval: approvalFor(dest({ rightsConfirmed: false })) })).label, "Blocked");
assert.ok(shown(evaluate(dest({ rightsConfirmed: false }), { approval: approvalFor(dest({ rightsConfirmed: false })) })).reason, "names what is missing");

// 7. Publishing, published, failed and cancelled jobs.
assert.equal(shown(evaluate(dest(), { approval: approvalFor(dest()), job: { ...job, status: "publishing" } })).label, "Publishing");
assert.equal(shown(evaluate(dest(), { approval: approvalFor(dest()), job: { ...job, status: "published" } })).label, "Published");
e = evaluate(dest(), { approval: approvalFor(dest()), job: { ...job, status: "failed", error: "Instagram rejected the image size." } });
assert.equal(shown(e).label, "Failed"); assert.equal(shown(e).reason, "Instagram rejected the image size.");
assert.equal(shown(evaluate(dest({ planCancelled: true }), { approval: approvalFor(dest()), job })).label, "Cancelled");

// 8. Mixed destinations stay independent: Facebook waits for approval while Instagram is scheduled.
const fb = dest({ id: "fb", channel: "Facebook", account: "Local Alike" });
assert.equal(shown(evaluate(fb)).label, "Waiting for approval");
assert.equal(shown(evaluate(dest(), { approval: approvalFor(dest()), job })).label, "Scheduled");

// 9. The overview card after a full reload. The record carries the server's saved states (plan-index); the destination
// itself still has an old approvedRevision from the legacy flow. The card must say Scheduled, as the Tasks tab does.
const versions = [{ ...dest(), approvedRevision: 1 }, { ...fb, approvedRevision: undefined }];
const saved = new Map([["ig", { status: "scheduled", done: 1, total: 1, blockers: [] }], ["fb", { status: "awaiting_approval", done: 1, total: 1, blockers: [{ kind: "approval", label: "Final creative & auto-publish approval", owner: "Bass" }] }]]);
const jobs = [{ id: "ig", at, status: "ready", approved: 1 }];
const server = contentPlan(versions, jobs, 3, saved);
let list = milestones(server.posts, now);
assert.deepEqual(list.map((m) => [m.channel, m.label]), [["Instagram", "Scheduled"], ["Facebook", "Waiting for approval"]]);
// Without the saved states this is exactly the old contradiction: the legacy check reads the stale approvedRevision.
assert.equal(milestones(contentPlan(versions, jobs, 3).posts, now).find((m) => m.channel === "Instagram").label, "Waiting for approval", "the legacy path is what was wrong");
// The page rebuilds its plan from the server's posts (planStates) and lands on the same answer, every reload.
const again = contentPlan(versions, jobs, 3, planStates(server.posts));
assert.deepEqual(milestones(again.posts, now).map((m) => m.label), list.map((m) => m.label));
assert.deepEqual(milestones(contentPlan(versions, jobs, 3, planStates(again.posts)).posts, now).map((m) => m.label), list.map((m) => m.label), "stable after a second reload");
// Content status used by the header and lists: the least advanced destination decides.
assert.equal(again.posts.find((p) => p.channel === "Instagram").approved, true);
assert.equal(again.posts.find((p) => p.channel === "Facebook").approved, false);

// 10. Progress on a completed standing charter: added as a record, status and decisions unchanged.
const charter = ({ profile: "coordinator", state: "approved", events: [{ at: "2026-12-01T00:00:00Z", actor: "bass@localalike.com", action: "assign", text: "Standing charter" }], lifecycle: { state: "completed", reason: "Done", at: "2026-12-20T00:00:00Z" }, approvalDecision: { actor: "bass@localalike.com", at: "2026-12-19T00:00:00Z", version: "v1", scope: "internal-deliverable" } });
const quickReview = { request: "Latest saved progress", done: "Weekly coordination sent to the team.", blocked: "None", decision: "No decision needed.", kind: "document", priority: "normal" };
const next = advance(charter, "message", { text: "Result: Weekly coordination sent.\nBlocker: None\nNext: Review on Monday", quickReview, nextAction: "Review on Monday · Coordinator", url: "https://example.test/proof" }, "bass@localalike.com");
assert.equal(next.state, "approved"); assert.deepEqual(next.lifecycle, charter.lifecycle); assert.deepEqual(next.approvalDecision, charter.approvalDecision);
assert.equal(next.events.length, charter.events.length + 1, "history kept, one record added");
const progress = latestProgress(next);
assert.equal(progress.brief.done, "Weekly coordination sent to the team."); assert.equal(progress.nextAction, "Review on Monday · Coordinator"); assert.equal(progress.evidenceUrl, "https://example.test/proof");

console.log("PASS publishing status: one evaluation for every screen; approval, tasks, reapproval, blocked, publishing, published, failed, cancelled; Facebook and Instagram apart; no duplicate job; stable after reload; progress on completed charters");
