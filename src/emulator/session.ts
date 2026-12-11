export type Core = "fceumm" | "nestopia";
export const EMULATOR_VERSION = "4.2.3";
const buttons = {
  b: 0,
  select: 2,
  start: 3,
  up: 4,
  down: 5,
  left: 6,
  right: 7,
  a: 8,
} as const;
export type NesButton = keyof typeof buttons;
interface Options {
  rom: Blob;
  name: string;
  core: Core;
  volume?: number;
  hash?: string;
}
// Bound to the pinned 4.2.3 GameManager.js and emulator.js implementations.
// All cross-frame calls stay here so a future runtime upgrade has one boundary.
interface Runtime {
  Module?: { AL?: { currentCtx?: { audioCtx?: AudioContext } } };
  gameManager: {
    restart(): void;
    simulateInput(player: number, index: number, value: number): void;
    getState(): Uint8Array;
    loadState(state: Uint8Array): void;
    screenshot(): Promise<Uint8Array>;
    getVideoDimensions(dimension: "width" | "height" | "aspect"): number;
  };
  pause(): void;
  play(): void;
  setVolume(value: number): void;
  callEvent(event: "exit"): void;
}
interface PlayerWindow extends Window {
  EJS_emulator?: Runtime;
  bootRetro64(
    options: Omit<Options, "rom"> & { url: string },
    ready: () => void,
    fail: (msg: string) => void,
  ): void;
}

export class NesSession {
  private frame?: HTMLIFrameElement;
  private url?: string;
  private cancel?: () => void;
  private runtime?: Runtime;
  private sizeObserver?: ResizeObserver;
  private modeObserver?: MutationObserver;
  private container: HTMLElement;
  constructor(container: HTMLElement) {
    this.container = container;
  }

  start({ rom, ...options }: Options): Promise<void> {
    this.destroy();
    const frame = document.createElement("iframe");
    this.frame = frame;
    frame.title = "NES game display";
    frame.tabIndex = -1;
    frame.allow = "autoplay";
    frame.style.cssText =
      "position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:100%;height:100%;display:block;border:0;pointer-events:none";
    const url = URL.createObjectURL(rom);
    this.url = url;
    return new Promise((resolve, reject) => {
      const fail = (reason: string) => {
        if (frame !== this.frame) return;
        clearTimeout(timeout);
        this.cancel = undefined;
        this.destroy();
        reject(new Error(reason));
      };
      const timeout = window.setTimeout(
        () =>
          fail(
            "The NES core timed out. Check graphics support and try the alternative core.",
          ),
        45000,
      );
      this.cancel = () => {
        clearTimeout(timeout);
        reject(new DOMException("Session closed", "AbortError"));
      };
      frame.onload = () => {
        try {
          const player = frame.contentWindow as PlayerWindow;
          player.bootRetro64(
            { ...options, url },
            () => {
              if (frame !== this.frame) return;
              clearTimeout(timeout);
              this.cancel = undefined;
              this.runtime = player.EJS_emulator;
              // RetroArch can fall back to its 320x240 dummy core even though
              // EmulatorJS fires its start event. Real NES cores expose native
              // NES dimensions or a serializable core state.
              const manager = this.runtime?.gameManager;
              if (
                manager?.getVideoDimensions("width") === 320 &&
                manager.getVideoDimensions("height") === 240
              ) {
                try {
                  manager.getState();
                } catch {
                  fail(
                    "The core could not run this cartridge. Its mapper may be unsupported. Try the alternative core or check the ROM file.",
                  );
                  return;
                }
              }
              this.observeDisplay();
              resolve();
            },
            fail,
          );
        } catch (error) {
          fail(String(error));
        }
      };
      frame.src = new URL("emulator-frame.html", document.baseURI).href;
      this.container.appendChild(frame);
    });
  }
  private observeDisplay() {
    const screen = this.container.closest(".screen");
    const resize = () => {
      const frame = this.frame;
      const core = this.runtime?.gameManager;
      if (!frame || !core) return;
      const width = core.getVideoDimensions("width") || 256;
      const height = core.getVideoDimensions("height") || 240;
      const ratio = core.getVideoDimensions("aspect") || 4 / 3;
      const targetWidth = screen?.classList.contains("aspect-tv")
        ? (height * 4) / 3
        : width;
      const scale = Math.min(
        this.container.clientWidth / targetWidth,
        this.container.clientHeight / height,
      );
      if (!scale) return;
      const integerScale =
        Math.floor(scale * devicePixelRatio) / devicePixelRatio;
      const displayScale =
        screen?.classList.contains("aspect-pixel") && integerScale > 0
          ? integerScale
          : scale;
      // Give RetroArch its expected viewport and adjust pixel aspect only once,
      // outside its renderer. This avoids centered black bars inside black bars.
      frame.style.width = height * ratio * displayScale + "px";
      frame.style.maxWidth = "none";
      frame.style.height = height * displayScale + "px";
      frame.style.transform =
        "translate(-50%, -50%) scaleX(" + targetWidth / (height * ratio) + ")";
    };
    this.sizeObserver = new ResizeObserver(resize);
    this.sizeObserver.observe(this.container);
    if (screen) {
      this.modeObserver = new MutationObserver(resize);
      this.modeObserver.observe(screen, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }
    resize();
  }
  input(player: 0 | 1, button: NesButton, pressed: boolean) {
    if (pressed) {
      const audio = this.runtime?.Module?.AL?.currentCtx?.audioCtx;
      if (audio?.state === "suspended") void audio.resume().catch(() => {});
    }
    this.runtime?.gameManager.simulateInput(
      player,
      buttons[button],
      Number(pressed),
    );
  }
  reset() {
    this.runtime?.gameManager.restart();
  }
  pause(paused: boolean) {
    if (paused) this.runtime?.pause();
    else this.runtime?.play();
  }
  volume(value: number) {
    this.runtime?.setVolume(Math.min(1, Math.max(0, value)));
  }
  save() {
    if (!this.runtime) throw new Error("Start a game before saving.");
    return new Uint8Array(this.runtime.gameManager.getState());
  }
  load(data: Uint8Array) {
    if (!this.runtime) throw new Error("Start a game before loading a save.");
    this.runtime.gameManager.loadState(data);
  }
  screenshot(): Promise<Blob> {
    if (!this.runtime)
      return Promise.reject(
        new Error("Start a game before capturing the screen."),
      );
    const runtime = this.runtime;
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error("Resume gameplay and try capturing again.")),
        4000,
      );
      runtime.gameManager.screenshot().then(
        (bytes) => {
          clearTimeout(timeout);
          resolve(new Blob([new Uint8Array(bytes)], { type: "image/png" }));
        },
        (error) => {
          clearTimeout(timeout);
          reject(error);
        },
      );
    });
  }
  destroy() {
    this.sizeObserver?.disconnect();
    this.modeObserver?.disconnect();
    this.cancel?.();
    this.cancel = undefined;
    const player = this.frame?.contentWindow as PlayerWindow | null;
    const audio = player?.EJS_emulator?.Module?.AL?.currentCtx?.audioCtx;
    try {
      this.runtime?.callEvent("exit");
    } finally {
      if (audio && audio.state !== "closed") void audio.close().catch(() => {});
      this.runtime = undefined;
      if (this.frame) {
        this.frame.onload = null;
        this.frame.remove();
      }
      this.frame = undefined;
      if (this.url) URL.revokeObjectURL(this.url);
      this.url = undefined;
    }
  }
}
