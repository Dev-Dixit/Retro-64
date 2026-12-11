import { useRef, useState, type PointerEvent } from 'react'
import { Crosshair, FlipHorizontal2, RotateCcw, Save } from 'lucide-react'
import { clamp, defaultTouchLayout, touchButtons, touchButtonStyle, touchSurfaceStyle, type Orientation, type Placement, type TouchButton, type TouchLayouts } from './touchLayouts'

const round = (n: number) => Math.round(clamp(n, 0, 100) * 10) / 10

export function TouchLayoutEditor({ saved, orientation, onSave, onCancel }: {
  saved: TouchLayouts
  orientation: Orientation
  onSave: (layouts: TouchLayouts) => void
  onCancel: () => void
}) {
  const [profile, setProfile] = useState(orientation)
  const [draft, setDraft] = useState(saved)
  const [selected, setSelected] = useState<TouchButton>('a')
  const [error, setError] = useState('')
  const stage = useRef<HTMLDivElement>(null)
  const drag = useRef<{id: number; button: TouchButton; dx: number; dy: number} | null>(null)
  const layout = draft[profile]
  const placement = layout.controls[selected]
  const selectedLabel = touchButtons.find(b => b.id === selected)!.label
  function updateLayout(change: Partial<typeof layout>) {
    setDraft(current => ({...current, [profile]: {...current[profile], ...change}}))
  }
  function updateButton(button: TouchButton, change: Partial<Placement>) {
    setDraft(current => {
      const currentLayout = current[profile]
      return {...current, [profile]: {...currentLayout, controls: {
        ...currentLayout.controls, [button]: {...currentLayout.controls[button], ...change},
      }}}
    })
  }
  function startDrag(event: PointerEvent<HTMLButtonElement>, button: TouchButton) {
    if (event.button !== 0 || drag.current) return
    setSelected(button)
    const box = event.currentTarget.getBoundingClientRect()
    drag.current = {id: event.pointerId, button, dx: event.clientX - box.x - box.width / 2, dy: event.clientY - box.y - box.height / 2}
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId || !stage.current) return
    const box = stage.current.getBoundingClientRect()
    updateButton(active.button, {
      x: round(100 * (event.clientX - box.left - active.dx) / box.width),
      y: round(100 * (event.clientY - box.top - active.dy) / box.height),
    })
  }
  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }
  function mirror() {
    const controls = { ...layout.controls }
    for (const { id } of touchButtons) controls[id] = { ...controls[id], x: round(100 - controls[id].x) }
    const { left, right } = controls
    controls.left = { ...left, x: right.x }
    controls.right = { ...right, x: left.x }
    updateLayout({controls})
  }
  return <div className="layout-editor" data-no-game-keys>
    <div className="layout-preview">
      <div className="layout-profiles" role="group" aria-label="Screen orientation">
        {(['portrait', 'landscape'] as const).map(mode => <button type="button" key={mode}
          aria-pressed={mode === profile} onClick={() => setProfile(mode)}>{mode}</button>)}
      </div>
      <div ref={stage} className={'touch-surface layout-stage ' + profile} style={touchSurfaceStyle(layout)} data-shape={layout.shape}
        aria-label={profile + ' controller preview'}>
        {touchButtons.map(({id, label, glyph}) => <button type="button" key={id}
          className="touch-control" data-control={id} data-selected={id === selected} data-muted={!layout.controls[id].visible}
          style={touchButtonStyle(layout.controls[id])} aria-label={'Position ' + label} aria-pressed={selected === id}
          onClick={() => setSelected(id)} onPointerDown={event => startDrag(event, id)} onPointerMove={moveDrag}
          onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
          onKeyDown={event => {
            const delta: Record<string, [number, number]> = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }
            const step = delta[event.key]
            if (!step) return
            event.preventDefault()
            const p = layout.controls[id]
            updateButton(id, {x: round(p.x + step[0]), y: round(p.y + step[1])})
          }}>{glyph}</button>)}
      </div>
      <p>Drag a button to move it, or use arrow keys when it’s focused.</p>
    </div>
    <div className="layout-inspector">
      <fieldset>
        <legend><Crosshair size={15}/> Button</legend>
        <label>Selected control<select value={selected} onChange={e => setSelected(e.target.value as TouchButton)}>
          {touchButtons.map(b => <option key={b.id} value={b.id}>{b.label}</option>)}
        </select></label>
        <label>Size <output>{placement.size}%</output>
          <input aria-label={selectedLabel + ' size'} type="range" min="8" max="26" value={placement.size}
            onChange={e => updateButton(selected, {size: +e.target.value})}/>
        </label>
        <label className="layout-check"><input type="checkbox" checked={placement.visible}
          onChange={e => updateButton(selected, {visible: e.target.checked})}/> Show {selectedLabel}</label>
      </fieldset>
      <fieldset>
        <legend>Appearance</legend>
        <label>Opacity <output>{layout.opacity}%</output>
          <input aria-label="Opacity" type="range" min="10" max="90" value={layout.opacity} onChange={e => updateLayout({opacity: +e.target.value})}/>
        </label>
        <label>Button color<input type="color" value={layout.color} onChange={e => updateLayout({color: e.target.value})}/></label>
        <label>Shape<select value={layout.shape} onChange={e => updateLayout({shape: e.target.value as typeof layout.shape})}>
          <option value="rounded">Rounded</option><option value="circle">Circle</option>
        </select></label>
        <div className="layout-preset">
          <button type="button" onClick={mirror}><FlipHorizontal2 size={14}/> Mirror</button>
          <button type="button" onClick={() => updateLayout(defaultTouchLayout(profile))}><RotateCcw size={14}/> Reset {profile}</button>
        </div>
      </fieldset>
    </div>
    <div className="layout-footer">
      {error && <p role="alert">{error}</p>}
      <button type="button" className="layout-cancel" onClick={onCancel}>Cancel</button>
      <button type="button" className="layout-save" onClick={() => {
        try { onSave(draft) } catch { setError('Your browser couldn’t save this layout. Check whether site storage is available.') }
      }}><Save size={16}/> Save layout</button>
    </div>
  </div>
}

