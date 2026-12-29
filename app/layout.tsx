import { SidebarProvider } from "./navigation/sidebar-state";
import {Suspense} from "react";
import WorkspaceOpening from "./workspace-opening";
import {AppearanceProvider} from "./appearance";
import {AskHost} from "@/components/ui/ask";
import SaveQueueProvider from "./save-queue/provider";
import "./save-queue/save-queue.css";
import { headers } from "next/headers";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "../components/ui/popup-expand.css";
import "./ugc.css";
import "./sales-pipeline.css";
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
    icon: "/site-assets/favicon.png",
    shortcut: "/site-assets/favicon.png",
    apple: "/site-assets/favicon.png",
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

/**
 * Every change our pages send to /api repeats the token held in a cookie only this host can read (proxy.ts checks it).
 * It runs before any other script, so no request leaves without it.
 */
const API_TOKEN_SCRIPT=`(()=>{const send=window.fetch;window.fetch=function(input,init){try{const req=typeof Request!=='undefined'&&input instanceof Request?input:null,method=String((init&&init.method)||(req&&req.method)||'GET').toUpperCase(),url=new URL(req?req.url:String(input),location.href);if(url.origin===location.origin&&method!=='GET'&&method!=='HEAD'){const found=document.cookie.match(/(?:^|; )__Host-la-token=([^;]+)/);if(found){const headers=new Headers((init&&init.headers)||(req?req.headers:undefined));headers.set('x-la-token',found[1]);init=Object.assign({},init,{headers})}}}catch(e){}return send.call(this,input,init)}})()`;

/** Authentication still gates children; only the public loading illustration streams first. */
async function AuthorizedWorkspace({children}:{children:React.ReactNode}){
 const requestHeaders=await headers();
 if(requestHeaders.get("x-public-project-view")==="1")return children;
 const user=await requireChatGPTUser(requestHeaders.get("x-dashboard-return-to")||"/");
 const [role,access]=await Promise.all([getRole(user.email),pageAccess(user.email,"marketing.tasks")]);
 const taskAccess=role?access:null;
 return role?<SaveQueueProvider email={user.email}>{taskAccess?.view?<CoordinatorChatProvider>{children}</CoordinatorChatProvider>:children}</SaveQueueProvider>:<main className="access-screen"><section><span className="brand-mark brand-back-office"><img src="/site-assets/favicon.png" alt="Back Office"/></span><h1>Access not assigned</h1><p>You signed in as <strong>{user.email}</strong>, but this account has not been added to the planner.</p><p>Ask the site owner to add your email from the Roles page.</p><a href={chatGPTSignOutPath("/")}>Sign in with another account</a></section></main>;
}

export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){
 return <html lang="en" suppressHydrationWarning><body className="antialiased"><script dangerouslySetInnerHTML={{__html:API_TOKEN_SCRIPT}}/><AppearanceProvider><SidebarProvider><Suspense fallback={<WorkspaceOpening/>}><AuthorizedWorkspace>{children}</AuthorizedWorkspace></Suspense><AskHost/></SidebarProvider></AppearanceProvider></body></html>;
}
