// Marketing Direction workspace on in-memory SQLite: saves, conflicts, access, approvals, rollover, tables, comparison, migration.
const assert = require("node:assert/strict"), { open, legacy } = require("../scripts/preview-fixtures/marketing-workspace.cjs");
let n = 0; const req = () => "request-" + ++n, ok = [], pass = (m) => ok.push(m);
(async () => {
  const ws = open(), { store, model, sheet, compare, registry, permissions, sqlite, owner } = ws;
  await legacy(ws);
  const legacyBefore = JSON.stringify([sqlite.prepare("SELECT * FROM md_boards").all(), sqlite.prepare("SELECT year,rev,page,hex(bytes) h FROM md_figures").all()]);
  const save = (who, changes, more = {}) => store.apply(who, { requestId: req(), changes, ...more }), get = (kind, id) => store.listKind(ws.db, kind, "id=?", id).then((r) => r[0]);

  // Migration: dry run writes nothing, coverage is complete, a second run changes nothing, the source is untouched.
  const dry = await store.migrateLegacy(owner, false);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM mdw_plans").get().n, 0, "a dry run writes nothing");
  for (const y of dry) { assert.deepEqual(y.coverage.missing, []); assert.ok(y.coverage.texts > 25); }
  await store.migrateLegacy(owner, true);
  const counts = () => ["plans", "sections", "components", "datasets", "values", "media", "revisions"].map((t) => sqlite.prepare("SELECT count(*) n FROM mdw_" + t).get().n), first = counts();
  await store.migrateLegacy(owner, true);
  assert.deepEqual(counts(), first, "running the move twice changes nothing");
  assert.equal(JSON.stringify([sqlite.prepare("SELECT * FROM md_boards").all(), sqlite.prepare("SELECT year,rev,page,hex(bytes) h FROM md_figures").all()]), legacyBefore, "the earlier dashboards are never changed");
  const y26 = await store.openYear(owner, 2026), growth = y26.sections.find((s) => s.body.name === "Growth");
  assert.equal(growth.body.parent, "SEC-2026-budget"); assert.equal(y26.sections.filter((s) => !s.body.parent).length, 13);
  const opened = await store.openSections(owner, 2026, [growth.id]), acct = opened.datasets.find((d) => d.body.name === "Account table").body;
  assert.equal(acct.columns[1].kind, "number"); assert.equal(acct.rows[0].cells[acct.columns[1].id], 1200); assert.equal(acct.columns[2].kind, "text", "a column holding a word stays text");
  assert.ok(opened.components.some((c) => c.body.note.includes("Both are kept")), "conflict notes stay");
  assert.equal(y26.values.find((v) => v.id === "VAL-2026-revenue-Y-target").body.value, 65000);
  assert.equal((await store.openYear(owner, 2027)).values.length, 0, "2027 has no invented figures");
  pass("migration: dry run, full coverage, idempotent, source unchanged");

  // One edit writes one record. Replays, stale saves and partial failures.
  const cid = opened.components[0].id, c0 = await get("component", cid), edit = (c, body, base = c.revision) => ({ kind: c.kind, id: c.id, year: c.year, base, body: { ...c.body, ...body } });
  const before = counts(), one = { requestId: "same-request", changes: [edit(c0, { title: "Renamed" })] }, r1 = await store.apply(owner, one), r2 = await store.apply(owner, one);
  assert.deepEqual(r1, r2, "the same request is answered, not repeated"); assert.equal((await get("component", cid)).revision, 2);
  assert.equal(counts()[6], before[6] + 1, "one edit, one revision row"); assert.equal(counts()[5], before[5], "no image is copied");
  await assert.rejects(save(owner, [edit(c0, { title: "Late" })]), (e) => e.status === 409 && e.detail.revision === 2);
  const c1 = await get("component", cid), race = await Promise.allSettled([save(owner, [edit(c1, { title: "A" })]), save(owner, [edit(c1, { title: "B" })])]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1, "of two simultaneous saves one wins"); assert.equal(race.find((r) => r.status === "rejected").reason.status, 409);
  const other = opened.components[1], stale = await get("component", cid);
  await assert.rejects(save(owner, [edit(other, { title: "Half" }), edit(stale, { title: "x" }, 1)]), /Someone else/); assert.notEqual((await get("component", other.id)).body.title, "Half", "a refused save leaves nothing behind");
  assert.equal((await store.history(owner, "component", cid)).length, 3);
  await assert.rejects(save(owner, [{ kind: "component", id: "CMP-NEW1", year: 2026, base: 0, body: { ...c0.body, section: "SEC-2027-brand" } }]), /not part of the year/, "years never mix");
  await assert.rejects(save(owner, [{ kind: "component", id: "CMP-NEW2", year: 2026, base: 0, body: { ...c0.body, type: "script" } }]), /not available/);
  const sec = y26.sections.find((s) => s.body.key === "brand"); await assert.rejects(save(owner, [edit(sec, { parent: sec.id })]), /Choose a section/);
  await save(owner, [edit(sec, { name: "Our brand" })]); assert.equal((await get("section", sec.id)).body.key, "brand", "renaming keeps the canonical identifier");
  await save(owner, [{ kind: "component", id: other.id, year: 2026, base: other.revision, archived: true }]); assert.equal((await get("component", other.id)).archived, true);
  await save(owner, [{ kind: "component", id: other.id, year: 2026, base: other.revision + 1, archived: false }]); assert.equal((await get("component", other.id)).archived, false);
  pass("saves: granular, idempotent, conflict-safe, all-or-nothing, archive and restore");

  // Every component type: default content validates, saves, reads back. Bad values are refused.
  const home = "SEC-2026-insights", all = [];
  for (const d of registry.COMPONENTS) { const id = "CMP-T-" + d.type, set = d.data && "DAT-T-" + d.type; if (set) all.push({ kind: "dataset", id: set, year: 2026, base: 0, body: d.data() }); all.push({ kind: "component", id, year: 2026, base: 0, body: { section: home, type: d.type, title: d.name, content: d.make(), dataset: set || "", layout: { span: d.span }, ord: 1 } }); }
  await save(owner, all); const back = await store.openSections(owner, 2026, [home]);
  assert.equal(back.components.length, registry.COMPONENTS.length); assert.equal(new Set(registry.COMPONENTS.map((d) => d.type)).size, registry.COMPONENTS.length);
  const bad = (type, content) => assert.rejects(save(owner, [{ kind: "component", id: "CMP-BAD", year: 2026, base: 0, body: { section: home, type, content } }]));
  await bad("palette", { items: [{ hex: "red" }] }); await bad("references", { items: [{ url: "javascript:alert(1)" }] }); await bad("risk", { items: [{ likelihood: "high" }] }); await bad("bar", {});
  assert.match(registry.conversionNote("pie", [{ name: "A" }, { name: "B" }]), /B stays in the table/); assert.match(registry.conversionNote("bubble", [{ name: "A" }]), /needs three/); assert.equal(registry.conversionNote("stacked", [{ name: "A" }, { name: "B" }]), "");
  pass(registry.COMPONENTS.length + " component types save, reload and refuse bad values");

  // Access: nothing by default, narrowest grant wins, money hidden unless granted, no path around it.
  const as = (e) => store.actorFor(e, false, ws.db), grant = (o) => store.setGrant(owner, o, ws.db), em = "staff@example.test";
  assert.deepEqual(await store.years(await as(em)), []); assert.equal(permissions.anyAccess(await as(em)), false);
  assert.equal((await ws.service.read(await as(em), new URLSearchParams("view=year&year=2026")).catch((e) => e)).status, 403);
  await grant({ who: em, role: "Marketing Manager", level: "edit", scope: "year", target: "2026" });
  let staff = await as(em), sy = await store.openYear(staff, 2026);
  assert.equal(sy.sections.some((s) => s.body.name === "Growth"), false, "financial subsection hidden"); assert.equal(sy.values.length, 0, "financial figures hidden");
  assert.equal((await store.openSections(staff, 2026, [growth.id])).components.length, 0); assert.equal((await store.search(staff, "Account table", null)).length, 0); assert.equal((await store.values(staff, [2026, 2027])).length, 0);
  await assert.rejects(store.history(staff, "dataset", opened.datasets[0].id), /not available|does not/); await assert.rejects(store.history(staff, "component", cid), /not available/);
  await assert.rejects(save(staff, [edit(await get("component", cid), { title: "no" })]), (e) => e.status === 403);
  await assert.rejects(save(staff, [{ kind: "component", id: "CMP-LEAK", year: 2026, base: 0, body: { section: home, type: "bar", dataset: opened.datasets[0].id, content: {} } }]), (e) => e.status === 403, "a visible chart cannot borrow hidden data");
  await assert.rejects(save(staff, [{ kind: "value", id: "VAL-2026-revenue-Y-actual", year: 2026, base: 0, body: { metric: "revenue", period: "Y", basis: "actual", value: 5 } }]), /Financial/);
  await save(staff, [{ kind: "value", id: "VAL-2026-visits-Y-actual", year: 2026, base: 0, body: { metric: "visits", period: "Y", basis: "actual", value: 0 } }]);
  assert.equal((await store.openYear(staff, 2027)).plan, null, "another year stays closed");
  await grant({ who: em, role: "Custom", level: "hidden", scope: "section", target: "SEC-2026-brand" }); staff = await as(em);
  assert.equal((await store.openYear(staff, 2026)).sections.some((s) => s.id === "SEC-2026-brand" || s.body.parent === "SEC-2026-brand"), false, "a hidden section hides its subsections");
  const brandPic = "MED-2026-R1-P3"; await assert.rejects(store.mediaFor(staff, brandPic), /not available/); await store.mediaFor(staff, "MED-2026-R1-P1");
  await assert.rejects(save(staff, [{ kind: "component", id: "CMP-PIC", year: 2026, base: 0, body: { section: home, type: "image", content: { items: [{ media: brandPic }] } } }]), (e) => e.status === 403, "a hidden picture cannot be reused to read it");
  await assert.rejects(store.setGrant(staff, { who: "x@example.test", level: "view", scope: "module" }), /manage/); await assert.rejects(store.createYear(staff, { year: 2029 }), /manage/); await assert.rejects(store.migrateLegacy(staff, false), /Only an Admin/);
  const view = "viewer@example.test"; await grant({ who: view, role: "Viewer", level: "view", scope: "module" }); const viewer = await as(view);
  await assert.rejects(save(viewer, [edit(sec, { name: "no" })]), (e) => [403, 409].includes(e.status)); await assert.rejects(store.saveDraft(viewer, 2026, []), /edit access/);
  pass("access: default closed, narrowest grant wins, no leaks through charts, search, history, files or comparison");

  // Approval of exact versions; readers keep the approved one while a draft moves on; AI agents read approved work only.
  const tid = "CMP-T-pillars", target = await get("component", tid), bot = "bot@example.test"; await grant({ who: bot, role: "AI Agent", level: "edit", scope: "module" });
  assert.equal((await store.knowledge(await as(bot), 2026)).items.length, 0);
  const a1 = await store.requestApproval(staff, { kind: "component", id: tid, revision: target.revision, deadline: "2026-12-31" });
  await assert.rejects(store.requestApproval(staff, { kind: "component", id: tid, revision: target.revision }), /already waiting/); await assert.rejects(store.decide(staff, { id: a1.id, decision: "approved" }), /not available/);
  await assert.rejects(store.decide(owner, { id: a1.id, decision: "changes" }), /Say what/); await store.decide(owner, { id: a1.id, decision: "approved" }); await assert.rejects(store.decide(owner, { id: a1.id, decision: "approved" }), /already decided/);
  assert.equal((await get("component", tid)).status, "approved"); await store.activate(owner, { kind: "component", id: tid, active: true });
  await save(staff, [edit(await get("component", tid), { title: "Newer draft" })]); const now = await get("component", tid);
  assert.equal(now.status, "draft"); assert.equal(now.approvedRev, 1);
  const seen = async (who) => (await store.openSections(who, 2026, [home])).components.find((c) => c.id === tid);
  assert.equal((await seen(viewer)).body.title, "Strategic pillars"); assert.equal((await seen(staff)).body.title, "Newer draft");
  const agent = await as(bot), known = (await store.knowledge(agent, 2026)).items; assert.deepEqual(known.map((k) => k.title), ["Strategic pillars"]); assert.deepEqual((await store.openSections(agent, 2026, [home])).components.map((c) => c.id), [tid]);
  await assert.rejects(save(agent, [edit(now, { title: "bot" })]), (e) => e.status === 403, "an AI agent never writes, whatever level it was given");
  const a2 = await store.requestApproval(staff, { kind: "component", id: tid, revision: now.revision }); await save(staff, [edit(await get("component", tid), { title: "Newest" })]); await assert.rejects(store.decide(owner, { id: a2.id, decision: "approved" }), /newer version/);
  await store.comment(viewer, { kind: "component", id: tid, text: "Looks good" }); assert.equal((await store.comments(owner, "component", tid)).length, 1);
  // Separation of duties: a requester never decides their own request; a manager gives only what they hold.
  { const head = "head@example.test", mgr = "manager@example.test", rich = "rich@example.test"; await grant({ who: head, role: "Head of Marketing", level: "approve", sensitive: true, scope: "module" }); await grant({ who: mgr, role: "Custom", level: "manage", sensitive: false, scope: "module" }); await grant({ who: rich, role: "Administrator", level: "manage", sensitive: true, scope: "module" });
    const h = await as(head), m = await as(mgr), r = await as(rich), ask = async (who) => store.requestApproval(who, { kind: "component", id: tid, revision: (await get("component", tid)).revision });
    const own = await ask(h); await assert.rejects(store.decide(h, { id: own.id, decision: "approved" }), /your own request/); await assert.rejects(store.decide(h, { id: own.id, decision: "changes", comment: "x" }), /your own request/);
    assert.equal((await get("component", tid)).status, "review", "a refused decision changes nothing"); await store.decide(h, { id: own.id, decision: "cancelled" });
    const theirs = await ask(staff); await store.decide(h, { id: theirs.id, decision: "approved" }); assert.equal((await get("component", tid)).status, "approved", "someone else with approval access decides");
    await save(staff, [edit(await get("component", tid), { title: "Once more" })]); const admins = await ask(owner); await store.decide(owner, { id: admins.id, decision: "approved" });
    await assert.rejects(store.setGrant(m, { who: "z@example.test", level: "view", scope: "module", sensitive: true }), /financial figures you do not have/); await assert.rejects(store.setGrant(m, { who: "z@example.test", level: "manage", scope: "module" }), /Only an Admin/);
    await store.setGrant(m, { who: "z@example.test", level: "approve", scope: "module" }); assert.equal((await as("z@example.test")).grants[0].sensitive, false);
    await store.setGrant(r, { who: "z@example.test", level: "view", scope: "module", sensitive: true }); assert.equal((await as("z@example.test")).grants[0].sensitive, true, "a manager who sees the figures can share them");
    const fsx = require("node:fs"), panel = fsx.readFileSync("app/marketing-direction/studio/panel.tsx", "utf8"), dialogs = fsx.readFileSync("app/marketing-direction/studio/dialogs.tsx", "utf8");
    assert.ok(panel.includes("approve && (me.owner || open.requested_by !== me.email) && <>"), "the decision buttons are hidden on your own request"); assert.ok(dialogs.includes("disabled={!money}"), "the financial-figures box is off for a manager without them"); }
  pass("approvals: exact version, no duplicates, superseded by edits, approved copy stays visible; AI reads approved only; no self-approval; managers grant only what they hold");

  // Rollover to an isolated 2028: no results carried, files shared, nothing written by the preview, never twice.
  const plan28 = { year: 2028, from: 2026, sections: Object.fromEntries(y26.sections.map((s) => [s.id, "content"])) }, at0 = counts(), pre = await store.createYear(owner, { ...plan28, preview: true });
  assert.deepEqual(counts(), at0, "the preview writes nothing"); assert.ok(pre.report.some((r) => r.result === "shared file") && pre.report.some((r) => r.result === "emptied"));
  await store.createYear(owner, plan28); assert.equal(counts()[5], at0[5], "files are shared, not copied"); assert.equal(sqlite.prepare("SELECT count(*) n FROM mdw_values WHERE year=2028").get().n, 0);
  const y28 = await store.openYear(owner, 2028), g28 = y28.sections.find((s) => s.body.name === "Growth"), o28 = await store.openSections(owner, 2028, [g28.id]);
  for (const d of o28.datasets) for (const r of d.body.rows) for (const c of d.body.columns.slice(1)) assert.equal(r.cells[c.id], undefined, "last year's numbers are not next year's");
  assert.ok((await store.openSections(owner, 2028, [y28.sections.find((s) => s.body.name === "Positioning").id])).components[0].body.content.items[0].text.includes("communities"), "strategy text is carried when asked");
  await assert.rejects(store.createYear(owner, { year: 2028 }), /already exists/);
  const p28 = (await store.years(owner)).find((p) => p.year === 2028); await save(owner, [edit(p28, { locked: true })]); const s28 = y28.sections[0]; await assert.rejects(save(owner, [edit(s28, { name: "x" })]), /locked/);
  await save(owner, [edit(await get("plan", p28.id), { locked: false })]); await save(owner, [edit(s28, { name: "Open again" })]);
  await store.createYear(owner, { year: 2030 }); assert.equal((await store.openYear(owner, 2030)).sections.length, 13);
  pass("rollover: preview, no carried results, shared files, no duplicate year, lock and reopen");

  // Tables.
  const t = sheet.fromRows("T", [["Item", "Plan", "Actual", "Gap"], ["A", "100", "80", ""], ["B", "0", "", ""], ["C", "1,250.50", "3", ""]]), [A, B, C, D] = t.columns, set = (r, c, v) => { const p = sheet.parseCell(v, c, t); if (p === null) delete t.rows[r].cells[c.id]; else t.rows[r].cells[c.id] = p; }, val = (r, c) => { const x = sheet.compute(t).get(c.id + ":" + t.rows[r].id); return x?.error || x?.value; };
  assert.equal(t.rows[2].cells[B.id], 1250.5); assert.equal(B.kind, "number"); D.kind = "number";
  set(0, D, "=C2-B2".replace("2", "1").replace("2", "1")); assert.equal(val(0, D), -20); set(1, D, "=C2/B2"); assert.equal(val(1, D), "#DIV/0!"); set(2, D, "=SUM(B1:B3)"); assert.equal(val(2, D), 1350.5);
  assert.equal(sheet.toShown(t.rows[2].cells[D.id], t), "=SUM(B1:B3)"); t.rows.reverse(); assert.equal(val(0, D), 1350.5, "moving rows does not change what a formula reads"); t.rows.reverse();
  for (const [f, w] of [["=AVERAGE(C1:C3)", 41.5], ["=COUNT(C1:C3)", 2], ["=MIN(B1:B3)", 0], ["=PCTCHANGE(B1,C1)", -20], ["=PCTCHANGE(B2,C1)", "–"], ['=IF(B2=0,"none",C1/B2)', "none"], ["=(B1+C1)*2-10%", 359.9], ["=D3", "#CYCLE!"], ["=process(1)", "#NAME?"], ["=SUM(Z9)", "#REF!"], ["=C2+1", "–"], ["=ROUND(B3/3,2)", 416.83], ["=1+", "#ERROR!"]]) { set(2, D, f); assert.equal(val(2, D), w, f); }
  delete t.rows[2].cells[D.id]; t.rows[1].cells[A.id] = "=x"; t.rows[1].cells[A.id] = "@SUM(1)"; C.total = "sum"; assert.equal(sheet.totals(t)[C.id], 83);
  const csv = sheet.toCsv(t); assert.match(csv, /'@SUM/); assert.match(csv, /-20/); const again = sheet.fromRows("x", sheet.parseDelimited(csv)); assert.equal(again.rows.length, 3); assert.equal(again.rows[1].cells[again.columns[0].id], "@SUM(1)");
  assert.deepEqual(sheet.parseDelimited('a\t"b\nc"\td""e\r\n1\t2\t3'), [["a", "b\nc", 'd""e'], ["1", "2", "3"]]); const pasted = sheet.pasteBlock(t, 3, 2, [["1", "2"], ["3", "4"]]); assert.equal(pasted.columns.length, 5); assert.equal(pasted.rows.length, 4);
  assert.equal(sheet.parseCell("0812345678", A, t), "0812345678"); assert.equal(sheet.parseCell("(1,200)", B, t), -1200); assert.equal(sheet.parseCell("฿1,200.5", B, t), 1200.5);
  const big = sheet.fromRows("Big", [["N", "V", "R"], ...Array.from({ length: 3000 }, (_, i) => ["Row " + i, String(i), ""])]); big.columns[2].kind = "number"; for (const [i, r] of big.rows.entries()) r.cells[big.columns[2].id] = `={${big.columns[1].id}:${r.id}}*2` + (i ? `+{${big.columns[1].id}:${big.rows[i - 1].id}}` : "");
  const t0 = performance.now(), calc = sheet.compute(big); assert.equal(calc.size, 3000); assert.ok(performance.now() - t0 < 1500);
  await save(owner, [{ kind: "dataset", id: "DAT-BIG", year: 2026, base: 0, body: big }]); assert.equal((await get("dataset", "DAT-BIG")).body.rows.length, 3000);
  pass("tables: formulas, cycles, stable references, CSV safety, paste, 3,000 formula rows in " + Math.round(performance.now() - t0) + " ms");

  // Comparison.
  const book = new Map(), v = (y, p, value, more = {}) => book.set(compare.bookKey(y, "visits", p, "actual"), { metric: "visits", period: p, basis: "actual", value, state: "recorded", partial: false, source: { type: "manual" }, note: "", ...more }), at = (y, p) => compare.point(book, y, "visits", p, "actual");
  v(2025, "Y", 100); v(2026, "Y", 150); v(2027, "Y", 0); v(2028, "Y", 40, { partial: true }); v(2029, "Y", null, { state: "na" });
  assert.equal(compare.delta(at(2025, "Y"), at(2026, "Y")).percent, 50); assert.equal(compare.delta(at(2027, "Y"), at(2026, "Y")).percent, null); assert.equal(compare.delta(at(2027, "Y"), at(2026, "Y")).why, "The baseline is zero");
  assert.equal(compare.delta(at(2026, "Y"), at(2028, "Y")).percent, null, "a part year is not compared as a full one"); assert.equal(compare.delta(at(2024, "Y"), at(2026, "Y")).diff, null); assert.equal(compare.delta(at(2029, "Y"), at(2026, "Y")).why, "Not applicable");
  v(2026, "M01", 1); v(2026, "M02", 2); assert.equal(at(2026, "T02").value, 3); assert.equal(at(2026, "T03").value, null); assert.match(at(2026, "T03").why, /1 of 3/);
  pass("comparison: zero, missing, not applicable and part periods never give a false percentage");

  // Files.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"), form = (f, name = "a.png", type = "image/png") => { const x = new FormData(); x.set("year", "2026"); x.set("file", new File([f], name, { type })); return x; };
  const up = await (await ws.service.addMedia(owner, form(png))).json(), dup = await (await ws.service.addMedia(owner, form(png, "copy.png"))).json(); assert.equal(dup.media.id, up.media.id); assert.equal(dup.reused, true); assert.equal(ws.files.size, 1, "the same file is stored once");
  await assert.rejects(ws.service.addMedia(owner, form(Buffer.from("<svg/>"), "x.png")), /Use JPEG/); await assert.rejects(ws.service.addMedia(viewer, form(Buffer.concat([png, Buffer.from("1")]))), /edit access/);
  const orig = await ws.service.readMedia(owner, new URLSearchParams("size=original&id=" + up.media.id), null); assert.deepEqual(Buffer.from(await orig.arrayBuffer()), png, "the original comes back byte for byte"); assert.equal((await ws.service.readMedia(owner, new URLSearchParams("size=original&id=" + up.media.id), orig.headers.get("etag"))).status, 304);
  assert.equal(new TextDecoder().decode((await store.legacyBytes(2026, 1, 1)).slice(8, 12)), "WEBP");
  pass("files: stored once, checked by content, original kept");
  for (const m of ok) console.log("PASS " + m);
})().catch((e) => { for (const m of ok) console.log("PASS " + m); console.error("FAIL", e); process.exit(1); });
