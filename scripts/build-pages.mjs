// Статический интерфейс Next.js и отдельная серверная функция в одном проекте Pages.
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { join, resolve, extname, dirname, relative } from "node:path";
import { build } from "esbuild";
import { blake3 } from "@noble/hashes/blake3.js";
mkdirSync(".pages", { recursive: true });
const site = mkdtempSync(resolve(".pages/site-"));
const out = join(site, "out");
mkdirSync(join(site, "app"), { recursive: true });
for (const item of [
  "app/base.css",
  "app/layout.tsx",
  "app/icon.svg",
  "public/notes.png",
  ...readdirSync("components")
    .filter((file) => /\.(tsx?|css)$/.test(file))
    .map((file) => join("components", file)),
  "lib/meeting.ts",
  "lib/documents.ts",
  "lib/history.ts",
  "lib/edits.ts",
]) {
  const to = join(site, item);
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, readFileSync(item));
}
writeFileSync(
  join(site, "app/page.tsx"),
  'import Workspace from "@/components/Workspace"; export default function Page(){return <Workspace demo={false}/>;}',
);
writeFileSync(
  join(site, "next.config.mjs"),
  'export default {output:"export",outputFileTracingRoot:process.cwd(),images:{unoptimized:true},devIndicators:false,poweredByHeader:false};',
);
writeFileSync(
  join(site, "tsconfig.json"),
  JSON.stringify({
    extends: "../../tsconfig.json",
    compilerOptions: { paths: { "@/*": ["./*"] } },
    include: [
      "app/**/*.tsx",
      "components/**/*.tsx",
      "lib/**/*.ts",
      "next-env.d.ts",
    ],
    exclude: ["node_modules"],
  }),
);
const next = spawnSync(
  process.execPath,
  ["node_modules/next/dist/bin/next", "build", site, "--webpack"],
  { stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } },
);
if (next.status !== 0) process.exit(1);
await build({
  entryPoints: ["cloudflare/pages.ts"],
  outfile: ".pages/function.mjs",
  bundle: true,
  format: "esm",
  platform: "browser",
  conditions: ["workerd", "worker", "browser"],
  external: ["node:*"],
  minify: true,
  target: "es2022",
  legalComments: "none",
});
const manifest = {};
const files = [];
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
};
for (const entry of readdirSync(out, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile()) continue;
  const full = join(entry.parentPath, entry.name);
  const path = full.slice(out.length).replaceAll("\\", "/");
  const ext = extname(path);
  if (!types[ext]) throw Error("Unexpected asset " + path);
  const value = readFileSync(full);
  const key = Buffer.from(
    blake3(Buffer.from(value.toString("base64") + ext.slice(1))),
  )
    .toString("hex")
    .slice(0, 32);
  manifest[path] = key;
  files.push({ path, key, size: value.length, contentType: types[ext] });
}
writeFileSync(
  ".pages/assets.json",
  JSON.stringify({
    directory: relative(process.cwd(), out).replaceAll("\\", "/"),
    manifest,
    files,
  }),
);
console.log("Prepared", files.length, "assets for Cloudflare Pages");
