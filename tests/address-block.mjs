// Addresses carrying an obvious attack are refused before any page or API runs; ordinary addresses pass.
import assert from "node:assert/strict";
import { attackInAddress, SITE_CONTENT_SECURITY_POLICY } from "../proxy.ts";

const blocked = [
  "/?q=<script>alert(1)</script>",
  "/?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E",
  "/?q=%253Cscript%253E",
  "/trips?f=..%2F..%2Fetc%2Fpasswd",
  "/?file=../../secret",
  "/?u=javascript:alert(1)",
  "/?x=<img src=x onerror=alert(1)>",
  "/trips?q=1 UNION SELECT password FROM users",
  "/trips?q=' or '1'='1",
  "/trips?q=%27+or+%271%27%3D%271",
];
const allowed = [
  "/", "/trips", "/trips?q=chiang+mai&region=North", "/trips/p/doi-tung-starry-night?lang=th&date=2027-01-08",
  "/map?province=cmi", "/my-trips", "/pay/abcdefghijklmnopqrstuvwxyz012345", "/api/site/google?return=%2Fmy-trips",
  "/trips?q=Tom's+cooking+or+trekking", "/trips?q=select+a+trip", "/stories?q=union", "/trips?q=%E0%B9%80%E0%B8%8A%E0%B8%B5%E0%B8%A2%E0%B8%87%E0%B9%83%E0%B8%AB%E0%B8%A1%E0%B9%88",
  "/trips?q=%", "/trips?q=100%25", "/api/site/checkout", "/api/stripe/webhook", "/site-assets/site.css?v=59-devices1",
];
for (const a of blocked) assert.equal(attackInAddress(a), true, "blocked: " + a);
for (const a of allowed) assert.equal(attackInAddress(a), false, "allowed: " + a);
// The website enforces its policy and allows exactly Google Fonts from outside for styles and fonts.
assert.match(SITE_CONTENT_SECURITY_POLICY, /style-src 'self' 'unsafe-inline' https:\/\/fonts\.googleapis\.com/);
assert.match(SITE_CONTENT_SECURITY_POLICY, /font-src 'self' data: https:\/\/fonts\.gstatic\.com/);
// Booking and payment-link forms post to us and are sent on (303) to Stripe Checkout on our own pay. domain; the
// browser checks that onward address against form-action, so it must be listed or payment is blocked.
assert.match(SITE_CONTENT_SECURITY_POLICY, /form-action 'self' https:\/\/accounts\.google\.com https:\/\/www\.facebook\.com https:\/\/checkout\.stripe\.com https:\/\/pay\.localalike\.com(;|$)/);
console.log(`PASS address block: ${blocked.length} attack addresses refused, ${allowed.length} ordinary addresses pass; website CSP allows Google Fonts and the three form targets.`);
