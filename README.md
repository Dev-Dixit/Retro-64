# Retro64

Retro64 is a browser-based NES console for local cartridges. It ships two original homebrew ROMs. **Star Forager** is a single-game NROM cartridge. **Orbit Duo** is a bank-switched mapper-2 multicart with an executable selection menu.

## Run locally

Use Node.js 22.12 or newer with npm. From this directory:

```sh
npm ci
npm run dev
```

Open the local Vite URL and press **Start**. The install step prepares the pinned EmulatorJS 4.2.3 runtime and both NES cores in `public/emulator/`. If lifecycle scripts were disabled, run `node scripts/prepare-emulator.mjs` before starting or building. Emulator assets load from the same origin on demand. The library and gameplay work over plain HTTP on a local network. Use HTTPS or localhost for PWA installation and browser Gamepad API access.

**64-in-1** is the startup cartridge on both the dev server and static deployments. Press **Start** to open its built-in game menu. Its ROM is included in the production build with the project owner's stated distribution permission. **Star Forager** and **Orbit Duo** are available in the game library.

On a phone, **Press Start** opens fullscreen gameplay with your saved translucent touch controls. Use the sliders icon to edit the layout. Drag individual buttons in the preview, then adjust size, visibility, opacity, color or shape. Portrait and landscape layouts are saved separately in the current browser when you tap **Save layout**. Use the top-right exit button to return to the compact console or tap **Fullscreen** to reopen it. Browsers without native fullscreen use the available browser viewport.

## Play

- **Star Forager** uses the D-pad to steer a ship into stars. The score advances on collection. **Orbit Duo** opens its own menu. Use Up, Down or Select to choose a game and Start or A to enter. Reset uses the ROM's reset vector during play. Resetting while paused starts a fresh instance of the same cartridge, clearing any queued state-load command.
- **Load ROM** inserts an authorized, uncompressed iNES or NES 2.0 file. Drop a file onto the cartridge illustration for the same action. Press Start to execute it. A compatible multicart runs its built-in menu automatically. ROM bytes stay in the browser.
- **Game library** imports multiple files, detects duplicates by SHA-256, lists mapper and size, and supports favorites, recently played games, renaming, and deletion. Focus the numbered list, use Up/Down to select, Left/Right to page, and Enter to launch. The last played cartridge is selected on return.
- **Save slots** opens during a session. Four independent slots record full emulator snapshots and timestamps. Load, export, import or delete a snapshot here. A state must match the ROM hash, emulator core and runtime version. Battery-backed cartridge RAM is a separate emulator feature. Export important states before clearing site data.
- **Console settings** selects the core, volume, brightness, scanlines, curved corners and display geometry. Changing core ends the current session. The native pixel aspect, television aspect and integer scaling options apply to gameplay.
- **Input settings** remaps the keyboard, shortcuts and connected gamepads, sets player assignments, dead zones and touch vibration. Press a button on a connected controller to make it visible to the browser. The virtual controller's P1/P2 switch selects its player port. Turbo repeatedly pulses A or B while held.

| Input | Player 1 | Player 2 |
| --- | --- | --- |
| Movement | Arrow keys | W, A, S, D |
| A / B | X / Z | G / F |
| Start / Select | Enter / Right Shift | T / R |

With the console focused, Escape pauses/resumes, V toggles fullscreen, and F6/F7 save/load the selected slot. Switching away pauses gameplay. A game must implement second-controller input for two-player play.

## Build and verify

```sh
npm run lint
npx tsc --noEmit
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run preview
```

The Playwright suite tests the production build with a local preview server. On Windows it can use installed Edge. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to select another Chromium executable. For a separate core-level check, run `node scripts/verify-emulator.mjs`; the optional `BROWSER_CHANNEL` environment variable selects a local browser channel.

The production service worker precaches the shell, fonts and bundled cartridges. It caches each core and loader resource when used. Launch each desired core online at least once before playing offline. Installed PWA and storage retention depend on browser policy. Private windows and clearing site storage can remove cartridges and saves.

## Code and assets

- `src/App.tsx` owns console power, cartridge lifecycle, utility commands and dialogs. Zustand stores display preferences.
- `src/emulator/session.ts` owns one same-origin iframe per session, its ROM object URL, scaling observers and runtime input/state bridge. `public/emulator-frame.html` configures the documented EmulatorJS loader. Retro64's custom controls also require methods from the pinned GameManager implementation. Review that adapter and run the native checks before upgrading.
- `src/controller/` routes physical, keyboard and pointer input to both NES ports. Input changes update React only on button transitions.
- `src/library/` validates headers, manages IndexedDB transactions, and indexes snapshots by cartridge and core. Deleting a cartridge also deletes its local snapshots.
- `public/games/manifest.json` lists authorized, same-origin bundled cartridges. Entries contain a name and URL. First-use seeding leaves imported games and renamed entries intact. Source and a reproducible assembler for both original games are in `src/emulator/demo/`. Rebuild with `node src/emulator/demo/build.mjs`. The cartridge license is in `public/games/LICENSE.txt`.
- `scripts/draw-art.py` generates the original sleeve art and app icons using Python's standard library.
- `src/monetization.ts` defines a disabled service for future library, between-session or optional reward placements. The application includes no advertising scripts.
- Emulator integration references include the [official setup](https://emulatorjs.org/docs/getting-started/), [NES configuration](https://emulatorjs.org/docs/systems/nes-famicom/), [options](https://emulatorjs.org/docs/options/), and [versioned source](https://github.com/EmulatorJS/EmulatorJS/tree/v4.2.3).

## Static deployment

Serve the **contents of dist** at the root of an HTTPS origin. Only static hosting is needed. Use actual 404 responses for missing emulator assets. Cache hashed application assets long-term and revalidate the service worker, manifest, HTML and unversioned emulator files. Bump the runtime cache name when upgrading either core.

**Hostinger VPS with Nginx.** Build locally or in CI, then copy `dist/` into `/var/www/retro64/`. Point your domain at the VPS and provision its TLS certificate. Adapt `deploy/nginx.conf` with your domain, document root and certificate paths. Enable the configuration using your distribution's sites-enabled mechanism, run `nginx -t`, and reload Nginx. The sample config covers HTTPS redirection, WASM, SPA fallback and cache headers. The single-threaded WASM build runs without cross-origin isolation headers.

**Cloudflare Pages.** Import the source project, select the Vite preset, use the repository root, set the build command to `npm run build` and output directory to `dist`. Use the supported Node version and enable npm lifecycle scripts. Deploy the generated assets to the Pages origin. Direct upload of a locally built `dist` is also supported.

**Vercel.** Import the repository as a Vite project with install command `npm ci`, build command `npm run build`, and output directory `dist`. The console is a single-page root route. Keep its emulator, games and service-worker files accessible as static paths.

## Compatibility scope

The included mapper-2 multicart is the compatibility fixture. Original commercial 64-in-1 releases vary by board and mapper and require testing with an authorized dump. The current automated suite exercises Chromium-family browsers. Physical gamepads, two physical players, real touchscreen devices and other browser engines require hardware testing.

