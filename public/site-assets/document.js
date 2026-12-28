// Buttons of the plain document pages. The page policy refuses handlers written in the page itself.
document.addEventListener("click", (event) => {
  if (event.target.closest("[data-print]")) window.print();
  if (event.target.closest("[data-back]")) history.back();
});
