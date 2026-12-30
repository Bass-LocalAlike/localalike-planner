// Pages gateway: forwards the Local Alike hostnames to the Planner web Worker unchanged.
const HOSTS = new Set(["planner.localalike.com", "office.localalike.com", "www.localalike.com", "www2.localalike.com", "localalike.com", "partners.localalike.com", "qt.localalike.com"]);
export default {
  async fetch(request, env) {
    if (!HOSTS.has(new URL(request.url).hostname)) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain;charset=UTF-8" } });
    return env.PLANNER.fetch(request);
  },
};
