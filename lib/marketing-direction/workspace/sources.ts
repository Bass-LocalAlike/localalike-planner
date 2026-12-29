// Where a component's figures come from. Internal and manual sources work now. The connected ones are contracts only:
// they answer "Not connected" and never return a number until someone builds and approves the connection.
import type { Source } from "./model";

export type SourceState = { status: "ready" | "not-connected" | "error"; message: string };
export type SourceAdapter = { id: string; name: string; type: Source["type"]; connected: boolean; provides: string[]; read: (request: { metric: string; year: number; period: string }) => Promise<{ state: SourceState; value: null }> };
const waiting = (id: string, name: string, provides: string[]): SourceAdapter => ({ id, name, type: "api", connected: false, provides, read: async () => ({ state: { status: "not-connected", message: `${name} is not connected yet.` }, value: null }) });
export const CONNECTIONS: SourceAdapter[] = [
  waiting("planner", "Planner", ["Tasks", "Deadlines"]), waiting("studio", "Studio", ["Content count", "Publishing status"]), waiting("meta", "Meta (Facebook)", ["Reach", "Engagement"]), waiting("instagram", "Instagram", ["Reach", "Engagement", "Followers"]),
  waiting("tiktok", "TikTok", ["Views", "Engagement"]), waiting("ads", "Ads Manager", ["Spend", "Results"]), waiting("analytics", "Website analytics", ["Visits", "Conversion"]), waiting("utm", "UTM tracking", ["Campaign visits"]),
  waiting("sales", "Sales", ["Leads", "Enquiries"]), waiting("booking", "Booking system", ["Bookings", "Travellers", "Revenue"]), waiting("finance", "Finance", ["Budget", "Expenditure"]), waiting("workforce", "AI Workforce", ["Agent output"]),
];
export const SOURCE_TYPES: { id: Source["type"]; name: string }[] = [{ id: "manual", name: "Manual entry" }, { id: "dataset", name: "Shared dataset" }, { id: "record", name: "Internal record" }, { id: "csv", name: "Imported file" }, { id: "calculated", name: "Calculated" }, { id: "api", name: "Connected system" }];
export function sourceState(s: Source): SourceState {
  if (s.type !== "api") return { status: "ready", message: "" };
  const c = CONNECTIONS.find((x) => x.id === s.provider);
  return c?.connected ? { status: "ready", message: "" } : { status: "not-connected", message: c ? `${c.name} is not connected yet. Figures stay as entered.` : "Choose which system this will read." };
}
