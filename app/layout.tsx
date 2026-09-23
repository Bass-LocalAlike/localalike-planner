import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Planora — Content Command Center",
  description: "A dashboard for the 2026 content, marketing, and artwork planner.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
