// The partner site's behaviour: pop-ups, copy buttons, example languages, address lists and lists that refresh themselves.
const thai = document.documentElement.lang === "th";

document.addEventListener("click", async (event) => {
  // Changing language keeps the place on the page.
  const lang = event.target.closest("a[data-lang]");
  if (lang) lang.href = lang.href.split("#")[0] + location.hash;
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.open) document.getElementById(button.dataset.open)?.showModal();
  if ("close" in button.dataset) button.closest("dialog")?.close();
  if (button.dataset.tab) return showLanguage(button.dataset.tab, true);
  if (!("copy" in button.dataset)) return;
  const label = button.textContent, code = button.closest(".code").querySelector("pre:not([hidden]) code");
  try {
    await navigator.clipboard.writeText(code.textContent);
    button.textContent = thai ? "คัดลอกแล้ว" : "Copied";
  } catch {
    getSelection().selectAllChildren(code);
    button.textContent = thai ? "เลือกแล้ว" : "Selected";
  }
  setTimeout(() => { button.textContent = label; }, 1800);
});
for (const dialog of document.querySelectorAll("dialog")) dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

// One choice of example language for every block, remembered on this device.
function showLanguage(name, save) {
  for (const block of document.querySelectorAll(".code")) {
    if (!block.querySelector(`[data-code="${name}"]`)) continue;
    for (const pre of block.querySelectorAll("pre")) pre.hidden = pre.dataset.code !== name;
    for (const tab of block.querySelectorAll("[data-tab]")) tab.setAttribute("aria-pressed", String(tab.dataset.tab === name));
  }
  if (save) try { localStorage.setItem("la-code", name); } catch { /* private mode */ }
}
try { const saved = localStorage.getItem("la-code"); if (/^(curl|node|python)$/.test(saved || "")) showLanguage(saved, false); } catch { /* private mode */ }

// The list of addresses shows only while a token is limited to some.
for (const kind of document.querySelectorAll("[data-allow-kind]")) {
  const list = kind.form.querySelector("[data-allow-list]"), area = list.querySelector("textarea");
  const show = () => { list.hidden = kind.value === "any"; area.required = kind.value !== "any"; area.placeholder = kind.value === "domain" ? "booking.example.com" : "203.0.113.10"; };
  kind.addEventListener("change", show);
  show();
}

// A form that only chooses what to show sends itself.
for (const form of document.querySelectorAll("form[data-auto]")) {
  form.querySelector("[data-auto-hide]").hidden = true;
  form.addEventListener("change", () => form.submit());
}

// History and a waiting payment refresh themselves while the page is in view and nothing is open.
const live = document.querySelector("[data-live]");
if (live) setInterval(async () => {
  if (document.hidden || document.querySelector("dialog[open]") || getSelection().toString()) return;
  try {
    const response = await fetch(location.href, { credentials: "same-origin", headers: { Accept: "text/html" } });
    if (!response.ok || response.redirected) return;
    const next = new DOMParser().parseFromString(await response.text(), "text/html").querySelector("[data-live]");
    if (next && next.innerHTML !== live.innerHTML) live.innerHTML = next.innerHTML;
    const note = document.querySelector("[data-live-note]");
    if (note) note.textContent = (thai ? "อัปเดตอัตโนมัติทุก 30 วินาที · ล่าสุด " : "Refreshes by itself every 30 seconds · last at ") + new Date().toLocaleTimeString(thai ? "th-TH" : "en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch { /* offline: the next round tries again */ }
}, 30000);
