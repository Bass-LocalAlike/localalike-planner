import { notFound } from "next/navigation";
import Dashboard from "../page";

const sections = {
  "assign-marketing": "Assign to Marketing",
  planner: "Planner",
  "post-today": "Post Today",
  "link-tracker": "Link Tracker",
  "sales-performance": "Sales Performance",
  pipeline: "Sales Pipeline",
  winning: "Winning",
  itinerary: "Itinerary",
  performance: "Performance",
  comments: "Comments",
  assets: "Assets",
  connections: "Connections",
  roles: "Roles",
} as const;

export default async function DashboardSection({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const initialPage = sections[section as keyof typeof sections];
  if (!initialPage) notFound();
  return <Dashboard initialPage={initialPage} />;
}
