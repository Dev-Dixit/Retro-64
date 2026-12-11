// Optional standalone hardware integration check. Runs against both pinned
// cores without a UI harness. BROWSER_CHANNEL can select chrome or msedge.
import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5196 },
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || undefined,
  headless: true,
  args: [
    "--autoplay-policy=no-user-gesture-required",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0] + "emulator-frame.html");
  for (const [core, game] of [
    ["fceumm", "star-forager"],
    ["nestopia", "orbit-duo"],
  ]) {
    const result = await page.evaluate(
      async ({ core, game }) => {
        const { NesSession } = await import("/src/emulator/session.ts");
        const session = new NesSession(document.querySelector("#game"));
        const rom = await (await fetch("/games/" + game + ".nes")).blob();
        await session.start({ rom, name: game, core });
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const image = async () => {
          const shot = await session.screenshot();
          return Array.from(
            new Uint8Array(
              await crypto.subtle.digest("SHA-256", await shot.arrayBuffer()),
            ),
          ).join(",");
        };
        await wait(250);
        const initial = await image();
        const state = session.save();
        const key = game === "orbit-duo" ? "down" : "right";
        session.input(0, key, true);
        await wait(250);
        session.input(0, key, false);
        await wait(70);
        const moved = await image();
        let launched = true;
        if (game === "orbit-duo") {
          session.input(0, "start", true);
          await wait(120);
          session.input(0, "start", false);
          await wait(200);
          launched = (await image()) !== moved;
        }
        session.pause(true);
        const stopped = session.save();
        await wait(160);
        const sessionState = session.save();
        const paused = stopped.every((value, i) => value === sessionState[i]);

        session.pause(false);
        session.load(state);
        await wait(150);
        const restored = await image();
        session.reset();
        await wait(200);
        const reset = await image();
        session.destroy();
        return {
          input: moved !== initial,
          restored: restored === initial,
          reset: reset === initial,
          paused,
          launched,
        };
      },
      { core, game },
    );
    console.log(core, game, result);
    assert.ok(Object.values(result).every(Boolean));
  }
  const unsupported = await page.evaluate(async () => {
    const { NesSession } = await import("/src/emulator/session.ts");
    const bytes = new Uint8Array(
      await (await fetch("/games/star-forager.nes")).arrayBuffer(),
    );
    // NES 2.0 reserves twelve mapper bits. An unassigned board cannot boot.
    bytes[6] = 0xf0;
    bytes[7] = 0xf8;
    bytes[8] = 0x0f;
    const session = new NesSession(document.querySelector("#game"));
    try {
      await session.start({
        rom: new Blob([bytes]),
        name: "Unsupported board",
        core: "fceumm",
      });
      return "launched";
    } catch (e) {
      return String(e);
    } finally {
      session.destroy();
    }
  });
  console.log("Unsupported mapper", unsupported);
  assert.match(unsupported, /mapper|could not run|failed to start/i);
} finally {
  await browser.close();
  await server.close();
}
