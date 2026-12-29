// The web Worker's entry ("main" in wrangler.web.jsonc): OpenNext's own worker, with the audit log beside it.
// `export *` keeps every named export of the generated file, so a Durable Object it defines stays reachable.
// To go back, point "main" at ../.open-next/worker.js again; nothing else depends on this file.
// @ts-ignore The file is made by `npm run build:cloudflare`, so it is not there when the types are checked.
import next from "../.open-next/worker.js";
import { audited } from "../lib/audit/watch";

// @ts-ignore as above
export * from "../.open-next/worker.js";

type Bindings = { DB?: unknown; AUTH_SECRET?: unknown };
const worker = {
  ...next,
  fetch: (request: Request, env: Bindings, ctx: ExecutionContext): Promise<Response> => audited(request, env, ctx, () => next.fetch(request, env, ctx)),
};
export default worker;
