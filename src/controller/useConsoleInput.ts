import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { assignPads, buttons, InputRouter, readSettings, storageKey, type Button, type ButtonHandler, type Player, type Shortcut } from './input'

interface Options {
  enabled: boolean
  onButton: ButtonHandler
  onShortcut: (action: Shortcut) => void
  focusRef?: RefObject<HTMLElement | null>
}
export function useConsoleInput(options: Options) {
  const [settings, setSettings] = useState(readSettings)
  const [held, setHeld] = useState<Set<string>>(() => new Set())
  const [pads, setPads] = useState<{index: number; name: string}[]>([])
  const current = useRef({ options, settings })
  current.current = { options, settings }
  const [router] = useState(() => new InputRouter((player, button, pressed) => {
    setHeld(prev => {
      const next = new Set(prev)
      const key = player + button
      if (pressed) next.add(key)
      else next.delete(key)
      return next
    })
    current.current.options.onButton(player, button, pressed)
  }))
  const timers = useRef(new Map<string, number>())
  const release = useCallback(() => {
    for (const timer of timers.current.values()) window.clearInterval(timer)
    timers.current.clear()
    router.clear()
  }, [router])
  const pointerUp = (id: string) => {
    window.clearInterval(timers.current.get(id))
    timers.current.delete(id)
    router.release(id)
  }
  const pointerDown = (id: string, player: Player, button: Button, turbo: boolean) => {
    if (!current.current.options.enabled) return
    pointerUp(id)
    router.press(id, player, button)
    if (settings.vibration) navigator.vibrate?.(10)
    if (turbo) {
      let down = true
      timers.current.set(id, window.setInterval(() => {
        down = !down
        if (down) router.press(id, player, button)
        else router.release(id)
      }, 65))
    }
  }
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)) } catch { /* Session settings still work. */ }
  }, [settings])
  useEffect(() => { release() }, [options.enabled, settings, release])
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      const { options, settings } = current.current
      const source = 'key-' + event.code
      if (event.type === 'keyup') { router.release(source); return }
      if (!options.enabled || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target?.closest('input,select,textarea,[contenteditable=true],[role=dialog],dialog,[data-no-game-keys]')) return
      if (options.focusRef?.current && !options.focusRef.current.contains(document.activeElement)) return
      // Keep native keyboard activation on focused controls.
      if (target?.closest('button,a') && (event.code === 'Enter' || event.code === 'Space')) return
      for (const action of Object.keys(settings.shortcuts) as Shortcut[]) {
        if (settings.shortcuts[action] === event.code) {
          event.preventDefault()
          if (!event.repeat) options.onShortcut(action)
          return
        }
      }
      for (const player of [0, 1] as const) {
        const button = buttons.find(b => settings.keys[player][b] === event.code)
        if (button) {
          event.preventDefault()
          if (!event.repeat) router.press(source, player, button)
          return
        }
      }
    }
    let frame = 0
    let signature = ''
    let disposed = false
    function poll() {
      if (disposed) return
      const { options, settings } = current.current
      let devices: Gamepad[] = []
      try {
        devices = Array.from(navigator.getGamepads?.() || []).filter((p): p is Gamepad => !!p && p.connected)
      } catch { /* Some embedded contexts disallow gamepad access. */ }
      const ids = JSON.stringify(devices.map(p => [p.index, p.id]))
      if (ids !== signature) {
        signature = ids
        setPads(devices.map(p => ({ index: p.index, name: p.id })))
      }
      const assignments = assignPads(devices.map(p => p.index), settings.assigned)
      for (const player of [0, 1] as const) {
        const pad = devices.find(p => p.index === assignments[player])
        for (const button of buttons) {
          const source = 'pad-' + player + button
          if (pad && options.enabled && !document.hidden && document.hasFocus()) {
            const x = pad.axes[0] || 0
            const y = pad.axes[1] || 0
            const z = settings.deadZone
            const axis = (button === 'left' && x < -z) || (button === 'right' && x > z) || (button === 'up' && y < -z) || (button === 'down' && y > z)
            if (axis || pad.buttons[settings.pads[player][button]]?.pressed) { router.press(source, player, button); continue }
          }
          router.release(source)
        }
      }
      frame = requestAnimationFrame(poll)
    }
    const visibility = () => { if (document.hidden) release() }
    window.addEventListener('keydown', keyboard)
    window.addEventListener('keyup', keyboard)
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', visibility)
    frame = requestAnimationFrame(poll)
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', keyboard)
      window.removeEventListener('keyup', keyboard)
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', visibility)
      release()
    }
  }, [release, router])
  return { settings, setSettings, held, pads, pointerDown, pointerUp, release, enabled: options.enabled }
}
export type ConsoleInput = ReturnType<typeof useConsoleInput>
