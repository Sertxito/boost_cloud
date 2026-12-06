import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const target = fs.mkdtempSync(path.join(os.tmpdir(), "boost-cloud-test-"));
const installer = path.join(root, "scripts", "install.mjs");

function run(args) {
  const result = spawnSync(process.execPath, [installer, ...args], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`Installer failed (${args.join(" ")}):\n${result.stdout}\n${result.stderr}`);
  }
  return result.stdout;
}

try {
  run(["--target", target, "--dry-run"]);
  run(["--target", target]);

  const check = run(["--target", target, "--check"]);
  if (!check.includes("OK: all installed files present")) {
    throw new Error("Installer --check did not report success");
  }

  run(["--target", target, "--uninstall"]);

  fs.mkdirSync(path.join(target, ".github"), { recursive: true });
  fs.writeFileSync(path.join(target, ".github", "copilot-instructions.md"), "# Existing project instructions\n", "utf8");
  run(["--target", target]);
  const fallback = path.join(target, ".github", "instructions", "cloud-global.instructions.md");
  if (!fs.existsSync(fallback)) throw new Error("Existing global instructions did not create cloud fallback");
  if (!fs.readFileSync(path.join(target, ".github", "copilot-instructions.md"), "utf8").includes("Existing project instructions")) {
    throw new Error("Installer overwrote existing project global instructions");
  }

  run(["--target", target, "--uninstall"]);
  const remaining = fs.readdirSync(path.join(target, ".github")).filter((name) => name.startsWith(".boost-"));
  if (remaining.length) throw new Error(`Uninstall left manifests behind: ${remaining.join(", ")}`);

  console.log("OK: installer dry-run, install, check, fallback, force and uninstall tests passed.");
} finally {
  fs.rmSync(target, { recursive: true, force: true });
}
