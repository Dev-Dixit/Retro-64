export type Player = 0 | 1
export const buttons = ['up', 'down', 'left', 'right', 'a', 'b', 'start', 'select'] as const
export type Button = typeof buttons[number]
export type Shortcut = 'pause' | 'fullscreen' | 'save' | 'load'
export type ButtonHandler = (player: Player, button: Button, pressed: boolean) => void
export type Mapping = Record<Button, string>
export interface InputSettings {
  keys: [Mapping, Mapping]
  shortcuts: Record<Shortcut, string>
  pads: [Record<Button, number>, Record<Button, number>]
  assigned: [number | null, number | null]
  deadZone: number
  vibration: boolean
}
const standardPad = { up: 12, down: 13, left: 14, right: 15, a: 0, b: 1, select: 8, start: 9 }
export function defaults(): InputSettings {
  return {
    keys: [
      { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', a: 'KeyX', b: 'KeyZ', start: 'Enter', select: 'ShiftRight' },
      { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', a: 'KeyG', b: 'KeyF', start: 'KeyT', select: 'KeyR' },
    ],
    shortcuts: { pause: 'Escape', fullscreen: 'KeyV', save: 'F6', load: 'F7' },
    pads: [{ ...standardPad }, { ...standardPad }],
    assigned: [null, null],
    deadZone: 0.28,
    vibration: false,
  }
}
export const storageKey = 'retro64.input.v1'
export function readSettings(): InputSettings {
  const value = defaults()
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (!saved) return value
    for (const player of [0, 1] as const) {
      for (const button of buttons) {
        const key = saved.keys?.[player]?.[button]
        if (typeof key === 'string' && key.length < 40) value.keys[player][button] = key
        const pad = saved.pads?.[player]?.[button]
        if (Number.isInteger(pad) && pad >= 0 && pad < 64) value.pads[player][button] = pad
      }
      const index = saved.assigned?.[player]
      if (Number.isInteger(index) && index >= 0) value.assigned[player] = index
    }
    for (const name of Object.keys(value.shortcuts) as Shortcut[]) {
      if (typeof saved.shortcuts?.[name] === 'string') value.shortcuts[name] = saved.shortcuts[name]
    }
    if (typeof saved.deadZone === 'number') value.deadZone = Math.max(0.1, Math.min(0.9, saved.deadZone))
    value.vibration = saved.vibration === true
  } catch { /* Storage may be unavailable or contain an older format. */ }
  return value
}
export function keyLabel(code: string) {
  return code.replace(/^Key|^Digit/, '').replace('ShiftRight', 'Right Shift').replace('ShiftLeft', 'Left Shift').replace('Arrow', '')
}
export function assignPads(available: number[], preferred: InputSettings['assigned']): [number | undefined, number | undefined] {
  const free = available.filter(index => !preferred.includes(index))
  return preferred.map(index => index === null ? free.shift() : available.includes(index) ? index : undefined) as [number | undefined, number | undefined]
}
// A release from one device must preserve another device's held button.
export class InputRouter {
  private sources = new Map<string, { player: Player; button: Button }>()
  constructor(private send: ButtonHandler) {}
  press(id: string, player: Player, button: Button) {
    const old = this.sources.get(id)
    if (old?.player === player && old.button === button) return
    this.release(id)
    const held = this.held(player, button)
    this.sources.set(id, { player, button })
    if (!held) this.send(player, button, true)
  }
  release(id: string) {
    const old = this.sources.get(id)
    if (!old) return
    this.sources.delete(id)
    if (!this.held(old.player, old.button)) this.send(old.player, old.button, false)
  }
  held(player: Player, button: Button) {
    for (const value of this.sources.values()) if (value.player === player && value.button === button) return true
    return false
  }
  clear() {
    for (const id of this.sources.keys()) this.release(id)
  }
}
