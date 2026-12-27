// Show the seasonal welcome once per tab, through 7 January in Thailand.
(() => {
  const logo = document.querySelector(".mast .brand img");
  if (!logo || location.hash || scrollY || Date.now() >= Date.parse("2027-01-08T00:00:00+07:00")) return;
  const key = "la-welcome-2027";
  try {
    if (sessionStorage.getItem(key)) return;
  } catch { return; }
  const welcome = document.createElement("dialog");
  if (!welcome.showModal) return;
  welcome.className = "hp-welcome";
  welcome.setAttribute("aria-labelledby", "la-wish");
  welcome.innerHTML = '<strong id="la-wish" lang="en">Happy New Year 2027,</strong><span lang="en">Our Beloved Local Aliker</span><button type="button"></button>';
  const skip = welcome.querySelector("button");
  skip.textContent = document.documentElement.lang.startsWith("th") ? "ข้าม" : "Skip";
  const mark = logo.cloneNode(false);
  mark.addEventListener("error", () => mark.remove());
  welcome.prepend(mark);
  document.body.append(welcome);
  const close = () => welcome.close();
  skip.onclick = close;
  const timer = setTimeout(close, 2730);
  welcome.onclose = () => {
    clearTimeout(timer);
    welcome.remove();
    try { sessionStorage.setItem(key, "1"); } catch { /* Storage may be disabled. */ }
  };
  welcome.showModal();
})();
// Movement and search on the home page. Every section also works as a plain page without this file.
(() => {
  const root = document.documentElement, $ = (q, from = document) => from.querySelector(q), $$ = (q, from = document) => [...from.querySelectorAll(q)];
  const phone = matchMedia("(max-width: 760px), (pointer: coarse) and (max-width: 960px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)"), short = matchMedia("(max-height: 559px)");
  const clamp = (n) => Math.min(1, Math.max(0, n)), mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t), part = (n, from, to) => ease(clamp((n - from) / (to - from)));
  const moving = () => root.classList.contains("motion");
  const calm = { get matches() { return phone.matches || reduced.matches; } };
  const video = $(".hp-hero video.hp-hero-bg");
  if (video) {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "hp-play";
    const sync = () => {
      const paused = video.paused || video.ended;
      control.classList.toggle("is-paused", paused);
      control.hidden = !!video.error || video.readyState < 2;
      control.title = root.lang === "th" ? (paused ? "เล่นวิดีโอ" : "หยุดวิดีโอชั่วคราว") : (paused ? "Play video" : "Pause video");
      control.setAttribute("aria-label", control.title);
    };
    const respectMotion = () => { if (reduced.matches) video.pause(); };
    reduced.addEventListener("change", respectMotion);
    for (const event of ["loadeddata", "play", "pause", "ended", "emptied", "error"]) video.addEventListener(event, sync);
    control.onclick = () => video.paused ? video.play().catch(sync) : video.pause();
    if (reduced.matches) video.autoplay = false;
    respectMotion();
    sync();
    $(".hp-cta")?.append(control);
  }
  const setMotion = () => {
    const desktop = !phone.matches && !short.matches;
    const active = desktop && !calm.matches;
    root.classList.toggle("motion", active);
    root.classList.toggle("still-ring", desktop && !active);
  };
  setMotion();
  if (window.createImageBitmap) root.classList.add("soft");
  // The ring's later photographs are asked for once the hero photograph has arrived, so they do not slow it down.
  const late = $$(".hp-ring img[data-src]");
  if (late.length) {
    let asked = false;
    const ask = () => { if (asked || phone.matches) return; asked = true; late.forEach((img) => { if (img.dataset.srcset) img.srcset = img.dataset.srcset; img.src = img.dataset.src; }); };
    phone.addEventListener("change", ask);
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
  function syncRails() { rails.forEach(rail => rail.sync()); }
  rails.forEach(rail => {
    const { row, back, next } = rail;
    const counter = document.createElement("span");
    counter.className = "hp-position";
    if (row.classList.contains("hp-cards")) row.after(counter);
    const direction = getComputedStyle(row).direction === "rtl" ? -1 : 1;
    const step = () => (row.querySelector("li:not([hidden])")?.offsetWidth || row.clientWidth) + (parseFloat(getComputedStyle(row).columnGap) || 16);
    rail.sync = () => {
      if (!row.clientWidth) return;
      const spare = row.scrollWidth - row.clientWidth, left = Math.abs(row.scrollLeft);
      const single = phone.matches && counter.isConnected && spare >= 8;
      back.hidden = next.hidden = spare < 8;
      if (!single) {
        back.hidden ||= left < 8;
        next.hidden ||= left > spare - 8;
      }
      back.disabled = left < 8;
      next.disabled = left > spare - 8;
      counter.hidden = !single;
      if (single) {
        const count = $$("li:not([hidden])", row).length;
        const value = Math.min(count, Math.round(left / step()) + 1) + " / " + count;
        if (counter.textContent !== value) counter.textContent = value;
      }
    };
    const go = way => {
      const each = step(), pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
      const per = Math.max(1, Math.floor((row.clientWidth - pad * 2 + (parseFloat(getComputedStyle(row).columnGap) || 16)) / each));
      row.scrollBy({ left: direction * way * each * per, behavior: calm.matches ? "auto" : "smooth" });
    };
    back.addEventListener("click", () => go(-1)); next.addEventListener("click", () => go(1));
    row.addEventListener("scroll", rail.sync, { passive: true });
  });
  addEventListener("resize", syncRails); addEventListener("load", syncRails); syncRails();

  /* ---------- Choosing a kind of experience, and a province ---------- */
  const cards = $(".hp-exp .hp-cards"), tabs = $$(".hp-tab");
  let chosen = false; // the visitor pressed a province since the last tab
  const items = cards ? $$("li", cards) : [];
  const number = () => items.filter((li) => !li.hidden).forEach((li, i) => li.style.setProperty("--i", Math.min(i, 6)));
  // The row keeps the height of its tallest card whichever kind is chosen, so nothing on the screen moves.
  const lockCards = () => { if (!cards || phone.matches) return; const off = items.filter((li) => li.hidden); cards.style.minHeight = ""; off.forEach((li) => { li.hidden = false; }); const h = cards.offsetHeight; off.forEach((li) => { li.hidden = true; }); cards.style.minHeight = h + "px"; };
  const replay = () => { cards.classList.add("is-wait"); void cards.offsetWidth; cards.classList.remove("is-wait"); };
  tabs.forEach((tab) => {
    const pick = () => {
      tabs.forEach((t) => t.setAttribute("aria-pressed", String(t === tab)));
      lockCards();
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
    const selected = $(".hp-prov:not([hidden]) .hp-row");
    if (selected && phone.matches) selected.scrollLeft = 0;
    syncRails();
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
      // With a mouse the photo opens from the tab; on a phone a crossfade, which the phone draws without repainting the photo.
      if (fine.matches) svBg[i].animate([{ clipPath: `circle(0px at ${at})` }, { clipPath: `circle(${Math.hypot(box.width, box.height)}px at ${at})` }], { duration: 520, easing: "cubic-bezier(.4,0,.2,1)" });
      else svBg[i].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out" });
      $$("a", $("#" + svTabs[i].getAttribute("aria-controls"))).forEach((a, n) => a.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 280, delay: 40 + n * 40, fill: "backwards", easing: "cubic-bezier(.2,.8,.2,1)" }));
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
    const s = { ul, way: Number(ul.dataset.way), speed: Number(ul.dataset.speed) || 0.045, at: 0, rest: 0, seen: false, loop: 0 };
    s.size = () => { const each = ul.children.length / Number(ul.dataset.times), gap = 16; s.loop = ul.children[each] ? ul.children[each].offsetLeft - ul.children[0].offsetLeft : ul.scrollWidth + gap; };
    s.size(); s.at = s.way < 0 ? s.loop : 0; ul.scrollLeft = s.at;
    const hold = (ms) => { s.rest = performance.now() + ms; };
    // A mouse resting on the row never stops it; a swipe, a drag or the keyboard does.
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
    if (now < s.rest) { s.at = s.ul.scrollLeft; return; }
    s.at += s.way * dt * s.speed * (phone.matches ? 0.65 : 1);
    if (s.at >= s.loop) s.at -= s.loop; else if (s.at < 0) s.at += s.loop;
    s.ul.scrollLeft = s.at;
  });

  /* ---------- Sections that arrive ---------- */
  // A section starts arriving as its first pixels enter the screen, so it is readable by the time it is in view.
  const arrive = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.remove("is-wait"); arrive.unobserve(e.target); } }), { threshold: 0, rootMargin: "0px 0px 8% 0px" });
  $$(".hp-reads li").forEach((li, i) => li.style.setProperty("--i", Math.min(i, 5)));
  if (moving()) [cards, ...$$("[data-reveal]")].forEach((el) => { if (el && el.getBoundingClientRect().top > innerHeight * 0.6) { el.classList.add("is-wait"); arrive.observe(el); } });

  /* ---------- Stages ---------- */
  const stage = (name) => { const el = $(`[data-stage="${name}"]`); return el && { el, pin: $(".hp-pin", el) }; };
  const A = stage("hero"), B = stage("ab"), C = stage("cd");
  let vw = 0, vh = 0, arch = null;
  // Without the ring the hero photographs lie in one row: it starts in its middle and runs off both sides alike.
  const centreRow = () => { const row = $(".hp-ring"); if (row && root.classList.contains("still-ring")) row.scrollLeft = 0; else if (row && !moving()) row.scrollLeft = ((row.scrollWidth - row.clientWidth) / 2) * (getComputedStyle(row).direction === "rtl" ? -1 : 1); };
  const measure = () => { vw = root.clientWidth; vh = B ? B.pin.clientHeight : innerHeight; if (items.some((li) => li.hidden)) lockCards(); else if (cards) cards.style.minHeight = ""; centreRow(); strips.forEach((s) => s.size()); shapes = null; arch = null; textBottom = null; ringW = 0; misted = null; jump = true; };
  // A link to a section lands where its stage shows it whole.
  const marks = [["experiences", B], ["places", B], ["services", C]].map(([id, stage]) => {
    const mark = document.getElementById(id);
    return { mark, stage, home: mark?.parentNode };
  });
  const positionMarks = () => marks.forEach(({ mark, stage, home }) => {
    if (!mark || !stage || !home) return;
    const parent = moving() ? stage.el : home;
    if (mark.parentNode !== parent) moving() ? parent.append(mark) : parent.prepend(mark);
  });
  positionMarks();
  // Movement is tied to the real scroll position in the same frame: nothing trails behind the finger or the wheel.
  let real = scrollY;
  const fine = matchMedia("(pointer: fine)");
  /** How far the stage has been scrolled, counted in screens. */
  const screens = (s) => (real - s.top) / vh;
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
  function runRing(now, dt, stillFrame = false) {
    const at = stillFrame ? 0 : screens(A);
    if (at > 1.3) return false; // the next section has covered it
    const flat = part(at, 0.03, 0.45), edge = vh * 1.2 - (stillFrame ? 0 : real - A.top), intro = stillFrame ? 1 : ease(clamp((now - born) / 1500)), small = vw < 760;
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
      // A province with no card in sight starts a short way out from its own place and fades in, so the screen is never
      // a few far-flung fragments: it fills while the map gathers.
      const near = !start.has(o.id), spread = Math.min(vw, vh) * 0.32;
      const from = start.get(o.id) || { x: end.x + Math.cos(angle) * spread, y: end.y + Math.sin(angle) * spread, w: base.width * 0.5, h: base.height * 0.5, img: null };
      const big = (Math.min(from.w, from.h) * 1.25) / Math.max(o.w, o.h);
      return { ...o, end, from, big, near, over: near ? { x: mix(from.x, end.x, 0.4), y: mix(from.y, end.y, 0.4) } : { x: mix(from.x, end.x, 0.3) + (from.x - vw / 2) * 0.12, y: mix(from.y, vh / 2, 0.45) + Math.sin(angle * 2) * vh * 0.16 } };
    });
  }
  function runMorph(m) {
    // A phone's screen is drawn at 1.5× at most: the shapes are moving photographs, and a 3× canvas the size of the
    // screen costs a phone far more than it shows.
    const dpr = Math.min(fine.matches ? 2 : 1.5, devicePixelRatio || 1), on = m > 0.002 && m < 0.998;
    if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) { canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr); }
    ink.setTransform(dpr, 0, 0, dpr, 0, 0); ink.clearRect(0, 0, vw, vh);
    if (!on) return;
    if (!shapes) plan();
    const become = part(m, 0, 0.4), gather = part(m, 0.2, 0.75), colour = part(m, 0.55, 0.85), fade = 1 - part(m, 0.85, 0.97), appear = part(m, 0, 0.3);
    for (const o of shapes) {
      ink.globalAlpha = o.near ? fade * appear : fade;
      const cx = mix(mix(o.from.x, o.over.x, become), o.end.x, gather), cy = mix(mix(o.from.y, o.over.y, become), o.end.y, gather);
      const s = o.big * Math.pow(o.end.s / o.big, gather);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      const pts = o.pts.map(([dx, dy, rx, ry]) => { const x = cx + mix(rx * o.from.w, dx * s, become), y = cy + mix(ry * o.from.h, dy * s, become); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); return [x, y]; });
      if (x1 < 0 || x0 > vw || y1 < 0 || y0 > vh) continue;
      ink.save(); ink.beginPath(); pts.forEach(([x, y], i) => (i ? ink.lineTo(x, y) : ink.moveTo(x, y))); ink.closePath(); ink.clip();
      const img = o.from.img?.complete && o.from.img.naturalWidth ? o.from.img : photos?.get(o.id);
      ink.fillStyle = "#f9644e"; ink.fillRect(x0, y0, x1 - x0, y1 - y0);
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
    if (at < -1.1 || at > 2.2) return;
    if (at > -1) load();
    // The cards stay still for the first third of a screen, the photos become the country over the next 0.85 screen,
    // and the finished map then stays until the visitor scrolls it away like any other section: it never fades out over
    // the services, and nothing has to finish before the page moves on.
    const m = clamp((at - 0.35) / 0.85);
    if (m !== lastMorph) {
      if (m > 0.002 !== lastMorph > 0.002) shapes = null;
      runMorph(m);
      exp.style.opacity = 1 - part(m, 0.002, 0.14); exp.classList.toggle("is-off", m > 0.05);
      const whole = part(m, 0.8, 0.95);
      for (const a of provinces.values()) a.style.opacity = whole;
      const ground = part(m, 0.25, 0.7); land.forEach((x) => { x.style.opacity = ground; });
      // The province menu and its trips arrive with the map, not after it.
      const list = part(m, 0.45, 0.8); side.style.opacity = list; side.style.transform = list < 1 ? `translateY(${(1 - list) * 24}px)` : "";
      map.classList.toggle("is-off", m < 0.6); if (pick?.open && m < 0.6) pick.open = false;
      lastMorph = m;
    }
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
    // 0 is the moment the services reach the top of the screen; from -1 to 0 they come up from below, after the map.
    const at = screens(C);
    if (at < -1.2 || at > 2.4) return;
    if (!arch) { tiles.forEach((el) => { el.style.transform = ""; }); const k = key.getBoundingClientRect(), p = C.pin.getBoundingClientRect(); keyBox = { left: k.left - p.left, top: k.top - p.top, width: k.width, height: k.height }; arch = tiles.map((el) => { const r = el.getBoundingClientRect(); return [k.left + k.width / 2 - r.left - r.width / 2, k.top + k.height / 2 - r.top - r.height / 2]; }); }
    // The photo clears while it comes up and the heading, tabs and links are readable by the time it stops.
    const clear = part(at, -0.8, -0.15), shut = part(at, 0.9, 1.35), inn = part(at, 1.0, 1.45);
    mist.style.opacity = 1 - clear; if (clear < 1) fog();
    svParts.forEach((el, i) => { const t = part(at, -0.5 + i * 0.03, -0.2 + i * 0.03) * (1 - part(at, 0.8, 0.95)); el.style.opacity = t; el.style.transform = t < 1 ? `translateY(${(1 - t) * 20}px)` : ""; });
    if (shut > 0) {
      // The whole photo is made smaller and cut to the tile's shape. Changing its size instead would draw it again every frame.
      const k = keyBox, w = mix(vw, k.width, shut), h = mix(vh, k.height, shut), s = Math.max(w / vw, h / vh), cutX = (vw * s - w) / 2, cutY = (vh * s - h) / 2;
      Object.assign(svBox.style, { transformOrigin: "0 0", transform: `translate(${k.left * shut - cutX}px,${k.top * shut - cutY}px) scale(${s})`, clipPath: `inset(${cutY / s}px ${cutX / s}px round ${(20 * Math.min(1, shut * 3)) / s}px)` });
    } else Object.assign(svBox.style, { transformOrigin: "", transform: clear < 1 ? `scale(${1 + (1 - clear) * 0.06})` : "", clipPath: "" });
    svBox.style.setProperty("--shade", 1 - shut); C.pin.style.setProperty("--skirt", 1 - clamp(shut * 4));
    sv.classList.toggle("is-off", shut > 0.1 || at < -0.35); feel.classList.toggle("is-off", inn < 0.5);
    tiles.forEach((el, i) => { el.style.transform = inn < 1 ? `translate(${arch[i][0] * (1 - inn)}px,${arch[i][1] * (1 - inn)}px) scale(${mix(0.4, 1, inn)})` : ""; el.style.opacity = clamp(inn * 2); });
    after.forEach((el, i) => { const t = part(at, 1.2 + i * 0.06, 1.45 + i * 0.06); el.style.opacity = t; el.style.transform = t < 1 ? `translateY(${(1 - t) * 20}px)` : ""; });
  }
  /* Keyboard focus inside a layer that is not on screen brings that layer up. */
  const reach = [[exp, B, 0], [map, B, 1.3], [sv, C, 0.1], [feel, C, 1.6]];
  document.addEventListener("focusin", (e) => { if (!moving() || !e.target.matches(":focus-visible")) return; for (const [layer, s, at] of reach) if (layer?.contains(e.target) && layer.classList.contains("is-off")) scrollTo({ top: scrollY + s.el.getBoundingClientRect().top + at * vh, behavior: "instant" }); });
  // Scrolling inside the pinned layers must never shift them.
  [B, C].forEach((s) => s?.pin.addEventListener("scroll", () => { s.pin.scrollTop = 0; s.pin.scrollLeft = 0; }));

  // The page stops where the visitor stops: nothing here scrolls it, except an explicit jump to a section.

  /* ---------- One clock, asleep when nothing moves ---------- */
  let frame = 0, last = 0, still = 0, jump = true;
  function tick(now) {
    frame = 0;
    if (reduced.matches || document.hidden) return;
    const dt = Math.min(50, now - (last || now)); last = now;
    // Phones animate only the visible partner and award rows.
    if (phone.matches) {
      runStrips(now, dt);
      wake();
      return;
    }
    // Read first, before anything is written, so the page is laid out once a frame.
    real = scrollY; for (const s of [A, B, C]) if (s) s.top = s.el.getBoundingClientRect().top + real;
    jump = false;
    let alive = strips.some((s) => s.seen);
    if (!calm.matches) runStrips(now, dt);
    if (moving()) { if (A) alive = runRing(now, dt) || alive; if (B) runB(); if (C) runC(); }
    if (alive && !document.hidden) wake(); else if (still-- > 0) wake(); else last = 0;
  }
  function wake() { if (!frame && !reduced.matches && !document.hidden && (!phone.matches || strips.some((s) => s.seen))) frame = requestAnimationFrame(tick); }
  const plain = () => { $$(".hp [style]").forEach((el) => { if (!el.style.getPropertyValue("--i")) el.removeAttribute("style"); }); $$(".hp .is-off, .hp .is-wait").forEach((el) => el.classList.remove("is-off", "is-wait")); };
  const redo = () => {
    setMotion();
    positionMarks();
    if (!moving()) plain();
    measure();
    lastMorph = -1;
    if (A && root.classList.contains("still-ring")) {
      // The plain page has no pinned stages. Size the same arc against the hero itself.
      vh = A.pin.clientHeight;
      runRing(performance.now(), 0, true);
    }
    still = 2;
    wake();
  };
  measure();
  if (moving() && svg) idle(warm);
  addEventListener("scroll", () => { still = 2; wake(); }, { passive: true });
  cards?.addEventListener("scroll", () => { shapes = null; }, { passive: true });
  let width = root.clientWidth;
  // A phone's address bar changes only the height; the layout is measured in small-viewport units, so ignore it.
  addEventListener("resize", () => { if (root.clientWidth !== width || matchMedia("(pointer: fine)").matches) { width = root.clientWidth; redo(); } });
  reduced.addEventListener("change", redo);
  phone.addEventListener("change", redo);
  short.addEventListener("change", redo);
  document.addEventListener("visibilitychange", wake);
  document.fonts?.ready.then(redo);
  redo();

  // With reduced motion switched on in the system, the still arc keeps turning on its own, slowly (Bass, 28 Dec):
  // the layout stays the same, and it holds still under the mouse, while anything in the hero has focus, and off screen.
  if (A) {
    let over = false, inView = true, from = 0, on = 0;
    A.pin.addEventListener("pointerenter", () => { over = true; });
    A.pin.addEventListener("pointerleave", () => { over = false; });
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; }).observe(A.pin);
    const drift = (now) => {
      on = 0;
      if (!root.classList.contains("still-ring")) { from = 0; return; }
      const dt = Math.min(50, now - (from || now)); from = now;
      if (!over && inView && !document.hidden && !A.pin.contains(document.activeElement)) runRing(now, dt * 0.6, true);
      on = requestAnimationFrame(drift);
    };
    const startDrift = () => { if (!on && root.classList.contains("still-ring")) on = requestAnimationFrame(drift); };
    for (const target of [reduced, phone, short]) target.addEventListener("change", startDrift);
    addEventListener("resize", startDrift);
    startDrift();
  }

  /* ---------- Search: a bar at the bottom that opens to the whole screen ---------- */
  const bar = $(".hp-dock-bar"), box = $("#hp-search");
  if (bar && box) {
    const behind = [$(".mast"), $("main > .hp"), $(".hp-dock"), $(".foot")];
    const quick = $(".hp-quick");
    const trigger = () => phone.matches && quick ? quick : bar;
    let wait = 0, back = null, armed = true; // armed again once the pointer has left the bar
    const open = () => {
      if (!box.hidden) return;
      trigger().setAttribute("aria-expanded", "true");
      clearTimeout(wait); back = scrollY; box.hidden = false; box.scrollTop = 0;
      document.body.classList.add("hp-searching"); behind.forEach((el) => { if (el) el.inert = true; });
      $("input[name=q]", box).focus({ preventScroll: true });
    };
    const close = () => { box.hidden = true; document.body.classList.remove("hp-searching"); bar.setAttribute("aria-expanded", "false"); quick?.setAttribute("aria-expanded", "false"); behind.forEach((el) => { if (el) el.inert = false; }); armed = false; trigger().focus({ preventScroll: true }); if (back !== null) scrollTo({ top: back, behavior: "instant" }); };
    document.body.append(box); // above the chat button and outside everything made inert
    bar.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && armed) wait = setTimeout(open, 260); });
    bar.addEventListener("pointerleave", () => { clearTimeout(wait); armed = true; });
    addEventListener("pointermove", (e) => { if (!armed && box.hidden && !bar.contains(e.target)) armed = true; }, { passive: true });
    for (const button of [bar, quick].filter(Boolean)) {
      button.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(); });
      button.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); open(); } });
    }
    $(".hp-search-close", box).addEventListener("click", close);
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.hidden && !$(".cal")) close(); });
  }
})();
