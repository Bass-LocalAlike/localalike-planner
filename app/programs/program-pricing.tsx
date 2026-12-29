"use client";
import type { ComponentProps } from "react";
import { PricingProvider } from "../products-pricing/kit";
import RateSheet from "./rate-sheet";
import { useProgramRecord } from "./record-context";

/** The Pricing tab: selling prices, services and group sizes, with the costs behind them for people who may see costs. */
export function ProgramPricing({ costs, ...sheet }: ComponentProps<typeof RateSheet>) {
  const { pricing } = useProgramRecord(), show = !!costs && !!sheet.net;
  return <PricingProvider embedded active={show && pricing}><RateSheet {...sheet} costs={show} /></PricingProvider>;
}
