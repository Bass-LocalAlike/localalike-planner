export function legalPage(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — Local Alike Performance</title><link rel="icon" type="image/png" href="/site-assets/favicon.png"><link rel="stylesheet" href="/site-assets/document.css?v=8"></head><body class="sheet"><header><img src="/site-assets/community/9676d771-dfbb-4102-a767-a9bc1be1d22e.webp" alt="Local Alike"></header><main><h1>${title}</h1><p class="meta">Local Alike Performance · Last updated September 24, 2026</p>${body}</main></body></html>`;
}

export function htmlResponse(html: string) {
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
