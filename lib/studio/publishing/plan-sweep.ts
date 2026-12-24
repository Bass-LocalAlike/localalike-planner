/** Signed body for the 15-minute publishing-schedule sweep; the same 42-byte frame as a preflight check. No imports: the scheduler worker bundles it. */
export const PLAN_SWEEP='sweep:'+'publish-plans'.padEnd(36,'.');
