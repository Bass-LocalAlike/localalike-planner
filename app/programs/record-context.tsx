"use client";
import { createContext, useContext } from "react";

/** What the open program tells its Pricing tab: where costs are shown, whether the tab is open, and how to mark changes as unsaved. */
export type ProgramRecordState = { slot: HTMLElement | null; pricing: boolean; edited: () => void; costs: (dirty: boolean) => void };
export const RecordContext = createContext<ProgramRecordState>({ slot: null, pricing: true, edited: () => undefined, costs: () => undefined });
export const useProgramRecord = () => useContext(RecordContext);
