// Copy buttons and the pop-up forms of the partner site.
document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.open) document.getElementById(button.dataset.open)?.showModal();
  if ("close" in button.dataset) button.closest("dialog")?.close();
  if (!("copy" in button.dataset)) return;
  const label = button.textContent, thai = document.documentElement.lang === "th", code = button.parentElement.querySelector("code");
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