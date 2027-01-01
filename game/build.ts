// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdir, rm } from "node:fs/promises";
import { version } from "../package.json";

const revision = (await Bun.$`git rev-parse HEAD`.text()).trim();
const { RELEASE_TAG, SOURCE_REVISION } = process.env;
if (RELEASE_TAG || SOURCE_REVISION) {
  if (RELEASE_TAG !== `v${version}` || SOURCE_REVISION !== revision) {
    throw new Error("The release tag and source revision must match package.json and Git HEAD");
  }
}
const displayVersion = RELEASE_TAG ? version : `${version}-dev+g${revision.slice(0, 12)}`;
const outdir = "dist/1000km";

function digest(bytes: string | Uint8Array) {
  return new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
}

const wasm = await Bun.file("target/wasm32-unknown-unknown/release/rally.wasm").bytes();
const wasmName = `rally-${digest(wasm).slice(0, 16)}.wasm`;
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
await Bun.build({
  entrypoints: ["game/index.html"],
  outdir,
  minify: true,
  publicPath: "./",
  define: {
    __VERSION__: JSON.stringify(displayVersion),
    __REVISION__: JSON.stringify(revision),
    __WASM_URL__: JSON.stringify("./" + wasmName),
  },
});
await Bun.write(`${outdir}/${wasmName}`, wasm);
for (const name of ["icon-192.png", "icon-512.png"]) {
  await Bun.write(`${outdir}/${name}`, Bun.file("game/" + name));
}
await Bun.write(`${outdir}/LICENSE`, Bun.file("LICENSE"));
const notices = Bun.file("THIRD-PARTY.txt");
if (await notices.exists()) await Bun.write(`${outdir}/THIRD-PARTY.txt`, notices);

// Freeze the exact bytes that the service worker may serve as a single offline build.
const assets: Record<string, string> = {};
const names = [...new Bun.Glob("**/*").scanSync({ cwd: outdir, onlyFiles: true })].sort();
for (const name of names) {
  const relative = name === "index.html" ? "./" : "./" + name;
  assets[relative] = digest(await Bun.file(`${outdir}/${name}`).bytes());
}
const manifest = JSON.stringify(assets);
const worker = await Bun.file("game/sw.ts").text();
await Bun.build({
  entrypoints: ["game/sw.ts"],
  outdir,
  minify: true,
  define: {
    __ASSETS__: manifest,
    __CACHE_ID__: JSON.stringify(digest(manifest + worker)),
  },
});
console.log(`1000km ${displayVersion} · ${names.length} offline assets`);
