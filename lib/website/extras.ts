// Extra services a visitor can ask for while booking. They are a request, never a charge:
// the team answers with a price, so nothing here changes the amount to pay.
export const EXTRAS: [key: string, name: string][] = [
  ["food", "Special meals"],
  ["car", "Private car or transfer"],
  ["stay", "Accommodation"],
  ["guide", "Guide in another language"],
  ["other", "Something else"],
];
/** One line for the booking note, such as "Extra services: Accommodation, Something else (two rooms)". */
export function extrasNote(form: FormData) {
  const asked = new Set(form.getAll("extra").map(String)), names = EXTRAS.filter(([key]) => asked.has(key)).map(([, name]) => name);
  const raw = form.get("extra_detail"), detail = typeof raw === "string" ? raw.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 300) : "";
  return names.length || detail ? `Extra services: ${names.join(", ") || "see details"}${detail ? ` (${detail})` : ""}` : "";
}
/** The choices of a submitted form, to show them again. */
export const askedExtras = (form: FormData) => ({ extra: EXTRAS.map(([key]) => key).filter((key) => form.getAll("extra").includes(key)), extraDetail: String(form.get("extra_detail") || "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 300) });
export const withExtras = (form: FormData, note: string) => [extrasNote(form), note].filter(Boolean).join(" · ").slice(0, 1000);