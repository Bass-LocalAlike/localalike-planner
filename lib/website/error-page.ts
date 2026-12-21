// The page a visitor sees when the website itself fails. It uses no saved content and no other file,
// so it can still be shown when storage or the page builder is what failed.
const TEXT = {
  th: { title: "ขออภัย หน้านี้เปิดไม่ได้ในตอนนี้", text: "ระบบขัดข้องชั่วคราว ข้อมูลการจองของคุณยังอยู่ครบ กรุณาลองใหม่อีกครั้งในอีกสักครู่", again: "ลองใหม่", home: "กลับหน้าแรก" },
  en: { title: "Sorry, this page cannot be opened right now", text: "Something went wrong on our side. Your bookings are safe. Please try again in a moment.", again: "Try again", home: "Back to home" },
};

export function errorPage(lang: string, home: string) {
  const code = lang === "th" ? "th" : "en", t = TEXT[code];
  return `<!doctype html><html lang="${code}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${t.title} · Local Alike</title><link rel="icon" type="image/png" href="/site-assets/favicon.png">
<style>*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:24px;background:#f2f2f2;color:#1a1a1a;font:16px/1.6 system-ui,-apple-system,"Segoe UI","Noto Sans Thai",sans-serif}main{width:100%;max-width:520px;padding:40px 32px;border-radius:24px;background:#fff;text-align:center}small{display:block;margin-bottom:14px;color:#6b6b6b;font-weight:600;letter-spacing:.08em}h1{margin:0 0 10px;font-size:24px;line-height:1.35;text-wrap:balance}p{margin:0 0 26px;color:#4d4d4d;text-wrap:pretty}div{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}a{flex:1 1 160px;min-height:48px;display:grid;place-items:center;padding:0 22px;border-radius:999px;font-weight:600;text-decoration:none;color:#1a1a1a;background:#ededed}a:first-child{color:#fff;background:#e4572e}a:focus-visible{outline:3px solid #1a1a1a;outline-offset:3px}</style></head>
<body><main><small>LOCAL ALIKE</small><h1>${t.title}</h1><p>${t.text}</p><div><a href="">${t.again}</a><a href="${home}">${t.home}</a></div></main></body></html>`;
}
