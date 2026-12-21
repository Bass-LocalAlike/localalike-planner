const { chromium } = require("playwright"),
  esbuild = require("esbuild"),
  assert = require("node:assert/strict");
(async () => {
  const source = esbuild.buildSync({
    stdin: {
      contents:
        "import {createRoot} from 'react-dom/client';import Page from './app/studio/project/page';createRoot(document.body).render(<Page/>)",
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    loader: { ".css": "empty" },
    write: false,
    bundle: true,
    jsx: "automatic",
    outfile: "app.js",
  }).outputFiles[0].text;
  const b = await chromium.launch(
    process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
  );
  try {
    for (const staff of [true, false]) {
      const p = await b.newPage();
      p.setDefaultTimeout(3500);
      p.on("pageerror", (e) => console.log(e.message, e.stack.slice(0, 220)));
      const rec = (source, id, values) => ({
        source,
        id,
        title: Object.values(values)[0],
        fields: Object.entries(values).map(([name, value]) => ({
          name,
          value,
          editable: true,
          options: [],
        })),
      });
      let records = [
        rec("Project", "PRJ009", {
          "Project Name": "Demo",
          "Project Type": "Project",
        }),
        rec("Planner", "M130", {
          "Topic / Campaign": "Demo creative",
          "Content Type": "Photo",
          Platform: "Facebook",
          "Final URL": "https://example.org/files",
          Caption: "Test",
        }),
        {
          ...rec("Tracker", "T1", {
            "Task Description": "Example task",
            Status: "Open",
          }),
          parent: { type: "Content", id: "M130" },
        },
      ];
      let writes = [];
      const asset = {
        id: "asset1",
        destinationId: "test",
        versions: [
          {
            id: "v1",
            name: "existing.jpg",
            original: "original",
            thumbnail: "thumb",
            preview: "preview",
            at: "2026-12-01",
            by: "User",
            size: 1024,
            width: 100,
            height: 100,
          },
        ],
      };
      const creative = {
        revision: 1,
        state: { assets: [asset], comments: [], approvals: [] },
        writable: true,
        canApprove: false,
        uploadsEnabled: true,
      };
      await p.route("**/*", (r) => {
        const req = r.request(),
          url = new URL(req.url()),
          path = url.pathname;
        if (req.isNavigationRequest())
          return r.fulfill({ contentType: "text/html", body: "<body></body>" });
        let json = {};
        if (path === "/api/me")
          json = {
            role: "custom",
            editorProjects: ["PRJ009"],
            permissions: staff ? { test: "read" } : {},
          };
        else if (path === "/api/project-editor") {
          if (req.method() === "POST") {
            let body = req.postDataJSON();
            writes.push(body);
            for (let f of records.find((x) => x.id === body.id).fields)
              if (f.name in body.changes) f.value = body.changes[f.name];
            json = { ok: true };
          } else json = { records };
        } else if (path === "/api/studio/destinations")
          json = {
            revision: 1,
            versions: [
              {
                id: "test",
                channel: "Facebook",
                account: "",
                pageId: "",
                assets: ["asset1"],
                caption: "Test",
                copy: "",
                language: "Thai",
                format: "Photo",
                mediaUrl: "",
                liveUrl: "",
              },
            ],
            writable: true,
            canApprove: false,
            creative,
          };
        else if (path === "/api/studio/assets") json = creative;
        else if (path.includes("assets/file"))
          return r.fulfill({ status: 204 });
        else console.log("other", path);
        return r.fulfill({ json });
      });
      await p.goto("http://localhost/studio/project");
      await p.addScriptTag({ content: source });
      try {
        await p.getByText("Demo creative", { exact: true }).first().click();
        await p.getByRole("tab", { name: "Creative" }).click();
        await p.getByText("Destinations", { exact: true }).last().waitFor();
        assert(
          !/Budget|KPIs|Performance|Approve version/.test(
            await p.locator("body").innerText(),
          ),
        );
        await p.getByLabel("Topic / Campaign").fill("Changed title");
        await p
          .getByRole("button", { name: "Save Changes", exact: true })
          .click();
        await p.getByText("Changed title", { exact: true }).first().waitFor();
        assert.deepEqual(writes[0].changes, {
          "Topic / Campaign": "Changed title",
        });
        await p.reload();
        await p.addScriptTag({ content: source });
        await p.getByText("Changed title", { exact: true }).first().click();
        await p.getByRole("tab", { name: "Creative" }).click();
        assert.equal(
          await p.getByLabel("Backup folder", { exact: true }).inputValue(),
          "https://example.org/files",
        );
        await p
          .locator(
            '[src*="asset1"],[src*="original"],[src*="preview"],[src*="thumb"]',
          )
          .first()
          .waitFor({ state: "attached" });
        await p.getByRole("tab", { name: /Tasks/ }).click();
        await p.getByText("Example task", { exact: true }).last().waitFor();
        console.log("PASS", staff ? "internal" : "external");
      } catch (e) {
        console.log((await p.locator("body").innerText()).slice(0, 650));
        throw e;
      }
    }
  } finally {
    await b.close();
  }
})();
