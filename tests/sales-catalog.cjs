const req = require("module").createRequire(process.cwd() + "/package.json"),
  assert = require("node:assert/strict");
(async () => {
  const build = await req("esbuild").build({
    stdin: {
      contents: `
import {createRoot} from "react-dom/client";
import {Catalog} from "./app/programs/catalog";
import "./app/programs/workspace.css";
const rows=Array.from({length:120},(_,i)=>[{slug:"p"+i,title:"Program "+i,group:i%2===0,region:i<90?"North":"South",category:["Standard trip","Join tour","Private tour"][i%3],method:i%2?"Fixed price":"Group rates",ready:i<118,state:i<115?"Published":"Draft",keywords:"",place:"Bangkok"}]);
rows[0].push({...rows[0][0],slug:"linked",title:"Linked variant",group:false});
createRoot(document.querySelector("main")).render(<Catalog rows={rows} account="fixture" initial={{}} create={false}/>);
`,
      resolveDir: process.cwd(),
      loader: "tsx",
    },
    plugins: [
      {
        name: "router",
        setup(b) {
          b.onResolve({ filter: /^next\/(navigation|link)$/ }, (a) => ({
            path: a.path,
            namespace: "mock",
          }));
          b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
            contents:
              "export default 'a';export const useRouter=()=>({replace:url=>document.title=url})",
          }));
        },
      },
    ],
    bundle: true,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
    outdir: "out",
  });
  let b = await req("playwright").chromium.launch({ channel: "chrome" });
  try {
    for (let width of [390, 1440]) {
      let p = await b.newPage({ viewport: { width, height: 844 } });
      p.setDefaultTimeout(3500);
      await p.route("**/*", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: "<style>*{box-sizing:border-box}</style><main></main>",
        }),
      );
      await p.goto("https://example.invalid/");
      for (let f of build.outputFiles)
        if (f.path.endsWith(".js")) await p.addScriptTag({ content: f.text });
        else await p.addStyleTag({ content: f.text });
      let click = (name) =>
          p.getByRole("button", { name, exact: true }).click(),
        pick = (name, label) => p.getByLabel(name).selectOption({ label });
      await click("Next");
      await pick("All regions", "South");
      await pick("All statuses", "Draft");
      assert.equal(await p.getByRole("status").innerText(), "5 of 120");
      await click("Pricing filters");
      await pick("All rates", "Needs rates");
      assert.equal(await p.locator(".trip-row").count(), 2);
      await pick("All pricing", "Group rates");
      assert.equal(await p.locator(".trip-row").count(), 1);
      await click("Pricing for Program 118");
      assert.match(await p.title(), /at=p118&panel=Pricing/);
      await click("Reset");
      for (let label of ["Standard trip", "Join tour", "Private tour"]) {
        await pick("All categories", label);
        assert.equal(await p.getByRole("status").innerText(), "40 of 120");
      }
      await click("Reset");
      await p.getByLabel("Search programs").fill("Linked variant");
      await click("Pricing for Linked variant");
      assert.match(await p.title(), /trip=linked/);
      console.log(width, "120 programs: passed");
    }
  } finally {
    await b.close();
  }
})();
