// Builds the single file every consumer runs: skills/sdd-cli/scripts/specbound.mjs.
//
//   node cli/build.mjs          rebuild and write the bundle
//   node cli/build.mjs --check  rebuild in memory and fail if the committed bundle differs
//
// The output must be reproducible: CI rebuilds it and fails on any difference.
// Keep timestamps and absolute paths out of it.
import * as esbuild from "esbuild";
import * as fs from "node:fs";
import * as path from "node:path";
import * as url from "node:url";

const repo = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const outRel = "skills/sdd-cli/scripts/specbound.mjs";
const out = path.join(repo, outRel);
const check = process.argv.includes("--check");

const pkg = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8"));

const result = await esbuild.build({
  absWorkingDir: repo,
  entryPoints: ["cli/src/main.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  charset: "utf8",
  legalComments: "none",
  write: false,
  logLevel: "warning",
  banner: {
    js: "#!/usr/bin/env node\n// Generated from cli/src by cli/build.mjs. Do not edit: change cli/src and run `npm run bundle`.",
  },
  define: { __SPECBOUND_VERSION__: JSON.stringify(pkg.version) },
});

const text = result.outputFiles[0].text;

if (check) {
  let committed = null;
  try {
    committed = fs.readFileSync(out, "utf8");
  } catch {
    // reported below
  }
  if (committed === null) {
    console.error(`check:bundle: ${outRel} is missing. Run \`npm run bundle\` and commit it.`);
    process.exitCode = 1;
  } else if (committed !== text) {
    console.error(`check:bundle: ${outRel} does not match cli/src. Run \`npm run bundle\` and commit it.`);
    process.exitCode = 1;
  } else if ((fs.statSync(out).mode & 0o111) === 0) {
    console.error(`check:bundle: ${outRel} is not executable. Run \`npm run bundle\` and commit it.`);
    process.exitCode = 1;
  } else {
    console.log(`check:bundle: ${outRel} matches cli/src (version ${pkg.version}).`);
  }
} else {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, text);
  fs.chmodSync(out, 0o755);
  console.log(`build: wrote ${outRel} (version ${pkg.version}).`);
}
