// Run with tsx tests/website-devices.ts after installing Playwright Chromium and WebKit.
// Seed data only. No customer API, login, purchase or form submission.
import { chromium, webkit } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { seedSite } from "../lib/website/model";
import { renderSite } from "../lib/website/render";

const site = seedSite();
const origin = "https://website.test";
const paths = [
  "",
  "trips",
  "trips?saved=1",
  "attractions",
  "map",
  "stories",
  "update",
  "news",
  "traveller-reviews",
  "community-support",
  "privacy-policy",
  "cookie-policy",
  "do-not-sell",
  ...site.pages.map((p) => p.slug),
  ...site.trips.map((t) => "trips/p/" + t.slug),
  ...site.posts.map((p) => "update/" + p.slug),
];
async function check(
  engine: typeof chromium,
  width: number,
  height: number,
  lang: "th" | "en",
) {
  const browser = await engine.launch(
    engine === chromium && process.env.TEST_CHROME ? { channel: "chrome" } : {},
  );
  try {
    const phone = width <= 760;
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: phone,
      hasTouch: phone,
      locale: lang,
    });
    page.setDefaultTimeout(3500);
    const errors: string[] = [];
    page.on("pageerror", (error) =>
      errors.push(page.url() + " " + error.message),
    );
    await page.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (u.origin !== origin) return route.abort();
      if (route.request().isNavigationRequest()) {
        const doc = renderSite(
          {
            site,
            origin,
            base: "",
            lang,
            thai: lang === "th",
            today: "2026-12-27",
            indexable: false,
          },
          u.pathname.split("/").filter(Boolean),
          u.searchParams,
        );
        return route.fulfill({
          status: doc.status,
          contentType: "text/html; charset=utf-8",
          body: doc.html,
        });
      }
      if (/^\/site-assets\/[\w.-]+\.(js|css)$/.test(u.pathname)) {
        return route.fulfill({
          contentType: u.pathname.endsWith("css")
            ? "text/css"
            : "application/javascript",
          body: await readFile("public" + u.pathname),
        });
      }
      return route.abort();
    });
    let checked = 0;
    for (const path of paths) {
      const url = new URL("/" + path, origin);
      url.searchParams.set("lang", lang);
      const response = await page.goto(url.href);
      if (response?.status() !== 200) {
        errors.push("Route " + path + " " + response?.status());
        continue;
      }
      if (!path) {
        if (await page.locator(".hp-welcome button").isVisible())
          await page.locator(".hp-welcome button").click();
        if (await page.locator("#cookie-note button").isVisible())
          await page.locator("#cookie-note button").click();
        assert.equal(await page.locator(".hp-play").count(), 0);
        if (phone) {
          await page.locator(".menu-toggle").click();
          await page.locator(".mobile-close").click();
          await page.locator(".hp-quick").click();
          await page.locator(".hp-search-close").click();
          assert.equal(await page.locator(".phone-tabs a").count(), 5);
          await page.locator(".hp-strips").scrollIntoViewIfNeeded();
          const positions = () =>
            page
              .locator(".hp-strip ul")
              .evaluateAll((rows) => rows.map((row) => row.scrollLeft));
          const starts = await positions();
          assert.equal(starts.length, 2);
          await page.waitForFunction(
            (start) =>
              Array.from(document.querySelectorAll(".hp-strip ul")).every(
                (el, i) => Math.abs(el.scrollLeft - start[i]) > 2,
              ),
            starts,
          );
          await page.emulateMedia({ reducedMotion: "reduce" });
          // Reduced motion does not stop the rows.
          await page.waitForFunction(
            (start) =>
              Array.from(document.querySelectorAll(".hp-strip ul")).every(
                (el, i) => Math.abs(el.scrollLeft - start[i]) > 2,
              ),
            await positions(),
          );
          await page.emulateMedia({ reducedMotion: "no-preference" });
          const section = page.locator(".foot-col button").first();
          await section.click();
          assert.equal(await section.getAttribute("aria-expanded"), "true");
          await section.click();
        } else {
          assert(await page.locator("html.motion").count());
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.locator("html.still-ring").waitFor();
          // The gallery turns under the mouse as well, and the search bar waits for a press.
          await page.mouse.move(width / 2, height / 2);
          const turn = () => page.locator(".hp-ring img").first().evaluate((el) => (el as HTMLElement).style.transform);
          const before = await turn();
          await page.waitForFunction((was) => (document.querySelector(".hp-ring img") as HTMLElement).style.transform !== was, before);
          await page.locator(".hp-dock-bar").hover();
          await page.waitForTimeout(500);
          assert.equal(await page.locator("#hp-search").isVisible(), false);
          await page.locator(".hp-dock-bar").click();
          assert.equal(await page.locator("#hp-search").isVisible(), true);
          await page.locator(".hp-search-close").click();
          await page.mouse.move(5, height / 2);
          await page.emulateMedia({ reducedMotion: "no-preference" });
        }
      }
      if (path === "trips") {
        if (phone) {
          const filter = page.locator(".phone-filter");
          await filter.click();
          assert.equal(await filter.getAttribute("aria-expanded"), "true");
          assert.equal(await page.locator(".list-tools .map-link").count(), 1);
          assert.equal(await page.locator(".list-tools .map-link").isVisible(), false);
          const date = page.locator(".finder .date-shown").first();
          await date.press("Enter");
          await page.locator(".cal").waitFor();
          await page.keyboard.press("Escape");
          assert.equal(await filter.getAttribute("aria-expanded"), "true");
          await page.keyboard.press("Escape");
          assert.equal(await filter.getAttribute("aria-expanded"), "false");
          assert(await filter.evaluate(el => document.activeElement === el));
        }
        const save = page.locator("[data-save]:visible").first();
        await save.click();
        assert.equal(await save.getAttribute("aria-pressed"), "true");
      }
      if (path === "trips?saved=1") {
        const saved = page.locator("[data-save]:visible").first();
        assert.equal(await saved.getAttribute("aria-pressed"), "true");
        await saved.click();
      }
      const labels = await page.locator("button, a, .btn, .mega-card-tag").evaluateAll(nodes =>
        nodes.filter(node => {
          const style = getComputedStyle(node);
          return node.getClientRects().length && node.textContent?.trim() &&
            ["rgb(197, 75, 57)", "rgb(249, 100, 78)"].includes(style.backgroundColor) &&
            style.color !== "rgb(255, 255, 255)";
        }).map(node => node.className)
      );
      if (labels.length) errors.push(path + " non-white salmon labels " + labels.join(","));
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      if (overflow > 1) errors.push(path + " overflow " + overflow);
      checked++;
    }
    console.log(
      engine.name(),
      width,
      lang,
      checked,
      Array.from(new Set(errors)).slice(0, 12),
    );
    assert.equal(errors.length, 0);
  } finally {
    await browser.close();
  }
}
async function main() {
  for (const engine of [chromium, webkit]) {
    if (process.argv[2] && process.argv[2] !== engine.name()) continue;
    for (const [width, height] of [
      [320, 640],
      [393, 852],
      [430, 932],
      [820, 1180],
      [1366, 768],
      [1897, 900],
    ]) {
      for (const lang of ["th", "en"] as const)
        await check(engine, width, height, lang).catch((e) => {
          console.error(engine.name(), width, lang, e.message.slice(0, 330));
          process.exitCode = 1;
        });
    }
  }
}
main();
