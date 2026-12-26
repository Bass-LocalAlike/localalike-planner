"use client";
import {createContext,useContext} from "react";
import type {WorkspaceAccess} from "@/lib/workspace-access";
const Access=createContext<WorkspaceAccess|null>(null);
export function SalesAccess({value,children}:{value:WorkspaceAccess|null;children:React.ReactNode}){return <Access.Provider value={value}>{children}</Access.Provider>}
export const useSalesAccess=()=>useContext(Access);
