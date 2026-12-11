import { importRom, readRom, type RomEntry } from "./library/storage";

// Seed only once per manifest entry. Deleting a bundled cartridge is persistent.
export async function installBundledGames() {
  const response = await fetch("/games/manifest.json");
  if (!response.ok)
    throw Error("The bundled cartridge manifest could not be opened.");
  const entries = (await response.json()) as { url: string; name: string; startup?: boolean }[];
  let startup: RomEntry | null = null;
  for (const entry of entries) {
    const url = new URL(entry.url, location.origin);
    if (url.origin !== location.origin)
      throw Error("Bundled cartridges must be hosted with the console.");
    const key = "retro64.seed.v1." + url.pathname;
    const seeded = localStorage.getItem(key);
    if (seeded && !entry.startup) continue;
    const file = await fetch(url);
    if (!file.ok) throw Error("Could not open " + entry.name + ".");
    const romFile = new File([await file.blob()], entry.name + ".nes");
    if (entry.startup) startup = await readRom(romFile);
    if (seeded) continue;
    try {
      await importRom(romFile);
    } catch (e) {
      if (
        !(
          e instanceof Error &&
          e.message === "This ROM is already in your library."
        )
      )
        throw e;
    }
    localStorage.setItem(key, "1");
  }
  return startup;
}
