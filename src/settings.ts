import { create } from "zustand";
import { persist } from "zustand/middleware";
export type Preferences = {
  volume: number;
  muted: boolean;
  scanlines: boolean;
  curve: boolean;
  brightness: number;
  aspect: "original" | "tv" | "pixel";
  core: "fceumm" | "nestopia";
};
export const useSettings = create<
  Preferences & { update: (p: Partial<Preferences>) => void }
>()(
  persist(
    (set) => ({
      volume: 0.65,
      muted: false,
      scanlines: true,
      curve: false,
      brightness: 1,
      aspect: "original",
      core: "fceumm",
      update: (p) => set(p),
    }),
    { name: "retro64-display-v1" },
  ),
);
