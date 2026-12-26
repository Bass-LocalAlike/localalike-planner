import { notFound, redirect } from "next/navigation";
import {futurePages} from "../navigation/company-menu";
import SalesShell from "../sales/sales-shell";
import Dashboard from "../page";

const sections = {
  "ai-workforce": "AI Workforce",
  ugc: "UGC Management",
  "studio":"Studio",
  "marketing-overview": "Marketing Overview",
  projects: "Projects & Campaigns",
  exhibitions: "Exhibitions & Booths",
  tasks: "Task Management",
  people: "Team Management",
  "operation-log": "Operation Log",
  engagement: "Engagement",
  reports: "Reports",
  chats: "Chats",
  campaign: "Campaign",
  "assign-marketing": "Assign to Marketing",
  planner: "Planner",
  "outsource-team": "Outsource Team",
  calendar: "Marketing Calendar",
  "join-tour": "Join Tour",
  ideation: "Ideation",
  competition: "Competition",
  "get-reports": "Get Reports",
  "post-today": "Post Today",
  "sales-performance": "Sales Performance",
  pipeline: "Sales Pipeline",
  itinerary: "Itinerary",
  performance: "Performance",
  comments: "Comments",
  assets: "Assets",
  connections: "Connections",
  "project-performance": "Project Performance",
  operation: "Operation",
  "operations-itinerary":"Operations Itinerary",
  "project-reports": "Project Reports",
  "marketing-tracks": "Marketing Tracks",
} as const;

export default async function DashboardSection({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if(section==="link-tracker"||section==="tools")redirect("/tools/links");
  if(section==="projects")redirect("/studio?types=Projects");
  if(section==="exhibitions")redirect("/studio?types=Exhibitions");
  if(section==="join-tour")redirect("/studio?types=Join-Tour");
  if(section==="assign-marketing")redirect("/assign-work");
  if(section==="planner")redirect("/studio?types=Content");
  if(section==="tasks")redirect("/studio?types=Tasks");
  if(section==="calendar")redirect("/studio");
  // One People & Access workspace. Old addresses keep working and open the matching tab.
  if(section==="roles")redirect("/people?tab=access");
  if(section==="team")redirect("/people");
  if(section==="leave-requests")redirect("/hr-management");
  // Sales menu: Leads is retired; product overview and inventory live in Sales overview and each brand's page.
  if(section==="leads")redirect("/pipeline");
  if(section==="product-overview")redirect("/sales-overview");
  if(section==="product-inventory")redirect("/local-aroi-products?view=inventory");
  const initialPage = sections[section as keyof typeof sections] || futurePages.find(([,path])=>path==="/"+section)?.[0];
  if (!initialPage) notFound();
  if(["pipeline","bookings","quotations"].includes(section))return <SalesShell initialPage={initialPage}/>;
  return <Dashboard initialPage={initialPage} />;
}
