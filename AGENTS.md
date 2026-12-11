# Retro64 development

Keep ROM execution local. Use the pinned EmulatorJS adapter for emulator changes. The original homebrew sources and compiled cartridges belong together. Regenerate them with `node src/emulator/demo/build.mjs` after source edits.

Before delivery, run lint, TypeScript, Vitest, the production build, and the Playwright suite against that build. For core upgrades, run the standalone emulator verification script too.

