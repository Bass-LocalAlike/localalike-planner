// PARTNER_BROWSER=1 node tests/site-journey.cjs. Requests use the same in-memory
// database as the journey, including the staff transfer verification functions.
const { chromium, webkit } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
module.exports = async ({ partnerPage, origin, ch, hotel, hotelGuest }) => {
  let guest = "";
  const server = require("node:http").createServer(async (req, res) => {
    const url = new URL(req.url, origin);
    if (url.pathname === "/site-assets/partner.css") {
      res.setHeader("Content-Type", "text/css");
      return res.end(fs.readFileSync("public/site-assets/partner.css"));
    }
    if (url.pathname === "/guest") {
      res.setHeader("Content-Type", "text/html");
      return res.end(guest);
    }
    if (url.pathname !== "/partner-rates") {
      res.writeHead(404);
      return res.end();
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const response =
      req.method === "POST"
        ? await partnerPage.POST(
            new Request(url, { method: "POST", headers: req.headers, body }),
          )
        : await partnerPage.GET(new Request(url));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  origin = "http://127.0.0.1:" + server.address().port;
  try {
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch(
        engine === chromium ? { channel: "chrome" } : {},
      );
      try {
        for (const width of [320, 393, 820, 1440]) {
          const page = await browser.newPage({
            viewport: { width, height: 800 },
            hasTouch: width < 800,
          });
          page.setDefaultTimeout(4000);
          const ref = engine.name() + width,
            email = ref + "@example.invalid";
          const fit = async () =>
            assert(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
              page.url(),
            );
          await page.route("**/*", (route) =>
            new URL(route.request().url()).origin === origin
              ? route.continue()
              : route.abort(),
          );
          await page.goto(origin + "/partner-rates?view=studio");
          await fit();
          await page.getByText("Programs", { exact: true }).click();
          await page.getByText("Compare", { exact: true }).click();
          await page.fill("[name=guests]", "3");
          await page.fill("[name=day]", "2099-01-01");
          await page.click("button");
          await page
            .getByText("Gross profit", { exact: true })
            .first()
            .waitFor();
          await fit();
          const card = page
            .locator("article")
            .filter({ hasText: "Fixture" })
            .first();
          assert.match(await card.innerText(), /฿900 total/);
          await card.locator("summary").last().click();
          await card.locator("[name=ref]").fill(ref);
          await card.locator("[name=guest]").fill(email);
          await fit();
          await card.locator("button").click();
          await page.getByText(/Request recorded/).waitFor();
          const sale = (await ch.hotelSales(hotel)).find(
            (s) => s.ref === ref.toUpperCase(),
          );
          assert.equal(sale.net, 30000);
          assert.equal(sale.client, Math.round(sale.public * 0.95));
          const booking = page
            .locator("article")
            .filter({ hasText: ref.toUpperCase() });
          await ch.approveDate(sale.id, "sales");
          await page.reload();
          await booking.locator("input[type=checkbox]").check();
          await booking.getByText("Record collection").click();
          await booking.locator("[name=transfer]").fill("bank-" + ref);
          await booking.getByText("Report transfer").click();
          await booking.getByText(/Awaiting verification/).waitFor();
          await fit();
          assert.equal(
            await ch.verifyHotel(sale.id, "sales", "bank-" + ref, 90001),
            false,
          );
          assert.equal(
            await ch.verifyHotel(sale.id, "sales", "bank-" + ref, 90000),
            true,
          );
          assert.equal(
            await ch.verifyHotel(sale.id, "sales", "bank-" + ref, 90000),
            false,
          );
          await page.reload();
          await booking.getByText(/Payment verified/).waitFor();
          const html = await hotelGuest(email, sale.id);
          assert.match(html, /Booked via River House Hotel/);
          assert.doesNotMatch(html, /฿900|Pay now/);
          assert.doesNotMatch(
            await hotelGuest("other@example.invalid", sale.id),
            /River House Hotel/,
          );
          guest = html;
          await page.goto(origin + "/guest");
          await page
            .getByText(/Booked via River House Hotel/)
            .first()
            .waitFor();
          console.log(
            "Partner collection, transfer, verification and guest access passed",
            ref,
          );
          await page.close();
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.close();
  }
};
