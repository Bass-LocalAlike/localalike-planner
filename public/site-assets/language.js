// Multilingual state (9 languages), device locale auto-detection, language picker, and mobile 3-bar hamburger drawer.
(() => {
  const url = new URL(location.href);
  const enabledAttr = document.body?.dataset?.enabledLangs || "th,en,ko,vi,ms,zh,ja,hi,ru,ar,bg,ca,cs,da,de,el,es,et,fi,fr,he,hr,hu,id,it,lt,lv,nl,no,pl,pt,ro,sk,sl,sr,sv,tr,uk";
  const enabled = enabledAttr.split(",").map((s) => s.trim()).filter(Boolean);
  const choice = (url.searchParams.get("lang") || "").trim().toLowerCase();
  const htmlLang = (document.documentElement.lang || "en").trim().toLowerCase();

  const detectDeviceLang = () => {
    const prefs = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language || "en"];
    for (const raw of prefs) {
      const primary = String(raw || "").toLowerCase().split("-")[0];
      const mapped = ({ nb: "no", nn: "no", iw: "he", in: "id" })[primary] || primary;
      if (enabled.includes(mapped)) return mapped;
    }
    return enabled.includes("en") ? "en" : enabled[0] || "en";
  };

  // The server sets the la_site_lang cookie (HttpOnly, so this script cannot read it); this script keeps its own copy.
  const saveLang = (code) => {
    let sent = "";
    try {
      sent = localStorage.getItem("la.site.lang.sent") || "";
      localStorage.setItem("la.site.lang", code);
    } catch {}
    if (sent === code) return;
    fetch("/api/site/lang?lang=" + encodeURIComponent(code), { method: "POST", credentials: "same-origin", keepalive: true })
      .then((r) => { if (r.ok) try { localStorage.setItem("la.site.lang.sent", code); } catch {} })
      .catch(() => {});
  };

  let lang = enabled.includes(htmlLang) ? htmlLang : "en";
  try {
    const saved = (localStorage.getItem("la.site.lang") || "").trim().toLowerCase();
    // A cookie written by an earlier version of this script is replaced once by the server's HttpOnly one.
    if (saved && localStorage.getItem("la.site.lang.sent") !== saved) saveLang(saved);
    if (choice && enabled.includes(choice)) {
      lang = choice;
      saveLang(lang);
    } else if (saved && enabled.includes(saved)) {
      lang = saved;
    } else {
      lang = detectDeviceLang();
      saveLang(lang);
    }
  } catch {}

  if (document.querySelector(".mast")) {
    if (lang !== htmlLang && !choice && enabled.includes(lang)) {
      url.searchParams.set("lang", lang);
      location.replace(url);
      return;
    }

    // Save preference immediately when user clicks any language link
    document.querySelectorAll("[data-lang-choice]").forEach((a) => {
      a.addEventListener("click", () => {
        const picked = a.getAttribute("data-lang-choice");
        if (picked && enabled.includes(picked)) saveLang(picked);
      });
    });

    // Close language picker dropdown on outside click or Escape
    const picker = document.querySelector(".lang-picker");
    if (picker) {
      document.addEventListener("click", (e) => {
        if (picker.open && !picker.contains(e.target)) picker.open = false;
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && picker.open) {
          picker.open = false;
          picker.querySelector("summary")?.focus();
        }
      });
    }

    // Mobile 3-line hamburger drawer
    const toggleBtn = document.querySelector(".menu-toggle");
    const drawer = document.getElementById("mobile-nav");
    const closeBtn = drawer?.querySelector(".mobile-close");
    if (toggleBtn && drawer) {
      const setOpen = (open) => {
        toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
        drawer.hidden = !open;
        document.body.classList.toggle("nav-open", open);
        if (!open) toggleBtn.focus();
      };
      toggleBtn.addEventListener("click", () => setOpen(drawer.hidden));
      closeBtn?.addEventListener("click", () => setOpen(false));
      drawer.addEventListener("click", (e) => {
        if (e.target.closest("a")) setOpen(false);
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !drawer.hidden) setOpen(false);
      });
      document.addEventListener("click", (e) => {
        if (!drawer.hidden && !drawer.contains(e.target) && !toggleBtn.contains(e.target)) {
          setOpen(false);
        }
      });
    }
  }

  // Keep active language across internal links (also called by site.js after partial swaps)
  const keep = (window.laKeepLanguage = () => {
    if (!lang || lang === "en") return;
    for (const a of document.links) {
      if (
        a.hasAttribute("data-lang-choice") ||
        a.origin !== location.origin ||
        a.hasAttribute("target") ||
        (a.getAttribute("href") || "").startsWith("#") ||
        a.search.includes("pdf")
      )
        continue;
      const u = new URL(a.href);
      if (!u.searchParams.has("lang")) {
        u.searchParams.set("lang", lang);
        a.href = u.href;
      }
    }
  });
  keep();
})();
