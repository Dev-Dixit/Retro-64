import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";

// The npm package ships upstream sources. Bundle in the loader's own script
// order so a production launch never needs a CDN or a fallback request.
const upstream = resolve("node_modules/@emulatorjs/emulatorjs");
const data = join(upstream, "data");
const output = resolve("public/emulator");
await mkdir(join(output, "cores/reports"), { recursive: true });
const scripts = [
  "emulator",
  "nipplejs",
  "shaders",
  "storage",
  "gamepad",
  "GameManager",
  "socket.io.min",
  "compression",
];
const sources = await Promise.all(
  scripts.map((name) => readFile(join(data, "src", name + ".js"), "utf8")),
);
// Retro64's pinned, offline distribution skips upstream's localhost-only CDN
// update probe. A release that changes this hook needs a new adapter review.
const updateProbe =
  'if (this.debug || (window.location && ["localhost", "127.0.0.1"].includes(location.hostname))) this.checkForUpdates();';
if (!sources[0].includes(updateProbe))
  throw Error("Unexpected EmulatorJS source. Verify the pinned version.");
sources[0] = sources[0].replace(
  updateProbe,
  "/* Retro64: self-hosted build; version is pinned by npm. */",
);
await writeFile(join(output, "emulator.min.js"), sources.join("\n;\n"));
for (const [from, to] of [
  ["loader.js", "loader.js"],
  ["version.json", "version.json"],
  ["emulator.css", "emulator.min.css"],
  ["compression", "compression"],
  ["localization/en-US.json", "localization/en-US.json"],
]) {
  await cp(join(data, from), join(output, to), { recursive: true });
}
await cp(join(upstream, "LICENSE"), join(output, "LICENSE"));
for (const core of ["fceumm", "nestopia"]) {
  const dir = resolve("node_modules/@emulatorjs/core-" + core);
  await cp(join(dir, "README.md"), join(output, "cores", core + "-SOURCE.md"));
  for (const suffix of ["-wasm.data", "-legacy-wasm.data"]) {
    await cp(join(dir, core + suffix), join(output, "cores", core + suffix));
  }
  await cp(
    join(dir, "reports", core + ".json"),
    join(output, "cores/reports", core + ".json"),
  );
}
