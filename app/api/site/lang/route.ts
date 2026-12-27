// The website remembers the chosen language in la_site_lang. The browser asks for it here, so the cookie is set by
// the server and can be HttpOnly (page scripts keep their own copy in localStorage and never read the cookie).
export async function POST(request: Request) {
  const end = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers: { "Cache-Control": "no-store", ...headers } });
  if (request.headers.get("origin") !== new URL(request.url).origin) return end(403);
  const code = (new URL(request.url).searchParams.get("lang") || "").trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(code)) return end(400);
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return end(204, { "Set-Cookie": `la_site_lang=${code}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly${secure}` });
}
