// Points this clone at the shared hooks in .githooks (currently pre-push: pull before you push).
// Runs from `npm install` via the "prepare" script. Outside a git clone (hosting builds, tarballs)
// or without git it does nothing, and it never fails the install.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

if (existsSync(".git") && existsSync(".githooks/pre-push")) {
  spawnSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "ignore" });
}
