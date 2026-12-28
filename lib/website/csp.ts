// What a page of the public website may load. proxy.ts sends the plain policy with everything that is not a page;
// a page sends its own (htmlPolicy), which also names the outside hosts its pictures really come from.
//
// Scripts and styles come from our own files only. What is written into a page is allowed by its fingerprint and
// listed here; tests/csp-reporting.mjs says which value to put when one of them changes. style="…" attributes and
// inline event handlers are refused by the browser, so use a class.

/** RING_WAIT in lib/website/home-page.ts. */
const SCRIPTS = ["sha256-FtxWL20+6Hyhw2Rdq82vPCL+IdAHsdPI/cSstpxVxrY="];
/** The <style> of the shop (lib/commerce/storefront.ts), the payment page, a printed trip sheet and the error page. */
const STYLES = ["sha256-AufnKZ/sfnumFxB9S8n+gY2WhLHw438N6butmp/TuDc=", "sha256-VBX/czTMssaFIX/4/i5PhS+MagCNgGCzw/U+JbHPyBg=", "sha256-KsGYxgZnC90cq1azNsn4MvT04EP010Ju72m1r3m7A8c=", "sha256-w/Jnzsf4QBnDfqirOoWqCCA44wjvh5O/WpM7xog/ILQ="];
/** Where pictures of the website come from today. Google shows the visitor's own profile photo. */
const PICTURES = ["images.squarespace-cdn.com", "res.cloudinary.com", "upload.wikimedia.org", "planner.localalike.com", "www.localalike.com", "lh3.googleusercontent.com"];

const HOST = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const hostOf = (address: string) => { const host = /^https:\/\/([^/?#:"'\s]+)/i.exec(address)?.[1].toLowerCase() || ""; return HOST.test(host) ? host : ""; };

export function sitePolicy(pictures: Iterable<string> = []) {
  const hosts = [...new Set([...PICTURES, ...pictures])].filter((host) => HOST.test(host)).slice(0, 60).map((host) => "https://" + host);
  return [
    "default-src 'self'",
    `script-src 'self' ${SCRIPTS.map((x) => `'${x}'`).join(" ")}`,
    "script-src-attr 'none'",
    ["style-src 'self'", ...STYLES.map((x) => `'${x}'`)].join(" "),
    "style-src-attr 'none'",
    `img-src 'self' data: blob: ${hosts.join(" ")}`,
    // Nothing on the website plays outside audio or video, and page scripts only call our own address (the homepage
    // sketch also reads its pictures, and draws them plain when that read is refused).
    "media-src 'self' blob:",
    // The list of fonts is ours (site-assets/fonts.css); the font files are Google's.
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self' https://images.squarespace-cdn.com https://res.cloudinary.com",
    "frame-src 'self' blob:",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com https://www.facebook.com https://checkout.stripe.com https://pay.localalike.com",
    "upgrade-insecure-requests",
    // report-uri is retired in favour of report-to, whose address is in the Reporting-Endpoints header.
    "report-to csp",
  ].join("; ");
}

/** The policy for one page: the usual hosts, those of the pictures on it, and `also`, pictures its scripts may add later. */
export function htmlPolicy(html: string, also: Iterable<string> = []) {
  const hosts = new Set<string>();
  for (const [, value] of html.matchAll(/\s(?:src|srcset|poster|data-[a-z-]+)="([^"]*https:\/\/[^"]*)"/g)) for (const [address] of value.matchAll(/https:\/\/[^\s"',)]+/g)) hosts.add(hostOf(address));
  for (const address of also) hosts.add(hostOf(address));
  hosts.delete("");
  return sitePolicy(hosts);
}

/** Every picture the lists of the website can show after a filter is changed, which happens without a new page. */
export const listPictures = (site: { trips: { images: string[] }[]; posts: { image: string }[] }) => [...site.trips.flatMap((trip) => trip.images), ...site.posts.map((post) => post.image)].filter(Boolean);
