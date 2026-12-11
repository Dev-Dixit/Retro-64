import type { CSSProperties } from 'react'
import type { Button } from './input'

export const touchButtons = [
  { id: 'up', button: 'up', label: 'Up', glyph: '▲' },
  { id: 'left', button: 'left', label: 'Left', glyph: '◀' },
  { id: 'down', button: 'down', label: 'Down', glyph: '▼' },
  { id: 'right', button: 'right', label: 'Right', glyph: '▶' },
  { id: 'select', button: 'select', label: 'Select', glyph: 'SEL' },
  { id: 'start', button: 'start', label: 'Start', glyph: 'START' },
  { id: 'b', button: 'b', label: 'B', glyph: 'B' },
  { id: 'a', button: 'a', label: 'A', glyph: 'A' },
  { id: 'turbo-b', button: 'b', label: 'Turbo B', glyph: 'B⁺' },
  { id: 'turbo-a', button: 'a', label: 'Turbo A', glyph: 'A⁺' },
] as const satisfies readonly {id: string; button: Button; label: string; glyph: string}[]

export type TouchButton = typeof touchButtons[number]['id']
export type Orientation = 'portrait' | 'landscape'
export type Placement = {x: number; y: number; size: number; visible: boolean}
export type TouchLayout = {
  opacity: number
  color: string
  shape: 'rounded' | 'circle'
  controls: Record<TouchButton, Placement>
}
export type TouchLayouts = Record<Orientation, TouchLayout>

const coords: Record<Orientation, [number, number, number][]> = {
  portrait: [
    [18, 68, 11], [7.5, 73, 11], [18, 78, 11], [28.5, 73, 11],
    [42, 88, 11], [58, 88, 11], [72, 78, 15], [89, 78, 15],
    [72, 70, 10], [89, 70, 10],
  ],
  landscape: [
    [10, 66, 11], [5, 77, 11], [10, 88, 11], [15, 77, 11],
    [45, 91, 11], [55, 91, 11], [83, 84, 16], [93, 84, 16],
    [83, 69, 10], [93, 69, 10],
  ],
}

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

export function defaultTouchLayout(orientation: Orientation): TouchLayout {
  const controls = Object.fromEntries(touchButtons.map(({ id }, index) => {
    const [x, y, size] = coords[orientation][index]
    return [id, { x, y, size, visible: true }]
  })) as TouchLayout['controls']
  return { opacity: 25, color: '#fcfbed', shape: 'rounded', controls }
}

export const layoutKey = 'retro64-touch-layouts-v1'
export function readTouchLayouts(): TouchLayouts {
  const layouts = { portrait: defaultTouchLayout('portrait'), landscape: defaultTouchLayout('landscape') }
  try {
    const stored: Partial<TouchLayouts> = JSON.parse(localStorage.getItem(layoutKey) || '{}')
    for (const orientation of ['portrait', 'landscape'] as const) {
      const saved = stored[orientation]
      if (!saved) continue
      const layout = layouts[orientation]
      if (Number.isFinite(saved.opacity)) layout.opacity = clamp(saved.opacity, 10, 90)
      if (/^#[0-9a-f]{6}$/i.test(saved.color)) layout.color = saved.color
      if (saved.shape === 'rounded' || saved.shape === 'circle') layout.shape = saved.shape
      for (const {id} of touchButtons) {
        const p = saved.controls?.[id]
        if (!p || ![p.x, p.y, p.size].every(Number.isFinite) || typeof p.visible !== 'boolean') continue
        layout.controls[id] = { x: clamp(p.x, 0, 100), y: clamp(p.y, 0, 100), size: clamp(p.size, 8, 26), visible: p.visible }
      }
    }
  } catch { /* Use defaults when local storage is unavailable or invalid. */ }
  return layouts
}

export function touchButtonStyle(p: Placement): CSSProperties {
  return { '--touch-x': p.x + '%', '--touch-y': p.y + '%', '--touch-size': p.size + 'cqmin' } as CSSProperties
}

export function touchSurfaceStyle(layout: TouchLayout): CSSProperties {
  const value = Number.parseInt(layout.color.slice(1), 16)
  return {
    '--touch-rgb': [value >> 16, (value >> 8) & 255, value & 255].join(' '),
    '--touch-opacity': layout.opacity / 100,
  } as CSSProperties
}

