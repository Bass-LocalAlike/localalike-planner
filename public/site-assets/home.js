// Movement and search on the home page. Every section also works as a plain page without this file.
(() => {
  const root = document.documentElement, $ = (q, from = document) => from.querySelector(q), $$ = (q, from = document) => [...from.querySelectorAll(q)];
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), short = matchMedia("(max-height: 559px)");
  const clamp = (n) => Math.min(1, Math.max(0, n)), mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t), part = (n, from, to) => ease(clamp((n - from) / (to - from)));
  const moving = () => root.classList.contains("motion");
  const setMotion = () => root.classList.toggle("motion", !calm.matches && !short.matches);
  setMotion();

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
      cards.scrollLeft = 0; chosen = false; number(); replay();
      tab.scrollIntoView({ block: "nearest", inline: "center", behavior: calm.matches ? "auto" : "smooth" });
    };
    tab.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); pick(); });
    tab.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); pick(); } });
  });
  number();
  const provinces = new Map($$(".hp-map a.prov").map((a) => [new URL(a.getAttribute("href"), location.href).searchParams.get("province"), a]));
  const lists = $$("[data-list]");
  const show = (id) => {
    if (!provinces.has(id)) return;
    for (const [key, a] of provinces) { a.classList.toggle("is-on", key === id); if (key === id) { a.setAttribute("aria-current", "true"); a.parentNode.insertBefore(a, $(".map-names", a.parentNode)); } else a.removeAttribute("aria-current"); }
    lists.forEach((l) => { l.hidden = l.dataset.list !== id; });
  };
  for (const [id, a] of provinces) a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); chosen = true; const had = document.activeElement === a; show(id); if (had) a.focus({ preventScroll: true }); });

  /* ---------- Services: the photo opens from the tab that was pressed ---------- */
  const svTabs = $$(".hp-sv-tabs button"), svBg = $$(".hp-sv-bg img");
  const service = (i, focus) => {
    const was = svTabs.findIndex((t) => t.getAttribute("aria-selected") === "true");
    if (i === was) return;
    svTabs.forEach((t, n) => { t.setAttribute("aria-selected", String(n === i)); t.tabIndex = n === i ? 0 : -1; $("#" + t.getAttribute("aria-controls")).hidden = n !== i; });
    if (focus) svTabs[i].focus({ preventScroll: true });
    svBg.forEach((img, n) => { img.classList.toggle("was-on", n === was); img.classList.toggle("is-on", n === i); });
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
    let held = false, seen = false;
    all.forEach((li) => { li.addEventListener("pointerenter", () => open(li)); li.addEventListener("focus", () => open(li)); li.addEventListener("click", () => open(li)); });
    row.addEventListener("pointerenter", () => { held = true; }); row.addEventListener("pointerleave", () => { held = false; });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(row);
    setInterval(() => { if (held || !seen || calm.matches || document.hidden || row.contains(document.activeElement)) return; open(all[(all.findIndex((x) => x.classList.contains("is-on")) + 1) % all.length]); }, 3600 + r * 700);
  });

  /* ---------- Partners and awards: always moving, and free to swipe ---------- */
  const strips = $$(".hp-strip ul").map((ul) => {
    const s = { ul, way: Number(ul.dataset.way), at: 0, rest: 0, seen: false, over: false, loop: 0 };
    s.size = () => { const each = ul.children.length / Number(ul.dataset.times), gap = 16; s.loop = ul.children[each] ? ul.children[each].offsetLeft - ul.children[0].offsetLeft : ul.scrollWidth + gap; };
    s.size(); s.at = s.way < 0 ? s.loop : 0; ul.scrollLeft = s.at;
    const hold = (ms) => { s.rest = performance.now() + ms; };
    ul.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") s.over = true; }); ul.addEventListener("pointerleave", () => { s.over = false; });
    ul.addEventListener("touchstart", () => hold(1e7), { passive: true }); ul.addEventListener("touchend", () => hold(1800), { passive: true }); ul.addEventListener("wheel", (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) hold(1200); }, { passive: true });
    ul.addEventListener("focusin", () => hold(1e7)); ul.addEventListener("focusout", () => hold(600));
    // Drag with a mouse as well; a drag is not a click on the logo under it.
    let from = null, moved = 0;
    ul.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && !e.button) { from = { x: e.clientX, left: ul.scrollLeft }; moved = 0; } });
    addEventListener("pointermove", (e) => { if (!from) return; moved = Math.max(moved, Math.abs(e.clientX - from.x)); ul.scrollLeft = from.left - (e.clientX - from.x); hold(1200); });
    addEventListener("pointerup", () => { from = null; });
    ul.addEventListener("click", (e) => { if (moved > 6) { e.preventDefault(); moved = 0; } }, true);
    ul.addEventListener("dragstart", (e) => e.preventDefault());
    new IntersectionObserver(([e]) => { s.seen = e.isIntersecting; wake(); }).observe(ul);
    return s;
  });
  const runStrips = (now, dt) => strips.forEach((s) => {
    if (!s.seen || calm.matches) return;
    if (s.over || now < s.rest) { s.at = s.ul.scrollLeft; return; }
    s.at += s.way * dt * 0.045;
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
  let vw = 0, vh = 0;
  const measure = () => { vw = root.clientWidth; vh = B ? B.pin.clientHeight : innerHeight; strips.forEach((s) => s.size()); shapes = null; };
  /** How far the stage has been scrolled, counted in screens. */
  const screens = (s) => -s.el.getBoundingClientRect().top / vh;

  /* 1. Photos stand in a circle around the visitor, then lie flat in one row */
  const ring = A ? $$(".hp-ring img", A.el) : [], text = $(".hp-hero-text"), out = $(".hp-hero-out");
  let turn = 0, born = performance.now();
  const wrap = (n, size) => ((((n + size / 2) % size) + size) % size) - size / 2;
  function runRing(now, dt) {
    const at = screens(A);
    if (at > 1.75 + 1) return false;
    const flat = part(at, 0.1, 0.85), intro = ease(clamp((now - born) / 1500)), small = vw < 760;
    turn += dt * 0.00022 * (1 - flat * 0.5);
    const textBottom = text.offsetTop + text.offsetHeight, room = vh - textBottom - (small ? 118 : 108);
    const w = Math.max(96, Math.min(small ? 150 : 250, vw * 0.17 + (small ? 70 : 0), room / 1.25 / 1.24)), h = w * 1.25, gap = 16;
    const wide = small ? vw * 0.62 : Math.min(vw * 0.24, (vh * 0.62) / 1.25), grow = mix(1, wide / w, flat);
    const radius = small ? w * 2.1 : Math.max(w * 2.7, vw * 0.5), step = (2 * Math.atan(w / 2 / radius) * 1.1 + (small ? 0.03 : 0.02)) * mix(0.2, 1, intro);
    const p = turn + Math.max(0, at - 0.5) * 2.2, cy = mix(textBottom + 14 + room / 2, vh / 2, flat);
    ring.forEach((img, i) => {
      const u = wrap(i - p, ring.length), a = u * step, shown = Math.min(1, Math.max(0, (1.35 - Math.abs(a)) * 4));
      const x = mix(Math.sin(a) * radius * grow, u * (w * grow + gap), flat), z = mix(radius * (1 - Math.cos(a)) * 0.9, 0, flat), y = mix(60 * (1 - intro), 0, flat);
      img.style.setProperty("--w", w + "px");
      img.style.transform = `translate3d(${vw / 2 + x - w / 2}px,${cy - h / 2 + y}px,${z}px) rotateY(${(-a * (1 - flat) * 180) / Math.PI}deg) scale(${grow})`;
      img.style.opacity = mix(shown * intro, 1, flat);
    });
    const gone = part(at, 0.08, 0.5);
    text.style.opacity = 1 - gone; text.style.transform = `translateY(${-gone * 90}px)`; text.style.pointerEvents = gone > 0.6 ? "none" : "";
    out.style.opacity = part(at, 0.55, 1.25);
    return true;
  }

  /* 2 to 3. Card photos become provinces and come together as the country */
  const canvas = $(".hp-morph"), ink = canvas?.getContext("2d"), exp = $(".hp-exp"), map = $(".hp-map"), svg = $(".hp-map .map-main");
  const POINTS = 84;
  let outlines, shapes, photos;
  /** The outline of each province as points around its own centre, in map units. */
  const outline = () => (outlines ??= [...provinces].map(([id, a]) => {
    const path = $("path", a), whole = path.getAttribute("d"), first = document.createElementNS("http://www.w3.org/2000/svg", "path");
    first.setAttribute("d", /^[^zZ]*[zZ]?/.exec(whole)[0]);
    const length = first.getTotalLength(), pts = Array.from({ length: POINTS }, (_, i) => { const q = first.getPointAtLength((length * i) / POINTS); return [q.x, q.y]; });
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const c = [(x0 + x1) / 2, (y0 + y1) / 2], w = x1 - x0, h = y1 - y0;
    // Each point's partner on a rectangle, in the same direction from the centre.
    return { id, c, w, h, pts: pts.map(([x, y]) => { const dx = x - c[0], dy = y - c[1], k = Math.max(Math.abs(dx) / (w / 2), Math.abs(dy) / (h / 2)) || 1; return [dx, dy, dx / (w / 2) / k / 2, dy / (h / 2) / k / 2]; }) };
  }));
  function load() {
    photos ??= new Map(lists.map((l) => { const img = new Image(); img.src = l.dataset.photo; return [l.dataset.list, img]; }));
    svBg.forEach((img) => { img.loading = "eager"; });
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
        const k = Math.max((x1 - x0) / img.naturalWidth, (y1 - y0) / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k, a = ink.globalAlpha;
        ink.globalAlpha = a * (1 - colour); ink.drawImage(img, (x0 + x1 - w) / 2, (y0 + y1 - h) / 2, w, h); ink.globalAlpha = a;
      }
      ink.restore();
    }
  }
  const side = $(".hp-map-side"), land = svg ? $$(":scope > path", svg) : [], names = $(".hp-map .map-names");
  let lastMorph = -1;
  function runB() {
    const at = screens(B);
    if (at < -1 || at > 4.1) return;
    if (at > -1) load();
    const m = clamp((at - 0.4) / 1.75);
    if (m !== lastMorph) {
      if (m > 0.002 !== lastMorph > 0.002) shapes = null;
      runMorph(m);
      exp.style.opacity = 1 - part(m, 0.002, 0.14); exp.classList.toggle("is-off", m > 0.05);
      const whole = part(m, 0.86, 0.97);
      for (const a of provinces.values()) a.style.opacity = whole;
      const ground = part(m, 0.5, 0.86); land.forEach((x) => { x.style.opacity = ground; });
      names.style.opacity = part(m, 0.92, 1);
      const list = part(m, 0.7, 0.96); side.style.opacity = list; side.style.transform = `translateY(${(1 - list) * 50}px)`;
      map.classList.toggle("is-off", m < 0.9);
      lastMorph = m;
    }
    // The land and the list stay while the ground under them turns into the next section's blurred photo.
    const under = part(at, 2.5, 2.98), shade = Math.round(mix(26, 255, under));
    B.pin.style.setProperty("--bg", 1 - under); map.style.color = `rgb(${shade} ${shade} ${shade})`;
  }

  /* 4 to 5. The photo behind the services clears, then closes to the centre as the cards circle out */
  const sv = $(".hp-sv"), svBox = $(".hp-sv-bg"), svHead = $(".hp-sv h2"), svParts = [...svTabs, $(".hp-sv-panels")], feel = $(".hp-feel"), feelTitle = $(".hp-feel-title"), says = $$(".hp-say");
  let spin = 0;
  /** The angle after `share` of the way round an ellipse, so the cards keep an even distance from each other. */
  function around(share, rx, ry) {
    const steps = 72, lengths = [0];
    for (let i = 1; i <= steps; i++) { const a = ((i - 0.5) / steps) * Math.PI * 2; lengths.push(lengths[i - 1] + Math.hypot(Math.sin(a) * rx, Math.cos(a) * ry)); }
    const whole = Math.floor(share), want = (share - whole) * lengths[steps];
    let i = 1; while (lengths[i] < want) i++;
    return (whole + (i - 1 + (want - lengths[i - 1]) / (lengths[i] - lengths[i - 1])) / steps) * Math.PI * 2;
  }
  function runC(now, dt) {
    const at = screens(C) - 0.5; // the first half screen passes under the map, before the map leaves
    if (at < -1.6 || at > 5.4) return false;
    const clear = part(at, 0.35, 1.1), shut = part(at, 2, 2.7);
    svBox.style.filter = clear < 1 ? `blur(${(1 - clear) * 26}px)` : "";
    svBox.style.transform = clear < 1 ? `scale(${1 + (1 - clear) * 0.12})` : "";
    [svHead, ...svParts].forEach((el, i) => { const t = part(at, 0.82 + i * 0.05, 1.08 + i * 0.05) * (1 - part(at, 1.85, 2.12)); el.style.opacity = t; el.style.transform = t < 1 ? `translateY(${(1 - t) * 30}px)` : ""; });
    sv.style.clipPath = shut > 0 ? `inset(${shut * 50}% ${shut * 50}% round ${Math.min(1, shut * 4) * 40}px)` : "";
    sv.classList.toggle("is-off", shut > 0.1 || clear < 0.3); sv.style.visibility = shut >= 1 ? "hidden" : "";
    const inn = part(at, 2.1, 2.95), gone = part(at, 3.75, 4.7), small = vw < 760, n = small ? Math.min(6, says.length) : says.length;
    feel.classList.toggle("is-off", inn < 0.5);
    feelTitle.style.opacity = part(at, 2.5, 2.95) * (1 - part(at, 3.85, 4.3)); feelTitle.style.transform = `scale(${mix(0.8, 1, part(at, 2.5, 2.95))})`;
    if (!says.some((s) => s.matches(":hover, :focus-visible"))) spin += dt * 0.00007;
    const first = says[0], w = first.offsetWidth, h = first.offsetHeight;
    // Wide enough that a passing card always clears the title, whatever its length.
    const rx = Math.max(vw / 2 - w / 2 - 12, feelTitle.offsetWidth / 2 + w / 2 + 14), ry = Math.max((vh - 70) * 0.34, feelTitle.offsetHeight / 2 + h / 2 + 14), far = inn * (1 + gone * 1.7);
    says.forEach((el, i) => {
      el.hidden = i >= n; if (i >= n) return;
      const a = around(i / n + spin / (Math.PI * 2), rx, ry) + (1 - inn) * -2.4 + gone * 1.6, c = Math.cos(a), s = Math.sin(a);
      el.style.transform = `translate3d(${c * rx * far}px,${s * ry * far}px,0) scale(${mix(0.2, 1, inn)})`;
      el.style.opacity = clamp(inn * 3) * (1 - part(gone, 0.6, 1));
    });
    return inn > 0 && gone < 1;
  }

  /* Keyboard focus inside a layer that is not on screen brings that layer up. */
  const reach = [[exp, B, 0.1], [map, B, 2.3], [sv, C, 1.95], [feel, C, 3.8]];
  document.addEventListener("focusin", (e) => { if (!moving() || !e.target.matches(":focus-visible")) return; for (const [layer, s, at] of reach) if (layer?.contains(e.target) && layer.classList.contains("is-off")) scrollTo({ top: scrollY + s.el.getBoundingClientRect().top + at * vh, behavior: "instant" }); });
  // Scrolling inside the pinned layers must never shift them.
  [B, C].forEach((s) => s?.pin.addEventListener("scroll", () => { s.pin.scrollTop = 0; s.pin.scrollLeft = 0; }));

  /* ---------- One clock, asleep when nothing moves ---------- */
  let frame = 0, last = 0, still = 0;
  function tick(now) {
    frame = 0;
    const dt = Math.min(50, now - (last || now)); last = now;
    let alive = strips.some((s) => s.seen) && !calm.matches;
    runStrips(now, dt);
    if (moving()) { if (A) alive = runRing(now, dt) || alive; if (B) runB(); if (C) alive = runC(now, dt) || alive; }
    if (alive && !document.hidden) wake(); else if (still-- > 0) wake(); else last = 0;
  }
  function wake() { if (!frame) frame = requestAnimationFrame(tick); }
  const plain = () => { $$(".hp [style]").forEach((el) => { if (!el.style.getPropertyValue("--i")) el.removeAttribute("style"); }); $$(".hp .is-off, .hp .is-wait").forEach((el) => el.classList.remove("is-off", "is-wait")); says.forEach((el) => { el.hidden = false; }); };
  const redo = () => { setMotion(); measure(); lastMorph = -1; if (!moving()) plain(); still = 2; wake(); };
  measure();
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
