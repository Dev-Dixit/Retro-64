import { useState, useEffect, useRef } from "react";
import {
  Gamepad2,
  LibraryBig,
  Settings2,
  Volume2,
  VolumeX,
  Power,
  RotateCcw,
  Maximize,
  Minimize,
  SlidersHorizontal,
  Monitor,
  Upload,
  Play,
  Pause,
  Save,
  Keyboard,
  HardDrive,
  ChevronRight,
  Disc3,
  Camera,
  Download,
  Trash2,
  Joystick,
  Layers3,
} from "lucide-react";
import { EMULATOR_VERSION, NesSession } from "./emulator/session";
import { Controller, ControlSettings, useConsoleInput } from "./controller";
import { TouchLayoutEditor } from "./controller/TouchLayoutEditor";
import { layoutKey, readTouchLayouts, type Orientation } from "./controller/touchLayouts";
import "./controller/touchLayout.css";
import {
  LibraryPanel,
  importRom,
  listRoms,
  markPlayed,
  putState,
  getState,
  listStates,
  importState,
  exportState,
  deleteState,
  type RomEntry,
  type SavedState,
} from "./library";
import { useSettings } from "./settings";
import { installBundledGames } from "./bundled";
import { Modal } from "./Modal";

const version = EMULATOR_VERSION;
type Phase = "ready" | "loading" | "running" | "paused" | "off" | "error";
type Panel = "library" | "settings" | "controls" | "saves" | null;
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function App() {
  const options = useSettings(),
    [panel, setPanel] = useState<Panel>(null),
    [phase, setPhase] = useState<Phase>("ready");
  const [rom, setRom] = useState<RomEntry | null>(null),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [slot, setSlot] = useState(0),
    [states, setStates] = useState<SavedState[]>([]);
  const [touchFullscreen, setTouchFullscreen] = useState(false);
  const [editingLayout, setEditingLayout] = useState(false);
  const resumeAfterLayout = useRef(false);
  const [touchLayouts, setTouchLayouts] = useState(readTouchLayouts);
  const [orientation, setOrientation] = useState<Orientation>(() =>
    matchMedia("(orientation: landscape)").matches ? "landscape" : "portrait",
  );
  const frame = useRef<HTMLDivElement>(null),
    display = useRef<HTMLDivElement>(null),
    consoleRef = useRef<HTMLElement>(null),
    file = useRef<HTMLInputElement>(null);
  const session = useRef<NesSession | null>(null),
    epoch = useRef(0);
  const active = phase === "running" || phase === "paused",
    powered = phase !== "off",
    title = rom?.name ?? "No cartridge",
    isDemo = rom?.name === "Star Forager";
  function fail(e: unknown) {
    setNotice(e instanceof Error ? e.message : String(e));
  }
  useEffect(() => {
    let live = true;
    (async () => {
      consoleRef.current?.focus({ preventScroll: true });
      const startup = await installBundledGames().catch((error: unknown) => {
        if (live) fail(error);
        return null;
      });
      const rows = await listRoms();
      const recent = rows
        .filter((r) => r.lastPlayed)
        .sort((a, b) => b.lastPlayed! - a.lastPlayed!)[0];
      const first =
        rows.find((r) => r.hash === startup?.hash) ?? startup ??
        recent ?? rows.find((r) => r.name === "Star Forager") ?? rows[0] ?? null;
      if (live) setRom((current) => current ?? first);
    })().catch(fail);
    return () => {
      live = false;
      session.current?.destroy();
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 4800);
    return () => clearTimeout(id);
  }, [notice]);
  useEffect(() => {
    session.current?.volume(options.muted ? 0 : options.volume);
  }, [options.volume, options.muted]);
  function stop(next: Phase) {
    epoch.current++;
    input.release();
    session.current?.destroy();
    session.current = null;
    setPhase(next);
  }
  async function launch(pick?: RomEntry, reset = false) {
    const entry = pick ?? rom;
    if (!entry) { open("library"); return; }
    stop("loading");
    const ticket = epoch.current;
    setPanel(null);
    setError("");
    try {
      if (ticket !== epoch.current) return;
      setRom(entry);
      const next = new NesSession(frame.current!);
      session.current = next;
      await next.start({
        rom: entry.blob,
        name: entry.name,
        hash: entry.hash,
        core: options.core,
        volume: options.muted ? 0 : options.volume,
      });
      if (ticket !== epoch.current) return;
      setPhase("running");
      if (reset) setNotice("Console reset.");
      consoleRef.current?.focus({ preventScroll: true });
      await markPlayed(entry.hash).catch(fail);
    } catch (e) {
      if (ticket === epoch.current) {
        stop("error");
        setError(e instanceof Error ? e.message : String(e));
      }
    }
  }
  function pause() {
    if (!active) return;
    input.release();
    session.current?.pause(phase === "running");
    setPhase(phase === "running" ? "paused" : "running");
    consoleRef.current?.focus({ preventScroll: true });
  }
  function open(p: Panel) {
    if (phase === "running") pause();
    setPanel(p);
  }
  useEffect(() => {
    function syncFullscreen() {
      if (document.fullscreenElement !== consoleRef.current) setTouchFullscreen(false);
    }
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);
  useEffect(() => {
    const media = matchMedia("(orientation: landscape)");
    const update = () => setOrientation(media.matches ? "landscape" : "portrait");
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  function editLayout() {
    resumeAfterLayout.current = phase === "running";
    if (phase === "running") pause();
    setPanel(null);
    setEditingLayout(true);
  }
  function closeLayout() {
    setEditingLayout(false);
    if (resumeAfterLayout.current && phase === "paused") pause();
    resumeAfterLayout.current = false;
  }
  async function fullscreen() {
    try {
      if (touchFullscreen || document.fullscreenElement) {
        if (document.fullscreenElement) await document.exitFullscreen();
        setTouchFullscreen(false);
      } else if (matchMedia("(pointer: coarse)").matches) {
        const stage = consoleRef.current!;
        setTouchFullscreen(true);
        stage.focus({ preventScroll: true });
        // The fixed viewport also works when the browser cannot fullscreen an element.
        await stage.requestFullscreen?.().catch(() => {});
      } else {
        await display.current!.requestFullscreen();
      }
    } catch (e) {
      fail(e);
    }
  }
  async function save(load = false) {
    const current = session.current;
    if (!active || !current || !rom) return;
    try {
      if (load) {
        const state = await getState(rom.hash, options.core, version, slot);
        if(current !== session.current)return;
        if (!state) throw Error("This save slot is empty.");
        current.load(state.data);
      } else
        await putState(
          rom.hash,
          options.core,
          version,
          slot,
          current.save(),
        );
      if(current !== session.current)return;
      setNotice(load ? "Save state loaded." : "Game saved.");
      setStates(await listStates(rom.hash));
    } catch (e) {
      fail(e);
    }
  }
  const input = useConsoleInput({
    enabled: !panel && !editingLayout && powered,
    focusRef: consoleRef,
    onButton: (player, button, pressed) => {
      if (phase === "running") session.current?.input(player, button, pressed);
      else if (pressed && button === "start") {
        if (phase === "paused") pause();
        else if (phase === "ready" || phase === "error") void launch();
      }
    },
    onShortcut: (a) => {
      if (a === "pause") pause();
      if (a === "fullscreen") void fullscreen();
      if (a === "save" || a === "load") void save(a === "load");
    },
  });
  useEffect(() => {
    const hide = () => {
      if (document.hidden && phase === "running") {
        session.current?.pause(true);
        setPhase("paused");
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [phase]);
  useEffect(() => {
    if (panel === "saves" && rom)
      listStates(rom.hash).then(setStates).catch(fail);
  }, [panel, rom]);
  async function insert(f: File) {
    try {
      const entry = await importRom(f);
      stop("ready");
      setRom(entry);
      setNotice("Cartridge inserted. Press Start to play.");
    } catch (e) {
      fail(e);
    }
  }
  const chosen = states.find(
    (s) => s.hash === rom?.hash && s.core === options.core && s.version === version && s.slot === slot,
  );
  return (
    <div className="shell">
      <header className="mast">
        <div className="mast-inner">
          <a className="wordmark" href="./" aria-label="Retro64 home">
            <span className="mark">
              <i />
              <i />
              <i />
            </span>
            RETRO<b>64</b>
          </a>
          <nav>
            <button
              className={panel !== "library" ? "selected" : ""}
              onClick={() => setPanel(null)}
            >
              <Gamepad2 />
              Console
            </button>
            <button
              className={panel === "library" ? "selected" : ""}
              onClick={() => open("library")}
            >
              <LibraryBig />
              Library
            </button>
          </nav>
          <div className="mast-end">
            <span className="system">
              <i className={"led " + (!powered ? "dark" : "")} />
              {powered ? "System online" : "System offline"}
            </span>
            <button
              className="icon"
              aria-label="Settings"
              onClick={() => open("settings")}
            >
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      <main className={touchFullscreen ? "touch-fullscreen" : active ? "playing" : ""} ref={consoleRef} tabIndex={-1}>
        <div className="page-heading">
          <div className="eyebrow">
            <span className="red-line" /> RETRO64 ENTERTAINMENT SYSTEM
          </div>
          <h1>
            Console room<span>.</span>
          </h1>
        </div>
        <div className="workspace">
          <div className="primary">
            <section className="television" aria-label="Television">
              <i className="screw tl" />
              <i className="screw tr" />
              <div className="tv-heading">
                <span>
                  <Monitor size={15} /> VIDEO OUTPUT
                </span>
                <span>
                  NTSC <i className="divider" /> CH 03
                </span>
              </div>
              <div className="bezel" ref={display}>
                <div
                  className={
                    "screen " +
                    (options.scanlines ? "scan " : "") +
                    (options.curve ? "curve " : "") +
                    "aspect-" +
                    options.aspect
                  }
                  style={{ filter: "brightness(" + options.brightness + ")" }}
                >
                  <div
                    className={
                      "emulator " +
                      (!active && phase !== "loading" ? "hidden" : "")
                    }
                    ref={frame}
                  />
                  {phase === "ready" && !rom && <div className="overlay"><strong>Insert cartridge</strong><button onClick={()=>open("library")}>Open game library</button></div>}
                  {phase === "ready" && rom && (
                    <div
                      className={
                        "title-screen " + (!isDemo ? "custom-rom" : "")
                      }
                    >
                      <div className="title-copy">
                        <small>
                          {isDemo ? "ORIGINAL HOMEBREW" : "LOADED CARTRIDGE"}
                        </small>
                        <h2>
                          {isDemo ? (
                            <>
                              STAR
                              <br />
                              FORAGER
                            </>
                          ) : (
                            title
                          )}
                        </h2>
                        <button className="start" onClick={() => launch()}>
                          <Play size={13} fill="currentColor" /> PRESS START
                        </button>
                      </div>
                    </div>
                  )}
                  {(phase === "error" ||
                    phase === "off" ||
                    phase === "loading" ||
                    phase === "paused") && (
                    <div
                      className={"overlay " + (phase === "paused" ? "dim" : "")}
                    >
                      <strong>
                        {
                          (
                            {
                              error: "Cartridge error",
                              off: "Power off",
                              loading: "Reading cartridge…",
                              paused: "Paused",
                            } as Record<string, string>
                          )[phase]
                        }
                      </strong>
                      {phase === "error" && (
                        <>
                          <p>{error}</p>
                          <button onClick={() => launch()}>Retry</button>
                        </>
                      )}
                      {phase === "paused" && (
                        <button onClick={pause}>Resume game</button>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="tv-foot">
                <span className="tv-brand">
                  R64<span>VISION</span>
                </span>
                <div className="vents" />
                <span className="power-lamp">
                  <i className={"led " + (!powered ? "dark" : "")} />
                  POWER
                </span>
              </div>
            </section>
            <div className="pad-heading">
              <span>
                <Joystick size={15} /> CONTROLLER
              </span>
              <div className="pad-heading-actions">
                <button onClick={editLayout}><SlidersHorizontal size={15} /> Touch layout</button>
                <button onClick={() => open("controls")}><Keyboard size={15} /> Input settings</button>
              </div>
            </div>
            <Controller input={input} overlay={touchFullscreen ? touchLayouts[orientation] : undefined} />
          </div>
          <aside>
            <section className="bay">
              <h2>
                <Layers3 size={19} />
                Cartridge bay
              </h2>
              <div
                className="cart-stage"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files[0];
                  if (f) void insert(f);
                }}
              >
                <div className="physical-cart">
                  <div className="ribs" />
                  <div className={"cart-art " + (!isDemo ? "custom-rom" : "")}>
                    <span>{title}</span>
                    <small>RETRO64 GAME PAK</small>
                  </div>
                  <div className="cart-indent" />
                </div>
                <div className="cart-shadow" />
              </div>
              <div className="cart-info">
                <div>
                  <small>INSERTED CARTRIDGE</small>
                  <h3>{title}</h3>
                </div>
                <span className="tag">NES</span>
              </div>
              <input
                ref={file}
                type="file"
                accept=".nes"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void insert(f);
                  e.target.value = "";
                }}
              />
              <button
                className="primary-btn"
                onClick={() => file.current?.click()}
              >
                <Upload size={16} />
                Load ROM
              </button>
              <button className="secondary-btn" onClick={() => open("library")}>
                <LibraryBig size={16} />
                Game library
                <ChevronRight size={15} />
              </button>
            </section>
            <section className="utility">
              <h2>
                <Settings2 size={18} />
                Console controls
              </h2>
              <div className="tool-grid">
                <button onClick={() => stop(powered ? "off" : "ready")}>
                  <Power />
                  {powered ? "Power" : "Power on"}
                </button>
                <button
                  disabled={!powered}
                  onClick={() => {
                    if (phase === "paused" && rom) {
                      // A paused core can still have a pending state-load command.
                      // Restart its frame so that command cannot undo this reset.
                      void launch(rom, true);
                    } else if (active) {
                      input.release();
                      session.current?.reset();
                      session.current?.pause(false);
                      setPhase("running");
                      setNotice("Console reset.");
                    } else void launch();
                  }}
                >
                  <RotateCcw />
                  Reset
                </button>
                <button
                  onClick={() => options.update({ muted: !options.muted })}
                >
                  {options.muted ? <VolumeX /> : <Volume2 />}
                  {options.muted ? "Unmute" : "Sound"}
                </button>
                <button onClick={fullscreen}>
                  <Maximize />
                  Fullscreen
                </button>
              </div>
              {active && (
                <div className="game-tools">
                  <button onClick={pause}>
                    {phase === "paused" ? <Play /> : <Pause />}
                    {phase === "paused" ? "Resume" : "Pause"}
                  </button>
                  <button onClick={() => open("saves")}>
                    <Save />
                    Save slots
                  </button>
                  <button
                    aria-label="Capture screenshot"
                    onClick={() =>
                      session.current
                        ?.screenshot()
                        .then((b) => download(b, title + ".png"))
                        .catch(fail)
                    }
                  >
                    <Camera />
                  </button>
                </div>
              )}
            </section>
            <section className="key-guide">
              <h2>
                <Keyboard size={16} />
                Keyboard guide
              </h2>
              <div>
                <span>Move</span>
                <kbd>
                  {(["up", "left", "down", "right"] as const)
                    .map((k) =>
                      input.settings.keys[0][k]
                        .replace("ArrowUp", "↑")
                        .replace("ArrowDown", "↓")
                        .replace("ArrowLeft", "←")
                        .replace("ArrowRight", "→")
                        .replace("Key", ""),
                    )
                    .join(" ")}
                </kbd>
              </div>
              <div>
                <span>A / B</span>
                <kbd>
                  {[input.settings.keys[0].a, input.settings.keys[0].b]
                    .map((k) => k.replace("Key", ""))
                    .join(" / ")}
                </kbd>
              </div>
              <div>
                <span>Start</span>
                <kbd>{input.settings.keys[0].start}</kbd>
              </div>
            </section>
          </aside>
        </div>
        {touchFullscreen && (
          <div className="touch-fullscreen-tools" aria-label="Fullscreen controls">
            <button onClick={editLayout} aria-label="Edit touch layout">
              <SlidersHorizontal size={19} />
            </button>
            {active && (
              <button onClick={pause} aria-label={phase === "paused" ? "Resume" : "Pause"}>
                {phase === "paused" ? <Play size={19} /> : <Pause size={19} />}
              </button>
            )}
            <button onClick={fullscreen} aria-label="Exit fullscreen">
              <Minimize size={19} />
            </button>
          </div>
        )}
        {editingLayout && (
          <Modal title="Touch layout" className="layout-dialog" onClose={closeLayout}>
            <TouchLayoutEditor saved={touchLayouts} orientation={orientation}
              onCancel={closeLayout}
              onSave={(layouts) => {
                localStorage.setItem(layoutKey, JSON.stringify(layouts));
                setTouchLayouts(layouts);
                closeLayout();
                setNotice("Touch layout saved.");
              }}
            />
          </Modal>
        )}
        {touchFullscreen && notice && !editingLayout && (
          <div className="toast touch-toast" role="status">{notice}</div>
        )}
        <footer>
          <span>
            <Disc3 size={14} /> RETRO64 <b>/</b> 8-BIT CONSOLE
          </span>
          <span>
            <HardDrive size={13} /> LOCAL STORAGE
          </span>
        </footer>
      </main>
      {panel && (
        <Modal
          title={
            {
              library: "Game library",
              settings: "Console settings",
              controls: "Input settings",
              saves: "Save states",
            }[panel]
          }
          onClose={() => setPanel(null)}
        >
          {panel === "library" && (
            <LibraryPanel
              onChange={() => {
                void listRoms()
                  .then((rows) => {
                    if (rom) {
                      const current = rows.find((r) => r.hash === rom.hash);
                      if (current) setRom(current);
                      else {
                        stop("ready");
                        setRom(rows[0] ?? null);
                        
                      }
                    }
                  })
                  .catch(fail);
              }}
              onLaunch={(entry) => void launch(entry)}
            />
          )}
          {panel === "controls" && <ControlSettings input={input} onEditLayout={editLayout} />}
          {panel === "settings" && (
            <div className="settings-list">
              <label>
                Emulation core
                <select
                  value={options.core}
                  onChange={(e) => {
                    stop("ready");
                    options.update({
                      core: e.target.value as typeof options.core,
                    });
                  }}
                >
                  <option value="fceumm">FCEUmm</option>
                  <option value="nestopia">Nestopia</option>
                </select>
              </label>
              <label>
                Display mode
                <select
                  value={options.aspect}
                  onChange={(e) =>
                    options.update({
                      aspect: e.target.value as typeof options.aspect,
                    })
                  }
                >
                  <option value="original">Original</option>
                  <option value="tv">4:3 television</option>
                  <option value="pixel">Integer scaling</option>
                </select>
              </label>
              <label>
                Volume
                <input
                  aria-label="Volume"
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={options.muted ? 0 : options.volume}
                  onChange={(e) =>
                    options.update({ muted: false, volume: +e.target.value })
                  }
                />
              </label>
              <label>
                Brightness
                <input
                  type="range"
                  min=".6"
                  max="1.4"
                  step=".05"
                  value={options.brightness}
                  onChange={(e) =>
                    options.update({ brightness: +e.target.value })
                  }
                />
              </label>
              <label>
                CRT scanlines
                <input
                  type="checkbox"
                  checked={options.scanlines}
                  onChange={(e) =>
                    options.update({ scanlines: e.target.checked })
                  }
                />
              </label>
              <label>
                Curved screen edges
                <input
                  type="checkbox"
                  checked={options.curve}
                  onChange={(e) => options.update({ curve: e.target.checked })}
                />
              </label>
              <button
                className="secondary-btn"
                onClick={() => setPanel("controls")}
              >
                <Keyboard />
                Configure controls
              </button>
            </div>
          )}
          {panel === "saves" && rom && (
            <div className="settings-list">
              <label>
                Save slot
                <select value={slot} onChange={(e) => setSlot(+e.target.value)}>
                  {[0, 1, 2, 3].map((n) => (
                    <option value={n} key={n}>
                      Slot {n + 1}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                {chosen
                  ? "Saved " + new Date(chosen.savedAt).toLocaleString()
                  : "Empty slot"}
              </p>
              <button className="secondary-btn" onClick={() => save()}>
                <Save />
                Save here
              </button>
              <button
                className="secondary-btn"
                disabled={!chosen}
                onClick={() => save(true)}
              >
                <Play />
                Load state
              </button>
              <button
                className="secondary-btn"
                disabled={!chosen}
                onClick={() =>
                  chosen && download(exportState(chosen), title + ".r64save")
                }
              >
                <Download />
                Export file
              </button>
              <label>
                Import save
                <input
                  type="file"
                  accept=".r64save"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      try {
                        await importState(
                          f,
                          rom.hash,
                          options.core,
                          version,
                          slot,
                        );
                        setStates(await listStates(rom.hash));
                      } catch (err) {
                        fail(err);
                      }
                  }}
                />
              </label>
              <button
                className="secondary-btn"
                disabled={!chosen}
                onClick={async () => {
                  try {
                    await deleteState(rom.hash, options.core, version, slot);
                    setStates(await listStates(rom.hash));
                  } catch (e) {
                    fail(e);
                  }
                }}
              >
                <Trash2 />
                Delete state
              </button>
            </div>
          )}
          {notice && (
            <div role="status" className="inline-notice">
              {notice}
            </div>
          )}
        </Modal>
      )}
      {notice && !panel && !touchFullscreen && !editingLayout && (
        <div className="toast" role="status" onClick={() => setNotice("")}>
          {notice}
        </div>
      )}
    </div>
  );
}
