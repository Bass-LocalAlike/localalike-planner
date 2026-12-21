// What an API route may tell the browser when something fails.
// Messages we wrote ("Choose a project") are shown as they are. Text that comes from the database, the
// network or the runtime can name tables, hosts and code, so it stays in the log and the person sees a
// plain sentence instead.
const TECHNICAL =
  /D1_|SQLITE|sqlite|postgres|Hyperdrive|supabase|relation "|column "|no such (?:table|column)|syntax error|violates|duplicate key|constraint failed|\b(?:SELECT|INSERT INTO|UPDATE \w+ SET|DELETE FROM)\b|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|fetch failed|socket hang up|TypeError|ReferenceError|RangeError|is not a function|is not defined|is not iterable|Cannot read propert|Cannot destructure|Unexpected token|Unexpected end of|is not valid JSON|Maximum call stack|\bat [\w.<>]+ \(|[A-Za-z]:\\|\/[\w.-]+\/[\w.-]+\.(?:ts|tsx|js|mjs|cjs)\b|\bnode:/i;
export const GENERIC_ERROR = "Something went wrong on our side. Please try again.";

export function shown(error: unknown, fallback = GENERIC_ERROR): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (!message) return fallback;
  if (message.length > 400 || TECHNICAL.test(message)) {
    console.error("hidden error detail:", message.slice(0, 2000));
    return fallback;
  }
  return message;
}
