"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";

const SidebarContext = createContext<{ collapsed: boolean; toggle: () => void } | null>(null);

// The root layout survives route changes. Restoring per page would animate
// from the icon rail on every navigation, even inside a layout effect.
export function SidebarProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(true);
  useLayoutEffect(() => {
    try {
      setCollapsed(localStorage.getItem("la-sidebar") === "collapsed" ||
        !window.matchMedia("(min-width:1024px)").matches);
    } catch { /* Keep the compact default when storage is unavailable. */ }
  }, []);

  function toggle() {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem("la-sidebar", collapsed ? "expanded" : "collapsed");
    } catch { /* Keep the choice for this visit. */ }
  }

  return <SidebarContext.Provider value={{ collapsed, toggle }}>{children}</SidebarContext.Provider>;
}

export function useSidebarState() {
  const state = useContext(SidebarContext);
  if (!state) throw new Error("SidebarProvider is missing");
  return state;
}
