// Live chat on the public site. Nothing is asked of the server until a visitor opens the chat;
// after that new messages are fetched every few seconds, and not at all while the tab is hidden.
(() => {
  const root = document.getElementById("chat");
  if (!root) return;
  const button = root.querySelector(".chat-open"), panel = root.querySelector(".chat-panel"), log = root.querySelector(".chat-log"),
    form = root.querySelector("form"), intro = root.querySelector(".chat-intro"), failed = root.querySelector(".chat-failed"),
    input = form.elements.text, send = form.querySelector("button");
  const saved = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  let last = 0, started = saved.get("la.chat") === "1", timer, busy = false, quiet = 0, nonce = "";
  const clock = new Intl.DateTimeFormat(document.documentElement.lang || "en", { hour: "2-digit", minute: "2-digit" });
  root.hidden = false;
  // Keep chat reachable without floating over card actions or the booking bar.
  const phone = matchMedia("(max-width: 760px), (pointer: coarse) and (max-width: 960px)");
  const menu = document.querySelector(".mast-right .menu-toggle");
  const positionChat = () => {
    if (phone.matches && menu) menu.before(button);
    else root.prepend(button);
  };
  positionChat();
  phone.addEventListener("change", positionChat);

  function show(reply) {
    started = reply.started;
    if (started) saved.set("la.chat", "1");
    intro.hidden = started;
    form.elements.name.required = !started;
    const fresh = reply.messages.filter((m) => m.id > last);
    for (const m of fresh) {
      const line = document.createElement("li"), text = document.createElement("p"), time = document.createElement("time");
      line.className = "chat-" + m.from;
      text.textContent = m.text;
      time.textContent = clock.format(m.at);
      line.append(text, time);
      log.append(line);
      last = m.id;
    }
    if (fresh.length) quiet = 0; else quiet++;
    if (fresh.length && !panel.hidden) log.scrollTop = log.scrollHeight;
    if (!panel.hidden) saved.set("la.chat.seen", String(last));
    const waiting = panel.hidden && reply.messages.length && reply.messages.at(-1).from === "staff" && last > Number(saved.get("la.chat.seen") || 0);
    if (waiting || !panel.hidden) button.classList.toggle("has-new", !!waiting);
  }
  async function check() {
    clearTimeout(timer);
    if (document.hidden) return;
    if (!busy) {
      try {
        const response = await fetch("/api/site/chat?after=" + last, { credentials: "same-origin" });
        if (response.ok && !busy) show(await response.json());
      } catch { /* asked again on the next turn */ }
    }
    next();
  }
  function next() {
    clearTimeout(timer);
    // Slower while the panel is closed or nothing has been said for a few minutes.
    if (started && !document.hidden) timer = setTimeout(check, panel.hidden ? 60000 : quiet > 40 ? 20000 : 5000);
  }
  function open(on) {
    panel.hidden = !on;
    button.setAttribute("aria-expanded", String(on));
    document.body.classList.toggle("chat-on", on);
    if (!on) { button.focus(); next(); return; }
    quiet = 0;
    button.classList.remove("has-new");
    log.scrollTop = log.scrollHeight;
    (started ? input : form.elements.name).focus({ preventScroll: true });
    check();
    if (!started && !form.elements.name.value) fetch("/api/site/requests?contact=1", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : {})).then((known) => {
      if (!form.elements.name.value && known.name) form.elements.name.value = known.name;
      if (!form.elements.contact.value && known.email) form.elements.contact.value = known.email;
    }).catch(() => {});
  }
  button.addEventListener("click", () => open(panel.hidden));
  root.querySelector(".chat-close").addEventListener("click", () => open(false));
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); open(false); } });
  document.addEventListener("click", (e) => { const ask = e.target.closest("[data-chat]"); if (ask) {
      e.preventDefault();
      const draft = ask.dataset.chatDraft;
      if (draft && !input.value.trim() && !busy) {
        input.value = draft;
        input.dispatchEvent(new Event("input"));
      }
      open(true);
    } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && started) check(); });

  input.addEventListener("input", () => { nonce = ""; input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight + 2, 120) + "px"; });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy || !input.value.trim()) return;
    busy = send.disabled = true;
    failed.hidden = true;
    // The same key is reused when a failed message is sent again, so it is never stored twice.
    nonce ||= crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
    try {
      const response = await fetch("/api/site/chat", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: input.value, nonce, name: form.elements.name.value, contact: form.elements.contact.value, lang: document.documentElement.lang, page: location.pathname, after: last }) });
      if (!response.ok) throw new Error();
      const reply = await response.json();
      input.value = ""; nonce = ""; input.style.height = "";
      show(reply);
    } catch { failed.hidden = false; }
    busy = send.disabled = false;
    input.focus({ preventScroll: true });
    next();
  });
  if (started) check();
})();
