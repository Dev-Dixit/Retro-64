import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Button, Player } from './input'
import type { ConsoleInput } from './useConsoleInput'
import { touchButtons, touchButtonStyle, touchSurfaceStyle, type TouchLayout } from './touchLayouts'
import './controller.css'

export function Controller({ input, overlay }: { input: ConsoleInput; overlay?: TouchLayout }) {
  const [player, setPlayer] = useState<Player>(0)
  const instance = useId()
  const active = useRef(new Set<string>())
  const latest = useRef(input)
  latest.current = input
  useEffect(() => {
    const ids = active.current
    return () => { for (const id of ids) latest.current.pointerUp(id); ids.clear() }
  }, [player])
  function control(button: Button, className: string, content: ReactNode, turbo = false, position?: {id: string; style: CSSProperties}) {
    const name = (turbo ? 'Turbo ' : '') + button.toUpperCase()
    const release = (id: string) => { active.current.delete(id); input.pointerUp(id) }
    return <button key={position?.id} type="button" className={'r64-control ' + className} aria-label={'Player ' + (player + 1) + ' ' + name}
      data-control={position?.id} style={position?.style}
      aria-pressed={input.held.has(player + button)} disabled={!input.enabled}
      onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        const id = instance + e.pointerId
        active.current.add(id)
        input.pointerDown(id, player, button, turbo)
      }}
      onPointerCancel={e => release(instance + e.pointerId)}
      onPointerUp={e => release(instance + e.pointerId)}
      onLostPointerCapture={e => release(instance + e.pointerId)}
      onKeyDown={e => {
        if (e.code !== 'Space' && e.code !== 'Enter') return
        e.preventDefault()
        e.stopPropagation()
        const id = instance + 'accessible-' + name
        if (!e.repeat) { active.current.add(id); input.pointerDown(id, player, button, turbo) }
      }}
      onKeyUp={e => {
        if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); release(instance + 'accessible-' + name) }
      }}
      onBlur={() => release(instance + 'accessible-' + name)}
      onClick={e => {
        // Assistive technology can activate a button without keyboard or pointer events.
        if (e.detail === 0) {
          const id = instance + 'assist-' + name
          if (!active.current.has(id)) {
            active.current.add(id)
            input.pointerDown(id, player, button, false)
            window.setTimeout(() => release(id), 90)
          }
        }
      }}
    >{content}</button>
  }
  const port = <button className="r64-port" type="button" title="Switch virtual controller player" onClick={() => setPlayer(player === 0 ? 1 : 0)}>P{player + 1}</button>
  if (overlay) return <section className="r64-pad" aria-label="Virtual controller">
    <div className="r64-pad-top">{port}</div>
    <div className="touch-surface touch-surface--play" style={touchSurfaceStyle(overlay)} data-shape={overlay.shape}>
      {touchButtons.map(({id, button, glyph}) => {
        const placement = overlay.controls[id]
        return placement.visible && control(button, 'touch-control', glyph, id.startsWith('turbo-'), {id, style: touchButtonStyle(placement)})
      })}
    </div>
  </section>
  return <section className="r64-pad" aria-label="Virtual controller">
    <i className="r64-screw r64-screw-tl" /><i className="r64-screw r64-screw-tr" />
    <i className="r64-screw r64-screw-bl" /><i className="r64-screw r64-screw-br" />
    <div className="r64-pad-top">
      <span className="r64-pad-title">CONTROL DECK</span><span className="r64-pad-rule" />
      {port}
    </div>
    <div className="r64-pad-body">
      <div className="r64-cross">
        {(['up', 'right', 'down', 'left'] as const).map(button => <span className={'r64-arm arm-' + button} key={button}>
          {control(button, 'r64-dir dir-' + button, <i />)}
        </span>)}
        <i className="r64-pivot" />
      </div>
      <div className="r64-middle">
        {(['select', 'start'] as const).map(button => <div className="r64-function" key={button}>
          {control(button, 'r64-pill', null)}<span>{button}</span>
        </div>)}
      </div>
      <div className="r64-actions">
        {(['b', 'a'] as const).map(button => <div className="r64-action" key={button}>
          {control(button, 'r64-turbo', 'TURBO', true)}
          {control(button, 'r64-fire', button.toUpperCase())}
        </div>)}
      </div>
    </div>
  </section>
}
