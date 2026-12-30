// Public site behaviour: filters that keep the page still, a date picker in the site's language,
// and saved contact details filled into booking forms. Every page also works without this file.
(() => {
  const lang = document.documentElement.lang || "en", thai = lang === "th";
  const WORDS = {
    ko: ["예: ", "날짜 선택", "이전 달", "다음 달", "날짜 지우기"],
    vi: ["vd: ", "Chọn ngày", "Tháng trước", "Tháng sau", "Xóa ngày"],
    ms: ["cth. ", "Pilih tarikh", "Bulan sebelumnya", "Bulan seterusnya", "Padam tarikh"],
    zh: ["例如 ", "选择日期", "上个月", "下个月", "清除日期"],
    ja: ["例: ", "日付を選ぶ", "前の月", "次の月", "日付を消す"],
    hi: ["जैसे ", "तारीख चुनें", "पिछला महीना", "अगला महीना", "तारीख हटाएँ"],
    ru: ["напр. ", "Выберите дату", "Предыдущий месяц", "Следующий месяц", "Очистить дату"],
    ar: ["مثال: ", "اختر تاريخًا", "الشهر السابق", "الشهر التالي", "مسح التاريخ"],
    bg: ["напр. ", "Изберете дата", "Предишен месец", "Следващ месец", "Изчистване на датата"],
    ca: ["p. ex. ", "Tria una data", "Mes anterior", "Mes següent", "Esborra la data"],
    cs: ["např. ", "Vyberte datum", "Předchozí měsíc", "Další měsíc", "Smazat datum"],
    da: ["fx. ", "Vælg en dato", "Forrige måned", "Næste måned", "Ryd dato"],
    de: ["z. B. ", "Datum wählen", "Vorheriger Monat", "Nächster Monat", "Datum löschen"],
    el: ["π.χ. ", "Επιλέξτε ημερομηνία", "Προηγούμενος μήνας", "Επόμενος μήνας", "Εκκαθάριση ημερομηνίας"],
    es: ["p. ej. ", "Elige una fecha", "Mes anterior", "Mes siguiente", "Borrar fecha"],
    et: ["nt ", "Valige kuupäev", "Eelmine kuu", "Järgmine kuu", "Tühjenda kuupäev"],
    fi: ["esim. ", "Valitse päivämäärä", "Edellinen kuukausi", "Seuraava kuukausi", "Tyhjennä päivämäärä"],
    fr: ["p. ex. ", "Choisir une date", "Mois précédent", "Mois suivant", "Effacer la date"],
    he: ["לדוגמה: ", "בחרו תאריך", "החודש הקודם", "החודש הבא", "ניקוי התאריך"],
    hr: ["npr. ", "Odaberite datum", "Prethodni mjesec", "Sljedeći mjesec", "Očisti datum"],
    hu: ["pl. ", "Válasszon dátumot", "Előző hónap", "Következő hónap", "Dátum törlése"],
    id: ["mis. ", "Pilih tanggal", "Bulan sebelumnya", "Bulan berikutnya", "Hapus tanggal"],
    it: ["es. ", "Scegli una data", "Mese precedente", "Mese successivo", "Cancella la data"],
    lt: ["pvz. ", "Pasirinkite datą", "Ankstesnis mėnuo", "Kitas mėnuo", "Išvalyti datą"],
    lv: ["piem. ", "Izvēlieties datumu", "Iepriekšējais mēnesis", "Nākamais mēnesis", "Notīrīt datumu"],
    nl: ["bijv. ", "Kies een datum", "Vorige maand", "Volgende maand", "Datum wissen"],
    no: ["f.eks. ", "Velg en dato", "Forrige måned", "Neste måned", "Fjern dato"],
    pl: ["np. ", "Wybierz datę", "Poprzedni miesiąc", "Następny miesiąc", "Wyczyść datę"],
    pt: ["ex.: ", "Escolha uma data", "Mês anterior", "Próximo mês", "Limpar data"],
    ro: ["ex. ", "Alegeți o dată", "Luna precedentă", "Luna următoare", "Ștergeți data"],
    sk: ["napr. ", "Vyberte dátum", "Predchádzajúci mesiac", "Nasledujúci mesiac", "Zrušiť dátum"],
    sl: ["npr. ", "Izberite datum", "Prejšnji mesec", "Naslednji mesec", "Počisti datum"],
    sr: ["нпр. ", "Изаберите датум", "Претходни месец", "Следећи месец", "Обриши датум"],
    sv: ["t.ex. ", "Välj ett datum", "Föregående månad", "Nästa månad", "Rensa datum"],
    tr: ["ör. ", "Tarih seçin", "Önceki ay", "Sonraki ay", "Tarihi temizle"],
    uk: ["напр. ", "Оберіть дату", "Попередній місяць", "Наступний місяць", "Очистити дату"],
  };
  const ENGLISH = ["e.g. ", "Choose a date", "Previous month", "Next month", "Clear date"];
  const say = (en, th) => (thai ? th : WORDS[lang]?.[ENGLISH.indexOf(en)] ?? en);

  /* ---------- Dates in the language chosen on the site, not the browser's ---------- */
  const locale = thai ? "th-TH-u-ca-buddhist" : WORDS[lang] ? lang : "en-GB";
  const format = (options) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
  const asDate = (iso) => new Date(iso + "T00:00:00Z"), asIso = (date) => date.toISOString().slice(0, 10);
  const short = (iso) => WORDS[lang] ? format({ dateStyle: "medium" }).format(asDate(iso)) : `${format({ day: "numeric" }).format(asDate(iso))} ${format({ month: "short" }).format(asDate(iso))} ${year(asDate(iso))}`;
  const year = (date) => date.getUTCFullYear() + (thai ? 543 : 0);
  const shift = (iso, days) => { const d = asDate(iso); d.setUTCDate(d.getUTCDate() + days); return asIso(d); };
  let close = () => {};

  function enhance(native) {
    if (native.dataset.ready) return;
    const shown = document.createElement("input"), min = native.min || "1900-01-01", max = native.max || "2099-12-31";
    const today = asIso(new Date(Date.now() + 7 * 3600_000)), first = min > today ? min : today;
    native.dataset.ready = "1";
    shown.type = "text"; shown.inputMode = "none"; shown.autocomplete = "off"; shown.className = "date-shown";
    shown.required = native.required;
    shown.setAttribute("aria-expanded", "false");
    for (const attr of ["aria-label", "aria-labelledby", "aria-describedby"]) {
      if (native.hasAttribute(attr)) shown.setAttribute(attr, native.getAttribute(attr));
    }
    shown.placeholder = say("e.g. ", "เช่น ") + short(shift(first, 7));
    shown.setAttribute("aria-haspopup", "dialog");
    const show = () => { shown.value = native.value ? short(native.value) : ""; };
    show();
    shown.addEventListener("beforeinput", (e) => { e.preventDefault(); if (e.inputType.startsWith("delete") && !shown.required) pick(""); });
    native.before(shown);
    native.type = "hidden";
    const pick = (iso) => { native.value = iso; show(); native.dispatchEvent(new Event("change", { bubbles: true })); };
    const open = () => {
      close();
      let at = native.value || first;
      const box = document.createElement("div");
      box.className = "cal"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", say("Choose a date", "เลือกวันที่"));
      const place = () => {
        const r = shown.getBoundingClientRect(), h = box.offsetHeight, w = box.offsetWidth;
        box.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
        box.style.top = (r.bottom + h + 14 > innerHeight && r.top > h + 14 ? r.top - h - 6 : Math.min(r.bottom + 6, Math.max(8, innerHeight - h - 8))) + "px";
      };
      const draw = (focus) => {
        const month = at.slice(0, 7), start = asDate(month + "-01"), lead = start.getUTCDay(), days = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
        const cells = Array.from({ length: days }, (_, i) => {
          const iso = month + "-" + String(i + 1).padStart(2, "0"), off = iso < min || iso > max;
          return `<button type="button" data-day="${iso}"${off ? " disabled" : ""}${iso === native.value ? ' aria-pressed="true"' : ""}${iso === today ? ' aria-current="date"' : ""} tabindex="${iso === at ? 0 : -1}" aria-label="${format({ dateStyle: "full" }).format(asDate(iso))}">${i + 1}</button>`;
        }).join("");
        const week = Array.from({ length: 7 }, (_, i) => `<span aria-hidden="true">${WORDS[lang] ? format({ weekday: "narrow" }).format(new Date(Date.UTC(2023, 0, 1 + i))) : format({ weekday: thai ? "narrow" : "short" }).format(new Date(Date.UTC(2023, 0, 1 + i))).slice(0, 2)}</span>`).join("");
        const arrow = (d) => `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
        box.innerHTML = `<div class="cal-head"><button type="button" data-step="-1"${month <= min.slice(0, 7) ? " disabled" : ""} aria-label="${say("Previous month", "เดือนก่อนหน้า")}">${arrow("m15 5-7 7 7 7")}</button><b aria-live="polite">${WORDS[lang] ? format({ month: "long", year: "numeric" }).format(start) : `${format({ month: "long" }).format(start)} ${year(start)}`}</b><button type="button" data-step="1"${month >= max.slice(0, 7) ? " disabled" : ""} aria-label="${say("Next month", "เดือนถัดไป")}">${arrow("m9 5 7 7-7 7")}</button></div><div class="cal-week">${week}</div><div class="cal-days">${lead ? `<span class="cal-lead-${lead}"></span>` : ""}${cells}</div>${native.value && !shown.required ? `<button type="button" class="cal-clear" data-clear>${say("Clear date", "ล้างวันที่")}</button>` : ""}`;
        place();
        if (focus) box.querySelector(`[data-day="${at}"]`)?.focus({ preventScroll: true });
      };
      const limit = (iso) => (iso < min ? min : iso > max ? max : iso);
      const step = (n) => { const d = asDate(at.slice(0, 7) + "-01"); d.setUTCMonth(d.getUTCMonth() + n); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); at = limit(asIso(d).slice(0, 8) + String(Math.min(Number(at.slice(8)), last)).padStart(2, "0")); };
      box.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        e.stopPropagation();
        if (b.dataset.step) { step(Number(b.dataset.step)); draw(); box.querySelector(`[data-step="${b.dataset.step}"]`)?.focus({ preventScroll: true }); return; }
        pick(b.dataset.day || "");
        close(); shown.focus({ preventScroll: true });
      });
      box.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.stopPropagation(); close(); shown.focus({ preventScroll: true }); return; }
        const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (move && e.target.dataset.day) { e.preventDefault(); at = limit(shift(at, move)); draw(true); }
        else if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); step(e.key === "PageUp" ? -1 : 1); draw(true); }
      });
      const outside = (e) => { if (!box.contains(e.target) && e.target !== shown) close(); };
      const leave = () => setTimeout(() => { if (box.isConnected && document.activeElement !== document.body && !box.contains(document.activeElement) && document.activeElement !== shown) close(); });
      document.body.append(box);
      draw();
      document.addEventListener("pointerdown", outside, true);
      document.addEventListener("focusin", leave);
      addEventListener("scroll", place, { passive: true, capture: true });
      addEventListener("resize", place);
      shown.setAttribute("aria-expanded", "true");
      close = () => {
        box.remove(); shown.setAttribute("aria-expanded", "false"); close = () => {};
        document.removeEventListener("pointerdown", outside, true); document.removeEventListener("focusin", leave);
        removeEventListener("scroll", place, { capture: true }); removeEventListener("resize", place);
      };
      return () => draw(true);
    };
    shown.addEventListener("click", () => { if (shown.getAttribute("aria-expanded") !== "true") open(); });
    shown.addEventListener("keydown", (e) => {
      if (["Enter", " ", "ArrowDown"].includes(e.key)) { e.preventDefault(); open()(); }
      else if (e.key === "Escape" && shown.getAttribute("aria-expanded") === "true") { e.stopPropagation(); close(); }
    });
  }
  const dates = (root) => root.querySelectorAll('input[type="date"]:not([data-native])').forEach(enhance);
  dates(document);

  /* ---------- Filters, map provinces and page links change the list without moving the page ---------- */
  let request;
  async function visit(url, { push = true, toList = false } = {}) {
    const live = document.getElementById("live");
    request?.abort();
    const mine = (request = new AbortController());
    live.setAttribute("aria-busy", "true");
    try {
      const response = await fetch(url, { signal: mine.signal }), next = new DOMParser().parseFromString(await response.text(), "text/html"), fresh = next.getElementById("live");
      if (!response.ok || !fresh) throw new Error("unexpected page");
      const picked = [...live.querySelectorAll(".prov-pick")].indexOf(menuOf(document.activeElement)), focused = document.activeElement?.getAttribute?.("href"), y = scrollY;
      close();
      live.innerHTML = fresh.innerHTML;
      if (push) history.pushState({ live: true }, "", url);
      document.querySelectorAll("a[data-lang-choice]").forEach((a) => {
        const other = next.querySelector(`a[data-lang-choice="${a.dataset.langChoice}"]`);
        if (other) a.setAttribute("href", other.getAttribute("href"));
      });
      window.laKeepLanguage?.();
      dates(live);
      scrollTo({ top: y, behavior: "instant" });
      const list = document.getElementById("list");
      if (toList && list) list.scrollIntoView({ behavior: "instant", block: "start" });
      if (picked >= 0) live.querySelectorAll(".prov-pick > summary")[picked]?.focus({ preventScroll: true });
      else if (focused) [...live.querySelectorAll("a[href]")].find((a) => a.getAttribute("href") === focused)?.focus({ preventScroll: true });
    } catch (error) {
      if (error.name === "AbortError") return;
      location.assign(url); // fall back to an ordinary page load
    } finally {
      if (request === mine) live.removeAttribute("aria-busy");
    }
  }
  if (document.getElementById("live")) {
    const here = location.pathname;
    const phone = matchMedia("(max-width: 760px), (pointer: coarse) and (max-width: 960px)");
    const search = document.querySelector("#live.trip-search");
    if (search) {
      search.classList.add("compact-ready");
      search.addEventListener("click", e => {
        const toggle = e.target.closest(".phone-filter");
        if (!toggle) return;
        toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
      });
      search.addEventListener("keydown", e => {
        const toggle = search.querySelector(".phone-filter");
        if (e.key !== "Escape" || !phone.matches || toggle?.getAttribute("aria-expanded") !== "true") return;
        if (search.querySelector('.date-shown[aria-expanded="true"]')) return;
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      });
      search.addEventListener("invalid", () => search.querySelector(".phone-filter")?.setAttribute("aria-expanded", "true"), true);
    }
    document.addEventListener("click", (e) => {
      const a = e.target.closest("#live a[href]");
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const url = new URL(a.getAttribute("href"), location.href);
      if (url.origin !== location.origin || url.pathname !== here) return;
      e.preventDefault();
      if (search && phone.matches && a.closest(".activity-chips")) {
        const values = new FormData(search.querySelector("form.finder"));
        for (const [key, value] of values) if (key !== "q" && value) url.searchParams.set(key, value);
      }
      const toList = !!a.closest(".pages") || (a.hasAttribute("data-keep") && matchMedia("(max-width: 1080px)").matches);
      url.hash = "";
      visit(url.href, { toList });
    });
    document.addEventListener("submit", (e) => {
      const form = e.target.closest("#live form.finder");
      if (!form) return;
      e.preventDefault();
      const url = new URL(form.action);
      for (const [name, value] of new FormData(form)) if (value) url.searchParams.set(name, value);
      if (search && phone.matches) document.activeElement?.blur();
      visit(url.href, { toList: !!search && phone.matches });
    });
    // A changed list choice applies at once; typed words wait for the button or Enter.
    document.addEventListener("change", (e) => { if (!(search && phone.matches) && e.target.matches("#live .finder select, #live .finder input[type=hidden][name=date]")) e.target.form.requestSubmit(); });
    addEventListener("popstate", () => { if (location.pathname === here) visit(location.href, { push: false }); });
  }

  /* ---------- Province menu: type to find one, arrow keys, closes outside ---------- */
  const menuOf = (el) => el?.closest?.(".prov-pick"), provinceLinks = (menu) => [...menu.querySelectorAll("[data-pick]")], listed = (menu) => provinceLinks(menu).filter((a) => !a.parentNode.hidden);
  const narrow = (menu) => {
    if (!menu.querySelector("input")) return; // a short list has no search
    const q = menu.querySelector("input").value.trim().toLowerCase();
    provinceLinks(menu).forEach((a) => { a.parentNode.hidden = !!q && !a.dataset.words.includes(q) && !a.querySelector("span").textContent.toLowerCase().includes(q); });
    menu.querySelector("p").hidden = listed(menu).length > 0;
  };
  document.addEventListener("input", (e) => { const menu = menuOf(e.target); if (menu) narrow(menu); });
  document.addEventListener("toggle", (e) => {
    const menu = e.target;
    if (!menu.matches?.(".prov-pick")) return;
    const field = menu.querySelector("input");
    if (!menu.open) { if (field) field.value = ""; narrow(menu); return; }
    menu.querySelector("ul").scrollTop = 0;
    // On a phone the list comes first; the keyboard waits until the field is tapped.
    if (matchMedia("(pointer: fine)").matches) field?.focus({ preventScroll: true });
  }, true);
  document.addEventListener("keydown", (e) => {
    const menu = menuOf(e.target);
    if (!menu?.open) return;
    const list = listed(menu), at = list.indexOf(document.activeElement), field = menu.querySelector("input");
    if (e.key === "Escape") { e.preventDefault(); menu.open = false; menu.querySelector("summary").focus({ preventScroll: true }); }
    else if (e.key === "Enter" && field && e.target === field) { e.preventDefault(); list[0]?.click(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); (e.key === "ArrowDown" ? list[Math.min(at + 1, list.length - 1)] : at > 0 ? list[at - 1] : field || menu.querySelector("summary"))?.focus(); }
  });
  document.addEventListener("pointerdown", (e) => document.querySelectorAll(".prov-pick[open]").forEach((menu) => { if (!menu.contains(e.target)) menu.open = false; }));

  /* ---------- Map: the name of the province under the pointer, or reached with the keyboard ---------- */
  const nameProvince = (a) => {
    const art = a.closest(".map-art"), tip = art.querySelector(".map-tip") || art.appendChild(Object.assign(document.createElement("div"), { className: "map-tip" }));
    const [name, ...rest] = a.getAttribute("aria-label").split(" · "), count = document.createElement("span");
    count.textContent = rest.join(" · "); tip.replaceChildren(name, count); tip.hidden = false;
    const box = art.getBoundingClientRect(), land = a.getBoundingClientRect(), half = tip.offsetWidth / 2, above = land.top - tip.offsetHeight - 8 > Math.max(72, box.top - 4);
    const middle = Math.min(Math.max(land.left + land.width / 2, half + 8), document.documentElement.clientWidth - half - 8);
    tip.style.left = middle - half - box.left + "px";
    tip.style.top = (above ? land.top - tip.offsetHeight - 8 : land.bottom + 8) - box.top + "px";
  };
  const unname = () => document.querySelectorAll(".map-tip").forEach((tip) => { tip.hidden = true; });
  const provinceAt = (e) => e.target.closest?.(".map-art a.prov");
  document.addEventListener("pointerover", (e) => { if (e.pointerType !== "mouse") return; const a = provinceAt(e); if (a) nameProvince(a); else unname(); });
  document.addEventListener("focusin", (e) => { const a = provinceAt(e); if (a?.matches(":focus-visible")) nameProvince(a); else unname(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") unname(); });

  /* ---------- Fill in saved contact details ---------- */
  let details;
  const fill = async (form) => {
    if (form.dataset.filled) return;
    form.dataset.filled = "1";
    details ??= fetch("/api/site/requests?contact=1", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : {}), () => ({}));
    const known = await details;
    for (const name of ["name", "email", "phone"]) { const input = form.elements[name]; if (input && !input.value && known[name]) input.value = known[name]; }
  };
  const booking = document.querySelector('form#book[action^="/api/site/"]');
  if (booking) fill(booking);
  document.querySelectorAll("details.brief").forEach((d) => d.addEventListener("toggle", () => { const form = d.open && d.querySelector("form"); if (form) fill(form); }));
})();

/* ---------- Cookie notice: shown until it is confirmed in this browser ---------- */
(() => {
  const note = document.getElementById("cookie-note"), KEY = "la.cookies";
  if (!note) return;
  try { if (localStorage.getItem(KEY)) return; } catch { /* storage is blocked: ask on each page */ }
  const root = document.documentElement, size = () => root.style.setProperty("--cookie-h", note.offsetHeight + "px");
  note.hidden = false;
  document.body.classList.add("cookie-on");
  size();
  addEventListener("resize", size);
  note.querySelector("button").addEventListener("click", () => {
    try { localStorage.setItem(KEY, new Date().toISOString()); } catch { /* as above */ }
    removeEventListener("resize", size);
    note.hidden = true;
    document.body.classList.remove("cookie-on");
  });
})();

// The header leaves while the page is read downwards and is back on the first move up.
(() => {
  const root = document.documentElement, mast = document.querySelector(".mast");
  if (!mast) return;
  let last = Math.max(0, scrollY);
  const read = () => {
    const y = Math.max(0, scrollY), busy = document.body.classList.contains("nav-open") || mast.querySelector(".lang-picker[open]");
    root.classList.toggle("scrolled", y > 24);
    if (y < last || y < mast.offsetHeight || busy) root.classList.remove("mast-away");
    else if (y > last + 2) root.classList.add("mast-away");
    last = y;
  };
  addEventListener("scroll", read, { passive: true });
  mast.addEventListener("focusin", () => root.classList.remove("mast-away"));
  read();
})();

// Main menu dropdowns: hover and keyboard focus open them in CSS; this adds touch, Escape and the open state for screen readers.
(() => {
  const items = [...document.querySelectorAll("[data-mega]")];
  if (!items.length) return;
  const touch = matchMedia("(hover: none)");
  const set = (item, open) => {
    item.classList.toggle("is-open", open);
    item.classList.toggle("is-closed", !open && item.contains(document.activeElement));
    item.querySelector(".mega-top, [data-mega-top]")?.setAttribute("aria-expanded", String(open));
  };
  const closeAll = (except) => items.forEach((item) => item !== except && set(item, false));
  for (const item of items) {
    const top = item.querySelector(".mega-top, [data-mega-top]");
    // An open list of a form field (travel dates) is drawn by the browser above everything: close it so it does not cover the menu.
    const shut = () => { const at = document.activeElement; if (at && at.tagName === "SELECT" && !item.contains(at)) at.blur(); };
    item.addEventListener("mouseenter", () => { if (!touch.matches) { shut(); closeAll(item); item.classList.remove("is-closed"); top.setAttribute("aria-expanded", "true"); } });
    item.addEventListener("mouseleave", () => { if (!touch.matches) set(item, false); });
    item.addEventListener("focusin", () => { closeAll(item); item.classList.remove("is-closed"); top.setAttribute("aria-expanded", "true"); });
    item.addEventListener("focusout", (event) => { if (!item.contains(event.relatedTarget)) set(item, false); });
    // On a touch screen the first tap opens the menu; a second tap follows the link.
    top.addEventListener("click", (event) => {
      if (!touch.matches) return;
      if (!item.classList.contains("is-open")) { event.preventDefault(); closeAll(item); set(item, true); }
    });
  }
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const open = items.find((item) => item.contains(document.activeElement) || item.classList.contains("is-open"));
    if (open) { set(open, false); open.classList.add("is-closed"); open.querySelector(".mega-top, [data-mega-top]")?.focus(); }
  });
  document.addEventListener("click", (event) => { if (!event.target.closest("[data-mega]")) closeAll(); });
})();
// The published catalog supplies the cards. Only trip slugs stay in this browser.
(() => {
  const nav = document.querySelector(".phone-tabs");
  if (!nav) return;
  const mobile = matchMedia("(max-width: 760px), (pointer: coarse) and (max-width: 960px)");
  const sections = [...document.querySelectorAll(".foot-col")].map((section, i) => {
    const heading = section.querySelector("h2"), links = section.querySelector("ul");
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.textContent = heading.textContent;
    links.id = "foot-links-" + i;
    trigger.setAttribute("aria-controls", links.id);
    const expand = open => {
      links.hidden = !open;
      trigger.setAttribute("aria-expanded", String(open));
    };
    trigger.addEventListener("click", () => expand(links.hidden));
    return () => {
      heading.replaceChildren(mobile.matches ? trigger : trigger.textContent);
      expand(!mobile.matches);
    };
  });
  const adjust = () => sections.forEach(update => update());
  adjust();
  mobile.addEventListener("change", adjust);
  const key = "localalike.savedTrips.v1";
  const message = document.querySelector(".save-message");
  const thai = document.documentElement.lang === "th";
  const read = () => new Set(JSON.parse(localStorage.getItem(key) || "[]"));
  function sync() {
    const url = new URL(location.href);
    const path = url.pathname.replace(/\/$/, "");
    const current = document.querySelector(".saved-trips") ? "heart"
      : path.endsWith("/my-trips") && ["upcoming", "booking", "history"].includes(url.searchParams.get("view")) ? "bag"
      : path.includes("/my-trips") ? "user"
      : document.querySelector(".hp") || !path ? "home"
      : /\/(trips|map|attractions)(\/|$)/.test(path) ? "compass" : "";
    for (const tab of nav.querySelectorAll("a")) {
      if (tab.dataset.tabIcon === current) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }
    let saved;
    try { saved = read(); } catch { return; }
    for (const button of document.querySelectorAll("[data-save]")) {
      button.setAttribute("aria-pressed", String(saved.has(button.dataset.save)));
    }
  }
  let timer;
  document.addEventListener("click", e => {
    const button = e.target.closest("[data-save]");
    if (!button) return;
    try {
      const saved = read(), slug = button.dataset.save;
      const removing = saved.delete(slug);
      if (!removing) saved.add(slug);
      localStorage.setItem(key, JSON.stringify([...saved]));
      sync();
      message.textContent = removing ? (thai ? "นำออกแล้ว" : "Removed from Saved") : (thai ? "บันทึกในอุปกรณ์นี้แล้ว" : "Saved on this device");
    } catch {
      message.textContent = thai ? "ไม่สามารถบันทึกได้" : "Could not save in this browser";
    }
    clearTimeout(timer);
    timer = setTimeout(() => { message.textContent = ""; }, 1900);
  });
  window.addEventListener("storage", sync);
  window.addEventListener("pageshow", sync);
  const live = document.getElementById("live");
  if (live) new MutationObserver(sync).observe(live, { childList: true });
  sync();
})();

// Time left to pay for a booking: counts down each second. At zero it says so, then the page loads again to show the booking's new state.
(() => {
  const clocks = [...document.querySelectorAll("[data-pay-left]")].map((el) => ({ el, end: Date.now() + Number(el.dataset.payLeft) * 1000, live: Number(el.dataset.payLeft) > 0 }));
  if (!clocks.some((c) => c.live)) return;
  const tick = () => {
    for (const c of clocks) {
      if (!c.live) continue;
      const left = Math.max(0, Math.round((c.end - Date.now()) / 1000)), time = c.el.querySelector("b");
      if (left && time) time.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
      else if (!left) { c.live = false; c.el.textContent = c.el.dataset.over; setTimeout(() => location.reload(), 60000); }
    }
  };
  tick();
  setInterval(tick, 1000);
})();

// Native modal keeps keyboard focus inside the photograph viewer.
(() => {
  const story = document.querySelector('.jr-story');
  if (!story || !window.HTMLDialogElement) return;
  const th = document.documentElement.lang.startsWith('th');
  const viewer = document.createElement('dialog');
  viewer.className = 'jr-view';
  viewer.setAttribute('aria-labelledby','jr-title');
  viewer.setAttribute('aria-describedby','jr-caption');
  viewer.innerHTML = `<button class="jr-close" type="button" aria-label="${th?'ปิด':'Close'}">×</button>
    <section><img alt=""><aside aria-live="polite"><span></span><h2 id="jr-title"></h2><p id="jr-caption"></p>
    <div><button type="button" aria-label="${th?'ภาพก่อนหน้า':'Previous photo'}">←</button>
    <button type="button" aria-label="${th?'ภาพถัดไป':'Next photo'}">→</button></div></aside></section>`;
  document.body.append(viewer);
  let heading = story.querySelector('h1').textContent, current = 0;
  const photos = [];
  story.querySelectorAll('h2,h3,h4,.jr-lead img,.photo img,.photo-grid img').forEach(node => {
    if (node.tagName !== 'IMG') { heading = node.textContent; return; }
    if (node.closest('a,button')) return;
    const figure = node.closest('figure');
    const after = figure?.nextElementSibling;
    const context = after?.matches('[id^="chapter-"]') ? after.textContent : heading;
    const title = node.dataset.photoTitle || context;
    const caption = node.dataset.description || figure?.querySelector('figcaption')?.textContent || node.alt.trim() || context;
    const index = photos.push({node,title,caption}) - 1;
    node.tabIndex = 0;
    node.setAttribute('role','button');
    node.setAttribute('aria-label',(th?'ขยายภาพ ':'Enlarge photo ') + caption);
    node.onclick = () => { show(index); viewer.showModal(); };
    node.onkeydown = e => { if (['Enter',' '].includes(e.key)) {e.preventDefault(); node.click();} };
  });
  function show(index) {
    current = (index + photos.length) % photos.length;
    const {node,title,caption} = photos[current], img = viewer.querySelector('img');
    img.src = node.src;
    img.alt = node.alt;
    viewer.querySelector('h2').textContent = title;
    viewer.querySelector('p').textContent = caption;
    viewer.querySelector('span').textContent = (current+1)+' / '+photos.length;
  }
  const [close,previous,next] = viewer.querySelectorAll('button');
  previous.hidden = next.hidden = photos.length < 2;
  previous.onclick = () => show(current-1);
  next.onclick = () => show(current+1);
  close.onclick = () => viewer.close();
  viewer.onkeydown = e => {
    if (e.key === 'ArrowLeft') show(current-1);
    if (e.key === 'ArrowRight') show(current+1);
  };
})();

// Keep each Journal chapter address usable even when scripting is disabled.
(() => {
  const rail = document.querySelector('.jr-index');
  if (!rail) return;
  const drawer = rail.querySelector('details');
  const summary = drawer.querySelector('summary');
  const small = matchMedia('(max-width:900px)');
  const links = [...rail.querySelectorAll('a[href^="#chapter-"]')];
  const targets = links.map(a => document.getElementById(a.hash.slice(1)));
  function layout() {
    drawer.open = !small.matches;
    summary.tabIndex = small.matches ? 0 : -1;
    summary.ariaDisabled = String(!small.matches);
    rail.scrollTop = 0;
  }
  layout();
  small.addEventListener('change', layout);
  summary.addEventListener('click', e => { if (!small.matches) e.preventDefault(); });
  links.forEach(a => a.addEventListener('click', () => {
    if (small.matches) drawer.open = false;
  }));
  let current = -1, pending = false;
  function track() {
    pending = false;
    const line = Math.max(175, innerHeight * .27);
    let active = 0;
    targets.forEach((el,i) => { if (el && el.getBoundingClientRect().top <= line) active = i; });
    if (current === active) return;
    links[current]?.removeAttribute('aria-current');
    current = active;
    const link = links[current];
    link.setAttribute('aria-current','location');
    if (!small.matches) {
      const diff = link.getBoundingClientRect().top - rail.getBoundingClientRect().top;
      if (diff < 0 || diff + link.offsetHeight > rail.clientHeight)
        rail.scrollTop += diff - rail.clientHeight / 2;
    }
  }
  function schedule() {
    if (!pending) {pending = true; requestAnimationFrame(track);}
  }
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule);
  addEventListener('load',schedule);
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(rail.nextElementSibling);
  track();
})();
