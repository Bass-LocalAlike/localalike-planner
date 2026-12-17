/** Hostnames that serve the public website at their root (see proxy.ts). */
export const SITE_HOSTS = new Set(["www.localalike.com", "localalike.com"]);
export const isSiteHost = (host: string) => SITE_HOSTS.has(host);
