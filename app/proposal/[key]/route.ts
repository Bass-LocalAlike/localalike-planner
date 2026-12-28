import {communityPhoto} from "@/lib/website/photo";
import {
  requests,
  proposalOpen,
  fields,
  Lead,
  privateHeaders,
  sheet,
  esc,
} from "@/lib/website/requests";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const { key } = await params;
  const missing = () =>
    sheet(
      '<h1>This proposal is no longer open</h1><p>Ask your contact at Local Alike for a new link.</p><nav><a href="https://www.localalike.com/contact">Contact us</a></nav>',
      404,
    );
  if (!/^[a-f0-9]{32}$/.test(key)) return missing();
  const db = await requests();
  const row = await db
    .prepare("SELECT " + fields + " FROM website_requests WHERE share=?")
    .bind(key)
    .first<Lead>();
  if (!row || !(await proposalOpen(key, row.created))) return missing();
  if (new URL(req.url).searchParams.has("pdf")) {
    const file = await db
      .prepare("SELECT pdf FROM website_requests WHERE share=?")
      .bind(key)
      .first<ArrayBuffer>("pdf");
    return file
      ? new Response(new Uint8Array(file), {
          headers: {
            ...privateHeaders,
            "Content-Type": "application/pdf",
            "Content-Disposition": 'attachment; filename="itinerary.pdf"',
            "Content-Security-Policy": "sandbox",
          },
        })
      : missing();
  }
  return sheet(
    `<h1>${esc(row.title)}</h1><p>${String(row.day).split("-").reverse().join("/")} · ${row.guests} travellers</p>${(JSON.parse(row.images) as string[]).map((url) => '<img alt="" src="' + esc(communityPhoto(url)) + '">').join("")}<p>${esc(row.body)}</p>${row.amount ? "<h2>฿" + (row.amount / 100).toLocaleString("en-US") + " total</h2>" : ""}<nav>${row.has_pdf ? '<a href="?pdf">Download uploaded PDF</a>' : ""}<button type="button" data-print>Print / Save as PDF</button></nav>`,
  );
}
