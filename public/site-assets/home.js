// Movement and search on the home page. Every section also works as a plain page without this file.
(() => {
  const root = document.documentElement, $ = (q, from = document) => from.querySelector(q), $$ = (q, from = document) => [...from.querySelectorAll(q)];
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), short = matchMedia("(max-height: 559px)");
  const clamp = (n) => Math.min(1, Math.max(0, n)), mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t), part = (n, from, to) => ease(clamp((n - from) / (to - from)));
  const moving = () => root.classList.contains("motion");
  const setMotion = () => root.classList.toggle("motion", !calm.matches && !short.matches);
  setMotion();
  if (window.createImageBitmap) root.classList.add("soft");
  // The ring's later photographs are asked for once the hero photograph has arrived, so they do not slow it down.
  const late = $$(".hp-ring img[data-src]");
  if (late.length) {
    let asked = false;
    const ask = () => { if (asked) return; asked = true; late.forEach((img) => { if (img.dataset.srcset) img.srcset = img.dataset.srcset; img.src = img.dataset.src; }); };
    const hero = $(".hp-hero-bg");
    if (hero && !hero.complete) { hero.addEventListener("load", ask, { once: true }); hero.addEventListener("error", ask, { once: true }); setTimeout(ask, 4000); } else ask();
  }
  let scrolled = 0;
  addEventListener("scroll", () => { scrolled = performance.now(); }, { passive: true });
  // A photo drawn on a canvas is opened beforehand at the size it is drawn, or the first frame waits for it.
  const drawn = new WeakMap();
  const sketch = (img, size = 480, then) => {
    if (!img || img.sketched) return; img.sketched = true;
    // Opened from the file and not from the picture on the page, which would be opened on the spot and stall it.
    const make = () => {
      const src = img.currentSrc || img.src;
      if (!window.createImageBitmap || !src || new URL(src, location.href).origin !== location.origin) { img.plain = true; return; }
      fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => createImageBitmap(b, { resizeWidth: size, resizeQuality: "medium" })).then((b) => { drawn.set(img, b); then?.(b); }).catch(() => { img.plain = true; });
    };
    if (img.complete && img.naturalWidth) make(); else img.addEventListener("load", make, { once: true });
  };
  /** A small soft copy of a photo. Stretched over the photo it looks out of focus, and unlike a blur it costs nothing to show. */
  const soften = (canvas, pic, w, h) => {
    canvas.width = w; canvas.height = h;
    const c = canvas.getContext("2d"), pw = pic.naturalWidth || pic.width, ph = pic.naturalHeight || pic.height, k = Math.max((w + 12) / pw, (h + 12) / ph);
    c.filter = "blur(1.5px)"; c.drawImage(pic, (w - pw * k) / 2, (h - ph * k) / 2, pw * k, ph * k);
  };

  /* ---------- Sideways rows: an arrow each way while there is more that way ---------- */
  const rails = $$(".hp-rail").map((rail) => ({ row: $(".hp-row", rail), back: $(".hp-go.is-back", rail), next: $(".hp-go:not(.is-back)", rail) }));
  function syncRails() {
    rails.forEach(({ row, back, next }) => { const spare = row.scrollWidth - row.clientWidth; back.hidden = spare < 8 || row.scrollLeft < 8; next.hidden = spare < 8 || row.scrollLeft > spare - 8; });
  }
  rails.forEach(({ row, back, next }) => {
    const go = (way) => { const item = row.querySelector("li:not([hidden])"), gap = parseFloat(getComputedStyle(row).columnGap) || 16, pad = parseFloat(getComputedStyle(row).paddingLeft) || 0, each = item ? item.offsetWidth + gap : row.clientWidth; row.scrollBy({ left: way * Math.max(each, Math.floor((row.clientWidth - pad * 2 + gap) / each) * each), behavior: calm.matches ? "auto" : "smooth" }); };
    back.addEventListener("click", () => go(-1)); next.addEventListener("click", () => go(1));
    row.addEventListener("scroll", syncRails, { passive: true });
  });
  addEventListener("resize", syncRails); addEventListener("load", syncRails); syncRails();

  /* ---------- Choosing a kind of experience, and a province ---------- */
  const cards = $(".hp-cards"), tabs = $$(".hp-tab");
  let chosen = false; // the visitor pressed a province since the last tab
  const items = cards ? $$("li", cards) : [];
  const number = () => items.filter((li) => !li.hidden).forEach((li, i) => li.style.setProperty("--i", Math.min(i, 6)));
  const replay = () => { cards.classList.add("is-wait"); void cards.offsetWidth; cards.classList.remove("is-wait"); };
  tabs.forEach((tab) => {
    const pick = () => {
      tabs.forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));
      const key = tab.dataset.tab;
      items.forEach((li) => { li.hidden = !!key && !li.dataset.acts.split(" ").includes(key); });
      cards.scrollLeft = 0; chosen = false; number(); replay(); syncRails();
      tab.scrollIntoView({ block: "nearest", inline: "center", behavior: calm.matches ? "auto" : "smooth" });
    };
    tab.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); pick(); });
    tab.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); pick(); } });
  });
  number();
  const provinces = new Map($$(".hp-map a.prov").map((a) => [new URL(a.getAttribute("href"), location.href).searchParams.get("province"), a]));
  const lists = $$("[data-list]"), pick = $(".prov-pick"), picks = $$("[data-pick]");
  const show = (id) => {
    if (!provinces.has(id)) return;
    for (const [key, a] of provinces) { a.classList.toggle("is-on", key === id); if (key === id) { a.setAttribute("aria-current", "true"); a.parentNode.append(a); } else a.removeAttribute("aria-current"); }
    lists.forEach((l) => { l.hidden = l.dataset.list !== id; });
    $$("[data-all]").forEach((a) => { a.hidden = a.dataset.all !== id; });
    picks.forEach((a) => { if (a.dataset.pick === id) { a.setAttribute("aria-current", "true"); $(".prov-pick-name").textContent = $("span", a).textContent; } else a.removeAttribute("aria-current"); });
  };
  for (const [id, a] of provinces) a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); chosen = true; const had = document.activeElement === a; show(id); if (had) a.focus({ preventScroll: true }); });

  // The province name opens the menu that site.js looks after; here a choice changes the map and the list in place.
  picks.forEach((a) => a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); chosen = true; show(a.dataset.pick); pick.open = false; $("summary", pick).focus({ preventScroll: true }); }));

  /* ---------- Services: the photo opens from the tab that was pressed ---------- */
  const svTabs = $$(".hp-sv-tabs button"), svBg = $$(".hp-sv-bg img");
  const service = (i, focus) => {
    const was = svTabs.findIndex((t) => t.getAttribute("aria-selected") === "true");
    if (i === was) return;
    svTabs.forEach((t, n) => { t.setAttribute("aria-selected", String(n === i)); t.tabIndex = n === i ? 0 : -1; $("#" + t.getAttribute("aria-controls")).hidden = n !== i; });
    if (focus) svTabs[i].focus({ preventScroll: true });
    const row = svTabs[i].parentNode; row.scrollTo({ left: svTabs[i].offsetLeft - (row.clientWidth - svTabs[i].offsetWidth) / 2, behavior: calm.matches ? "auto" : "smooth" });
    svBg.forEach((img, n) => { img.classList.toggle("was-on", n === was); img.classList.toggle("is-on", n === i); });
    wake();
    const box = svBg[i].parentNode.getBoundingClientRect(), r = svTabs[i].getBoundingClientRect(), at = `${r.left + r.width / 2 - box.left}px ${r.top + r.height / 2 - box.top}px`;
    if (!calm.matches) {
      svBg[i].animate([{ clipPath: `circle(0px at ${at})` }, { clipPath: `circle(${Math.hypot(box.width, box.height)}px at ${at})` }], { duration: 1100, easing: "cubic-bezier(.4,0,.2,1)" });
      $$("a", $("#" + svTabs[i].getAttribute("aria-controls"))).forEach((a, n) => a.animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: 200 + n * 110, fill: "backwards", easing: "cubic-bezier(.2,.8,.2,1)" }));
    }
  };
  svTabs.forEach((t, i) => {
    t.addEventListener("click", () => service(i));
    t.addEventListener("keydown", (e) => { const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (step) { e.preventDefault(); service((i + step + svTabs.length) % svTabs.length, true); } });
  });

  /* ---------- Impacts: one card in each row is open ---------- */
  $$(".hp-imp-row").forEach((row, r) => {
    const all = [...row.children], open = (li) => all.forEach((x) => x.classList.toggle("is-on", x === li));
    let held = false, seen = false, wait = 0;
    // A card opens once the mouse rests on it. One that only passes under the mouse, or is carried there by scrolling, stays shut.
    const rest = (li) => { if (wait || li.classList.contains("is-on")) return; wait = setTimeout(() => { wait = 0; if (performance.now() - scrolled > 300) open(li); }, 170); };
    const pass = () => { clearTimeout(wait); wait = 0; };
    all.forEach((li) => {
      li.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { pass(); rest(li); } });
      li.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") rest(li); });
      li.addEventListener("pointerleave", pass);
      li.addEventListener("focus", () => open(li)); li.addEventListener("click", () => { pass(); open(li); });
    });
    // The closed cards are out of focus.
    all.forEach((li) => sketch($("img", li), 96, (pic) => { const soft = document.createElement("canvas"); soften(soft, pic, 64, Math.max(16, Math.min(128, Math.round((64 * li.clientHeight) / (li.clientWidth || 64))))); li.append(soft); li.classList.add("has-soft"); }));
    row.addEventListener("pointerenter", () => { held = true; }); row.addEventListener("pointerleave", () => { held = false; });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(row);
    setInterval(() => { if (held || !seen || calm.matches || document.hidden || row.contains(document.activeElement)) return; open(all[(all.findIndex((x) => x.classList.contains("is-on")) + 1) % all.length]); }, 3600 + r * 700);
  });

  /* ---------- Contact: two fixed buttons, the chosen form below them ---------- */
  $$(".hp-contact .briefs").forEach((box) => {
    const all = $$(":scope > details.brief", box);
    if (all.length < 2) return;
    const row = document.createElement("div"); row.className = "hp-brief-tabs";
    const tabs = all.map((d) => { const b = document.createElement("button"); b.type = "button"; b.innerHTML = $("summary", d).innerHTML; b.addEventListener("click", () => { const on = !d.open; all.forEach((x) => { x.open = on && x === d; }); }); row.append(b); return b; });
    const show = () => all.forEach((d, i) => { tabs[i].classList.toggle("is-on", d.open); tabs[i].setAttribute("aria-expanded", String(d.open)); });
    all.forEach((d) => d.addEventListener("toggle", show));
    box.prepend(row); box.classList.add("has-tabs"); show();
  });

  /* ---------- Partners and awards: always moving, and free to swipe ---------- */
  const strips = $$(".hp [data-way]").map((ul) => {
    const s = { ul, way: Number(ul.dataset.way), speed: Number(ul.dataset.speed) || 0.045, at: 0, rest: 0, seen: false, loop: 0, over: false };
    s.size = () => { const each = ul.children.length / Number(ul.dataset.times), gap = 16; s.loop = ul.children[each] ? ul.children[each].offsetLeft - ul.children[0].offsetLeft : ul.scrollWidth + gap; };
    s.size(); s.at = s.way < 0 ? s.loop : 0; ul.scrollLeft = s.at;
    const hold = (ms) => { s.rest = performance.now() + ms; };
    // A mouse resting on the row does not stop it, except for someone who asked their device for less motion; a swipe, a drag or the keyboard always does.
    ul.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") s.over = true; }); ul.addEventListener("pointerleave", () => { s.over = false; });
    ul.addEventListener("touchstart", () => hold(1e7), { passive: true }); ul.addEventListener("touchend", () => hold(400), { passive: true }); ul.addEventListener("touchcancel", () => hold(400), { passive: true }); ul.addEventListener("wheel", (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) hold(1200); }, { passive: true });
    // A click or a tap on a logo must not park the row; only someone tabbing through it with the keyboard holds it still.
    ul.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) hold(1e7); }); ul.addEventListener("focusout", () => { if (s.rest - performance.now() > 5000) hold(600); });
    // Drag with a mouse as well; a drag is not a click on the logo under it.
    let from = null, moved = 0;
    ul.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && !e.button) { from = { x: e.clientX, left: ul.scrollLeft }; moved = 0; } });
    addEventListener("pointermove", (e) => { if (!from) return; moved = Math.max(moved, Math.abs(e.clientX - from.x)); ul.scrollLeft = from.left - (e.clientX - from.x); hold(1200); });
    addEventListener("pointerup", () => { if (from) hold(moved > 6 ? 400 : 0); from = null; });
    ul.addEventListener("click", (e) => { if (moved > 6) { e.preventDefault(); moved = 0; } }, true);
    ul.addEventListener("dragstart", (e) => e.preventDefault());
    new IntersectionObserver(([e]) => { s.seen = e.isIntersecting; wake(); }).observe(ul);
    return s;
  });
  const runStrips = (now, dt) => strips.forEach((s) => {
    if (!s.seen) return;
    // The rows keep moving with reduced motion too: they are slow, and a mouse resting on one pauses it.
    if (now < s.rest || (calm.matches && s.over)) { s.at = s.ul.scrollLeft; return; }
    s.at += s.way * dt * s.speed;
    if (s.at >= s.loop) s.at -= s.loop; else if (s.at < 0) s.at += s.loop;
    s.ul.scrollLeft = s.at;
  });

  /* ---------- Sections that arrive ---------- */
  const arrive = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.remove("is-wait"); arrive.unobserve(e.target); } }), { threshold: 0.15 });
  $$(".hp-reads li").forEach((li, i) => li.style.setProperty("--i", Math.min(i, 5)));
  if (moving()) [cards, ...$$("[data-reveal]")].forEach((el) => { if (el && el.getBoundingClientRect().top > innerHeight * 0.6) { el.classList.add("is-wait"); arrive.observe(el); } });

  /* ---------- Stages ---------- */
  const stage = (name) => { const el = $(`[data-stage="${name}"]`); return el && { el, pin: $(".hp-pin", el) }; };
  const A = stage("hero"), B = stage("ab"), C = stage("cd");
  let vw = 0, vh = 0, arch = null;
  const measure = () => { vw = root.clientWidth; vh = B ? B.pin.clientHeight : innerHeight; strips.forEach((s) => s.size()); shapes = null; arch = null; textBottom = null; ringW = 0; misted = null; jump = true; };
  // A link to a section lands where its stage shows it whole.
  if (moving()) for (const [id, s] of [["experiences", B], ["places", B], ["services", C]]) { const mark = document.getElementById(id); if (mark && s) s.el.append(mark); }
  // Movement follows a position that glides after the real one, so one notch of a mouse wheel is not one jump on screen.
  let real = scrollY, soft = real;
  const glide = matchMedia("(pointer: fine)").matches ? 120 : 55;
  /** How far the stage has been scrolled, counted in screens. */
  const screens = (s) => (soft - s.top) / vh;
  // Work that would stall the first frame of a movement is done ahead, in idle moments.
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 80);
  const decode = (img) => { if (img && !img.ahead) { img.ahead = true; img.decode?.().catch(() => {}); } };

  /* 1. Photos stand in a circle around the visitor, then lie flat in one row */
  const ring = A ? $$(".hp-ring img", A.el) : [], text = $(".hp-hero-text"), out = $(".hp-hero-out");
  let turn = 0, born = performance.now(), textBottom = null, ringW = 0, grab = null, spin = 0, reach1 = 200;
  // Swipe or drag sideways anywhere on the hero to turn the photographs; up and down still scrolls the page.
  if (A) {
    const el = A.pin;
    el.addEventListener("pointerdown", (e) => { if (!moving() || (e.pointerType === "mouse" && e.button) || e.target.closest("a, button, input, summary, .hp-dock")) return; grab = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, on: false }; spin = 0; });
    el.addEventListener("pointermove", (e) => {
      if (!grab || e.pointerId !== grab.id) return;
      const dx = e.clientX - grab.x, dt = Math.max(1, e.timeStamp - grab.at);
      if (!grab.on) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - grab.y)) return; grab.on = true; el.classList.add("is-drag"); try { el.setPointerCapture(e.pointerId); } catch {} grab.x = e.clientX; grab.at = e.timeStamp; return; }
      turn -= dx / reach1; spin = mix(spin, -dx / reach1 / dt, 0.5); grab.x = e.clientX; grab.at = e.timeStamp; wake();
    });
    const drop = (e) => { if (!grab || e.pointerId !== grab.id) return; if (grab.on) { el.classList.remove("is-drag"); if (e.timeStamp - grab.at > 120) spin = 0; spin = Math.max(-0.02, Math.min(0.02, spin)); } grab = null; wake(); };
    el.addEventListener("pointerup", drop); el.addEventListener("pointercancel", drop);
  }
  const wrap = (n, size) => ((((n + size / 2) % size) + size) % size) - size / 2;
  function runRing(now, dt) {
    const at = screens(A);
    if (at > 1.3) return false; // the next section has covered it
    const flat = part(at, 0.03, 0.45), edge = vh * 1.2 - (real - A.top), intro = ease(clamp((now - born) / 1500)), small = vw < 760;
    if (!grab) { turn += spin * dt; spin *= Math.exp(-dt / 320); if (Math.abs(spin) < 0.00002) spin = 0; }
    turn += dt * 0.00022 * (1 - flat * 0.5);
    textBottom ??= text.offsetTop + text.offsetHeight;
    const room = vh - textBottom - (small ? 118 : 108);
    const w = Math.max(96, Math.min(small ? 150 : 250, vw * 0.17 + (small ? 70 : 0), room / 1.25 / 1.24)), h = w * 1.25, gap = 16;
    const wide = small ? vw * 0.62 : Math.min(vw * 0.24, (vh * 0.52) / 1.25), grow = mix(1, wide / w, flat);
    const radius = small ? w * 2.1 : Math.max(w * 2.7, vw * 0.5), step = (2 * Math.atan(w / 2 / radius) * 1.1 + (small ? 0.03 : 0.02)) * mix(0.2, 1, intro);
    const p = turn + Math.max(0, at - 0.2) * 2.4;
    // The next section comes up from below and pushes the row off the top.
    const cy = Math.min(mix(textBottom + 14 + room / 2, vh / 2, flat), edge - (h * grow) / 2 - 20);
    reach1 = w + gap;
    if (w !== ringW) { ring.forEach((img) => img.style.setProperty("--w", w + "px")); ringW = w; }
    ring.forEach((img, i) => {
      const u = wrap(i - p, ring.length), a = u * step, shown = Math.min(1, Math.max(0, (1.35 - Math.abs(a)) * 4));
      const x = mix(Math.sin(a) * radius * grow, u * (w * grow + gap), flat), z = mix(radius * (1 - Math.cos(a)) * 0.9, 0, flat), y = mix(60 * (1 - intro), 0, flat);
      img.style.transform = `translate3d(${vw / 2 + x - w / 2}px,${cy - h / 2 + y}px,${z}px) rotateY(${(-a * (1 - flat) * 180) / Math.PI}deg) scale(${grow})`;
      img.style.opacity = mix(shown * intro, 1, flat);
    });
    const gone = part(at, 0.02, 0.26);
    text.style.opacity = 1 - gone; text.style.transform = `translateY(${-gone * 90}px)`; text.style.pointerEvents = gone > 0.6 ? "none" : "";
    out.style.opacity = part(at, 0.1, 0.5);
    return true;
  }

  /* 2 to 3. Card photos become provinces and come together as the country */
  const canvas = $(".hp-morph"), ink = canvas?.getContext("2d"), exp = $(".hp-exp"), map = $(".hp-map"), svg = $(".hp-map .map-main");
  const POINTS = 84;
  let shapes, photos, loaded = false;
  // Only the cards that can be on screen when the movement starts.
  const inSight = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { sketch($("img", e.target)); inSight.unobserve(e.target); } }), { rootMargin: "0px 240px" });
  const traced = [];
  /** The outline of a province as points around its own centre, in map units. */
  const trace = ([id, a]) => {
    const path = $("path", a), whole = path.getAttribute("d"), first = document.createElementNS("http://www.w3.org/2000/svg", "path");
    first.setAttribute("d", /^[^zZ]*[zZ]?/.exec(whole)[0]);
    const length = first.getTotalLength(), pts = Array.from({ length: POINTS }, (_, i) => { const q = first.getPointAtLength((length * i) / POINTS); return [q.x, q.y]; });
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const c = [(x0 + x1) / 2, (y0 + y1) / 2], w = x1 - x0, h = y1 - y0;
    // Each point's partner on a rectangle, in the same direction from the centre.
    return { id, c, w, h, pts: pts.map(([x, y]) => { const dx = x - c[0], dy = y - c[1], k = Math.max(Math.abs(dx) / (w / 2), Math.abs(dy) / (h / 2)) || 1; return [dx, dy, dx / (w / 2) / k / 2, dy / (h / 2) / k / 2]; }) };
  };
  const outline = () => { const all = [...provinces]; while (traced.length < all.length) traced.push(trace(all[traced.length])); return traced; };
  /** Traces a few provinces in each idle moment, long before the map needs them. */
  const warm = (spare) => { const all = [...provinces]; let n = 0; while (traced.length < all.length && (n++ < 2 || spare?.timeRemaining?.() > 4)) traced.push(trace(all[traced.length])); if (traced.length < all.length) idle(warm); };
  function load() {
    if (loaded) return; loaded = true;
    photos = new Map(lists.map((l) => { const img = new Image(); img.src = l.dataset.photo; sketch(img); return [l.dataset.list, img]; }));
    [...svBg, ...$$(".hp-arch img")].forEach((img) => { img.loading = "eager"; decode(img); });
    svBg.forEach((img) => sketch(img, 160));
    items.forEach((li) => inSight.observe(li));
  }
  /** Where every shape starts: on a card that is in sight, or far out at the side. */
  function plan() {
    const pin = B.pin.getBoundingClientRect(), taken = new Set(), start = new Map(), m = svg.getScreenCTM(), all = outline();
    for (const li of items) {
      const r = $(".trip-photo", li).getBoundingClientRect(), id = li.dataset.province;
      if (li.hidden || r.right < 20 || r.left > vw - 20 || taken.has(id) || !provinces.has(id)) continue;
      taken.add(id); start.set(id, { x: r.left + r.width / 2 - pin.left, y: r.top + r.height / 2 - pin.top, w: r.width, h: r.height, img: $("img", li) });
    }
    const first = [...start.keys()][0];
    if (first && !chosen) show(first);
    const base = items.length ? $(".trip-photo", items.find((li) => !li.hidden) || items[0]).getBoundingClientRect() : { width: 260, height: 190 };
    shapes = all.map((o, i) => {
      const end = { x: m.a * o.c[0] + m.e - pin.left, y: m.d * o.c[1] + m.f - pin.top, s: m.a }, angle = (i / all.length) * Math.PI * 2 - 0.6;
      const from = start.get(o.id) || { x: vw / 2 + Math.cos(angle) * vw * 0.85, y: vh / 2 + Math.sin(angle) * vh * 0.95, w: base.width, h: base.height, img: null };
      const big = (Math.min(from.w, from.h) * 1.25) / Math.max(o.w, o.h);
      return { ...o, end, from, big, over: { x: mix(from.x, end.x, 0.3) + (from.x - vw / 2) * 0.12, y: mix(from.y, vh / 2, 0.45) + Math.sin(angle * 2) * vh * 0.16 } };
    });
  }
  function runMorph(m) {
    const dpr = Math.min(2, devicePixelRatio || 1), on = m > 0.002 && m < 0.998;
    if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) { canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr); }
    ink.setTransform(dpr, 0, 0, dpr, 0, 0); ink.clearRect(0, 0, vw, vh);
    if (!on) return;
    if (!shapes) plan();
    const become = part(m, 0.03, 0.45), gather = part(m, 0.36, 0.86), colour = part(m, 0.72, 0.9);
    ink.globalAlpha = 1 - part(m, 0.9, 0.99);
    for (const o of shapes) {
      const cx = mix(mix(o.from.x, o.over.x, become), o.end.x, gather), cy = mix(mix(o.from.y, o.over.y, become), o.end.y, gather);
      const s = o.big * Math.pow(o.end.s / o.big, gather);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      const pts = o.pts.map(([dx, dy, rx, ry]) => { const x = cx + mix(rx * o.from.w, dx * s, become), y = cy + mix(ry * o.from.h, dy * s, become); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); return [x, y]; });
      if (x1 < 0 || x0 > vw || y1 < 0 || y0 > vh) continue;
      ink.save(); ink.beginPath(); pts.forEach(([x, y], i) => (i ? ink.lineTo(x, y) : ink.moveTo(x, y))); ink.closePath(); ink.clip();
      const img = o.from.img?.complete && o.from.img.naturalWidth ? o.from.img : photos?.get(o.id);
      ink.fillStyle = "#f07b64"; ink.fillRect(x0, y0, x1 - x0, y1 - y0);
      if (colour < 1 && img?.complete && img.naturalWidth) {
        const pic = drawn.get(img) || img, pw = pic.naturalWidth || pic.width, ph = pic.naturalHeight || pic.height;
        const k = Math.max((x1 - x0) / pw, (y1 - y0) / ph), w = pw * k, h = ph * k, a = ink.globalAlpha;
        ink.globalAlpha = a * (1 - colour); ink.drawImage(pic, (x0 + x1 - w) / 2, (y0 + y1 - h) / 2, w, h); ink.globalAlpha = a;
      }
      ink.restore();
    }
  }
  const side = $(".hp-map-side"), land = svg ? $$(":scope > path", svg) : [];
  let lastMorph = -1;
  function runB() {
    const at = screens(B);
    if (at < -1.1 || at > 4) return;
    if (at > -1) load();
    const m = clamp((at - 0.3) / 1.6);
    if (m !== lastMorph) {
      if (m > 0.002 !== lastMorph > 0.002) shapes = null;
      runMorph(m);
      exp.style.opacity = 1 - part(m, 0.002, 0.14); exp.classList.toggle("is-off", m > 0.05);
      const whole = part(m, 0.86, 0.97);
      for (const a of provinces.values()) a.style.opacity = whole;
      const ground = part(m, 0.5, 0.86); land.forEach((x) => { x.style.opacity = ground; });
      const list = part(m, 0.7, 0.96); side.style.opacity = list; side.style.transform = `translateY(${(1 - list) * 50}px)`;
      lastMorph = m;
    }
    // The map leaves and the next section's photo arrives in the same movement.
    const leave = part(at, 2.25, 2.85);
    B.pin.style.setProperty("--bg", 1 - leave); map.style.opacity = 1 - part(at, 2.3, 2.75); map.style.transform = leave ? `translateY(${-leave * vh * 0.45}px)` : "";
    map.classList.toggle("is-off", m < 0.9 || leave > 0.5); if (pick?.open && (m < 0.9 || leave > 0)) pick.open = false; B.el.style.pointerEvents = leave > 0.5 ? "none" : "";
  }

  /* 4 to 5. The photo behind the services clears, then becomes one of the photos in the arch while the others open out around it */
  const sv = $(".hp-sv"), svBox = $(".hp-sv-bg"), svParts = [$(".hp-sv h2"), ...svTabs, $(".hp-sv-panels")], feel = $(".hp-feel"), key = $(".hp-arch .is-key"), tiles = $$(".hp-arch img:not(.is-key)"), after = [$(".hp-feel-head"), $(".hp-says")].filter(Boolean);
  let keyBox = null, misted = null;
  const mist = svBox && svBox.appendChild(Object.assign(document.createElement("canvas"), { className: "hp-sv-mist" }));
  /** The services photo starts out of focus: a soft copy lies over it and fades away. */
  const fog = () => {
    const on = svBg.find((img) => img.classList.contains("is-on")) || svBg[0];
    if (!on || misted === on) return;
    const pic = drawn.get(on) || (on.plain && on.complete && on.naturalWidth ? on : null);
    if (pic) { misted = on; soften(mist, pic, 96, Math.max(24, Math.min(240, Math.round((96 * vh) / vw)))); }
  };
  function runC() {
    const at = screens(C) - 0.5; // the first half screen passes under the map, before the map leaves
    if (at < -1.6 || at > 4.2) return;
    if (!arch) { tiles.forEach((el) => { el.style.transform = ""; }); const k = key.getBoundingClientRect(), p = C.pin.getBoundingClientRect(); keyBox = { left: k.left - p.left, top: k.top - p.top, width: k.width, height: k.height }; arch = tiles.map((el) => { const r = el.getBoundingClientRect(); return [k.left + k.width / 2 - r.left - r.width / 2, k.top + k.height / 2 - r.top - r.height / 2]; }); }
    const clear = part(at, 0.15, 0.8), shut = part(at, 1.6, 2.2), inn = part(at, 1.8, 2.4);
    mist.style.opacity = 1 - clear; if (clear < 1) fog();
    svParts.forEach((el, i) => { const t = part(at, 0.5 + i * 0.04, 0.78 + i * 0.04) * (1 - part(at, 1.45, 1.7)); el.style.opacity = t; el.style.transform = t < 1 ? `translateY(${(1 - t) * 30}px)` : ""; });
    if (shut > 0) {
      // The whole photo is made smaller and cut to the tile's shape. Changing its size instead would draw it again every frame.
      const k = keyBox, w = mix(vw, k.width, shut), h = mix(vh, k.height, shut), s = Math.max(w / vw, h / vh), cutX = (vw * s - w) / 2, cutY = (vh * s - h) / 2;
      Object.assign(svBox.style, { transformOrigin: "0 0", transform: `translate(${k.left * shut - cutX}px,${k.top * shut - cutY}px) scale(${s})`, clipPath: `inset(${cutY / s}px ${cutX / s}px round ${(20 * Math.min(1, shut * 3)) / s}px)` });
    } else Object.assign(svBox.style, { transformOrigin: "", transform: clear < 1 ? `scale(${1 + (1 - clear) * 0.12})` : "", clipPath: "" });
    svBox.style.setProperty("--shade", 1 - shut); C.pin.style.setProperty("--skirt", 1 - clamp(shut * 4));
    sv.classList.toggle("is-off", shut > 0.1 || clear < 0.3); feel.classList.toggle("is-off", inn < 0.5);
    tiles.forEach((el, i) => { el.style.transform = inn < 1 ? `translate(${arch[i][0] * (1 - inn)}px,${arch[i][1] * (1 - inn)}px) scale(${mix(0.4, 1, inn)})` : ""; el.style.opacity = clamp(inn * 2); });
    after.forEach((el, i) => { const t = part(at, 2.1 + i * 0.1, 2.4 + i * 0.1); el.style.opacity = t; el.style.transform = t < 1 ? `translateY(${(1 - t) * 30}px)` : ""; });
  }

  /* Keyboard focus inside a layer that is not on screen brings that layer up. */
  const reach = [[exp, B, 0.1], [map, B, 2.1], [sv, C, 1.7], [feel, C, 3.3]];
  document.addEventListener("focusin", (e) => { if (!moving() || !e.target.matches(":focus-visible")) return; for (const [layer, s, at] of reach) if (layer?.contains(e.target) && layer.classList.contains("is-off")) scrollTo({ top: scrollY + s.el.getBoundingClientRect().top + at * vh, behavior: "instant" }); });
  // Scrolling inside the pinned layers must never shift them.
  [B, C].forEach((s) => s?.pin.addEventListener("scroll", () => { s.pin.scrollTop = 0; s.pin.scrollLeft = 0; }));

  /* ---------- Scrolling comes to rest on a section, never halfway between two ---------- */
  const stops = () => [[A, 0], [B, 0.1], [B, 2.1], [C, 1.7], [C, 3.3]].filter(([s]) => s).map(([s, at]) => Math.round(s.el.getBoundingClientRect().top + scrollY + at * vh));
  let rest = 0, way = 0, lastY = scrollY, glideTo = null, touching = false;
  function settle() {
    rest = 0;
    if (!moving() || touching || glideTo || document.activeElement?.matches?.("input, textarea, select") || $(".hp-searching") || document.body.classList.contains("nav-open")) return;
    const list = stops(), y = scrollY, end = list[list.length - 1];
    if (y <= list[0] || y >= end - 2) return;
    let i = 0; while (i < list.length - 1 && list[i + 1] <= y) i++;
    const a = list[i], b = list[i + 1], near = vh * 0.06;
    if (y - a < 3 || b - y < 3) return;
    const to = way >= 0 ? (y - a > near ? b : a) : b - y > near ? a : b;
    const from = y, span = Math.abs(to - from), ms = Math.max(420, Math.min(1500, (span / vh) * 760)), t0 = performance.now();
    glideTo = to; let expect = from;
    const step = (now) => {
      // Anything that moves the page other than this glide is the visitor: let go at once.
      if (glideTo === null || Math.abs(scrollY - expect) > 4) { glideTo = null; return; }
      const t = Math.min(1, (now - t0) / ms), k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      expect = Math.round(from + (to - from) * k); scrollTo({ top: expect, behavior: "instant" }); expect = scrollY;
      if (t < 1) requestAnimationFrame(step); else glideTo = null;
    };
    requestAnimationFrame(step);
  }
  const letGo = () => { glideTo = null; };
  addEventListener("wheel", letGo, { passive: true }); addEventListener("keydown", letGo);
  addEventListener("touchstart", () => { touching = true; letGo(); clearTimeout(rest); }, { passive: true });
  for (const name of ["touchend", "touchcancel"]) addEventListener(name, () => { touching = false; clearTimeout(rest); rest = setTimeout(settle, 220); }, { passive: true });
  addEventListener("scroll", () => { const y = scrollY; if (y !== lastY) { if (glideTo === null) way = y > lastY ? 1 : -1; lastY = y; } if (glideTo !== null) return; clearTimeout(rest); rest = setTimeout(settle, 170); }, { passive: true });

  /* ---------- One clock, asleep when nothing moves ---------- */
  let frame = 0, last = 0, still = 0, jump = true;
  function tick(now) {
    frame = 0;
    const dt = Math.min(50, now - (last || now)); last = now;
    // Read first, before anything is written, so the page is laid out once a frame.
    real = scrollY; for (const s of [A, B, C]) if (s) s.top = s.el.getBoundingClientRect().top + real;
    const gap = real - soft;
    soft = jump || Math.abs(gap) < 0.4 || Math.abs(gap) > vh * 1.5 ? real : soft + gap * (1 - Math.exp(-dt / glide)); jump = false;
    let alive = strips.some((s) => s.seen) || soft !== real;
    runStrips(now, dt);
    if (moving()) { if (A) alive = runRing(now, dt) || alive; if (B) runB(); if (C) runC(); }
    if (alive && !document.hidden) wake(); else if (still-- > 0) wake(); else last = 0;
  }
  function wake() { if (!frame) frame = requestAnimationFrame(tick); }
  const plain = () => { $$(".hp [style]").forEach((el) => { if (!el.style.getPropertyValue("--i")) el.removeAttribute("style"); }); $$(".hp .is-off, .hp .is-wait").forEach((el) => el.classList.remove("is-off", "is-wait")); };
  const redo = () => { setMotion(); measure(); lastMorph = -1; if (!moving()) plain(); still = 2; wake(); };
  measure();
  if (moving() && svg) idle(warm);
  addEventListener("scroll", () => { still = 2; wake(); }, { passive: true });
  cards?.addEventListener("scroll", () => { shapes = null; }, { passive: true });
  let width = root.clientWidth;
  // A phone's address bar changes only the height; the layout is measured in small-viewport units, so ignore it.
  addEventListener("resize", () => { if (root.clientWidth !== width || matchMedia("(pointer: fine)").matches) { width = root.clientWidth; redo(); } });
  calm.addEventListener("change", redo); document.addEventListener("visibilitychange", wake);
  document.fonts?.ready.then(redo);
  redo();

  /* ---------- Search: a bar at the bottom that opens to the whole screen ---------- */
  const bar = $(".hp-dock-bar"), box = $("#hp-search");
  if (bar && box) {
    const behind = [$(".mast"), $("main > .hp"), $(".hp-dock"), $(".foot")];
    let wait = 0, back = null, armed = true; // armed again once the pointer has left the bar
    const open = () => {
      if (!box.hidden) return;
      clearTimeout(wait); back = scrollY; box.hidden = false; box.scrollTop = 0;
      document.body.classList.add("hp-searching"); bar.setAttribute("aria-expanded", "true"); behind.forEach((el) => { if (el) el.inert = true; });
      $("input[name=q]", box).focus({ preventScroll: true });
    };
    const close = () => { box.hidden = true; document.body.classList.remove("hp-searching"); bar.setAttribute("aria-expanded", "false"); behind.forEach((el) => { if (el) el.inert = false; }); armed = false; bar.focus({ preventScroll: true }); if (back !== null) scrollTo({ top: back, behavior: "instant" }); };
    document.body.append(box); // above the chat button and outside everything made inert
    bar.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && armed) wait = setTimeout(open, 260); });
    bar.addEventListener("pointerleave", () => { clearTimeout(wait); armed = true; });
    addEventListener("pointermove", (e) => { if (!armed && box.hidden && !bar.contains(e.target)) armed = true; }, { passive: true });
    bar.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(); });
    bar.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); open(); } });
    $(".hp-search-close", box).addEventListener("click", close);
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.hidden && !$(".cal")) close(); });
  }
})();
