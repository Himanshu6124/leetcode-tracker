import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const out = path.join(root, "dist");
fs.mkdirSync(out, { recursive: true });

const include = new Set([
  "manifest.json",
  "background.js",
  "popup.html",
  "popup.css",
  "popup.js",
  "privacy.html",
  "icons/icon-16.png",
  "icons/icon-32.png",
  "icons/icon-48.png",
  "icons/icon-128.png",
]);

const zipName = "leetcode-daily-tracker.zip";
const zipPath = path.join(out, zipName);

// Use system zip if present.
if (!commandExists("zip")) {
  console.error("zip command not found. Install zip or package manually.");
  process.exit(1);
}

// Create a temp staging directory to ensure the zip has a clean top-level structure.
const staging = path.join(out, "staging");
fs.rmSync(staging, { recursive: true, force: true });
fs.mkdirSync(staging, { recursive: true });

for (const rel of include) {
  const src = path.join(root, rel);
  if (!fs.existsSync(src)) {
    console.error(`Missing required file: ${rel}`);
    process.exit(1);
  }
  const dst = path.join(staging, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

// eslint-disable-next-line no-console
console.log("Staging complete:", staging);

const args = ["-r", zipPath, "."];
const res = spawnSync("zip", args, { cwd: staging, stdio: "inherit" });
if (res.status !== 0) {
  process.exit(res.status ?? 1);
}

fs.rmSync(staging, { recursive: true, force: true });
console.log("Created:", zipPath);

function commandExists(cmd) {
  try {
    const which = spawnSync("which", [cmd], { stdio: "ignore" });
    return which.status === 0;
  } catch {
    return false;
  }
}
