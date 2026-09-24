export function legalPage(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — Local Alike Performance</title><style>body{margin:0;background:#f2f4ff;color:#20263a;font:16px/1.7 Inter,system-ui,sans-serif}main{max-width:780px;margin:48px auto;padding:40px;border:1px solid #e1e5f0;border-radius:24px;background:#fff;box-shadow:0 20px 60px #24315d12}h1{margin:0 0 8px;font-size:36px;line-height:1.15}h2{margin:30px 0 8px;font-size:20px}p,li{color:#59627d}a{color:#204ba7}.meta{margin-bottom:30px;color:#8b93a8;font-size:14px}@media(max-width:700px){main{margin:0;padding:28px 20px;border:0;border-radius:0}h1{font-size:30px}}</style></head><body><main><h1>${title}</h1><p class="meta">Local Alike Performance · Last updated September 24, 2026</p>${body}</main></body></html>`;
}

export function htmlResponse(html: string) {
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
