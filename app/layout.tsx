import {Suspense} from "react";
import WorkspaceOpening from "./workspace-opening";
import {AppearanceProvider} from "./appearance";
import SaveQueueProvider from "./save-queue/provider";
import "./save-queue/save-queue.css";
import { headers } from "next/headers";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "../components/ui/popup-expand.css";
import "./ugc.css";
import "./sales-pipeline.css";
import "./link-tracker.css";
import "./navigation/company-navigation.css";
import "./ideas/ideas.css";
import "./design-system.css";
import { requireChatGPTUser, chatGPTSignOutPath } from "./chatgpt-auth";
import CoordinatorChatProvider from "./workforce/coordinator-chat-provider";
import "./workforce/workforce.css";
import "./phone.css";
import { pageAccess } from "@/lib/access";
import { getRole } from "@/lib/access";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "LA's Dashboard",
  description: "A dashboard for the 2026 content, marketing, and artwork planner.",
  icons: {
    icon: "/brand/back-office-rounded.svg",
    shortcut: "/brand/back-office-rounded.svg",
    apple: "/brand/back-office-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "LA's Dashboard",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{media: "(prefers-color-scheme: light)", color: "#ffffff"}, {media: "(prefers-color-scheme: dark)", color: "#000000"}],
};

/** Authentication still gates children; only the public loading illustration streams first. */
async function AuthorizedWorkspace({children}:{children:React.ReactNode}){
 const requestHeaders=await headers();
 if(requestHeaders.get("x-public-project-view")==="1")return children;
 const user=await requireChatGPTUser(requestHeaders.get("x-dashboard-return-to")||"/");
 const [role,access]=await Promise.all([getRole(user.email),pageAccess(user.email,"marketing.tasks")]);
 const taskAccess=role?access:null;
 return role?<SaveQueueProvider email={user.email}>{taskAccess?.view?<CoordinatorChatProvider>{children}</CoordinatorChatProvider>:children}</SaveQueueProvider>:<main className="access-screen"><section><span className="brand-mark brand-back-office"><img src="/brand/back-office-icon.png" alt="Back Office"/></span><h1>Access not assigned</h1><p>You signed in as <strong>{user.email}</strong>, but this account has not been added to the planner.</p><p>Ask the site owner to add your email from the Roles page.</p><a href={chatGPTSignOutPath("/")}>Sign in with another account</a></section></main>;
}

export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){
 return <html lang="en" suppressHydrationWarning><body className="antialiased"><AppearanceProvider><Suspense fallback={<WorkspaceOpening/>}><AuthorizedWorkspace>{children}</AuthorizedWorkspace></Suspense></AppearanceProvider></body></html>;
}
