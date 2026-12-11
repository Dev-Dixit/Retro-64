import { useEffect, useState } from 'react'
import { Gamepad2, Keyboard, PanelTop, RotateCcw } from 'lucide-react'
import { buttons, defaults, keyLabel, type Button, type InputSettings, type Player, type Shortcut } from './input'
import type { ConsoleInput } from './useConsoleInput'

type Binding = { player: Player; name: Button } | { player: 'shortcut'; name: Shortcut }
function mapping(settings: InputSettings, binding: Binding) {
  return binding.player === 'shortcut' ? settings.shortcuts[binding.name] : settings.keys[binding.player][binding.name]
}
function setKey(settings: InputSettings, binding: Binding, code: string) {
  if (binding.player === 'shortcut') settings.shortcuts[binding.name] = code
  else settings.keys[binding.player][binding.name] = code
}
export function remap(settings: InputSettings, binding: Binding, code: string) {
  const next = structuredClone(settings)
  const old = mapping(settings, binding)
  for (const player of [0, 1] as const) {
    for (const name of buttons) if (settings.keys[player][name] === code) next.keys[player][name] = old
  }
  for (const name of Object.keys(settings.shortcuts) as Shortcut[]) {
    if (settings.shortcuts[name] === code) next.shortcuts[name] = old
  }
  setKey(next, binding, code)
  return next
}
export function ControlSettings({ input, onEditLayout }: { input: ConsoleInput; onEditLayout: () => void }) {
  const { settings, setSettings, pads } = input
  const [player, setPlayer] = useState<Player>(0)
  const [page, setPage] = useState<'keyboard' | 'gamepad'>('keyboard')
  const [binding, setBinding] = useState<Binding | null>(null)
  useEffect(() => {
    if (!binding) return
    function listen(e: KeyboardEvent) {
      if (!binding) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat && e.code !== 'Unidentified' && e.code) {
        setSettings(s => remap(s, binding, e.code))
        setBinding(null)
      }
    }
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [binding, setSettings])
  function keyButton(target: Binding) {
    const active = binding?.name === target.name && binding.player === target.player
    return <button type="button" aria-label={'Remap ' + target.name} onClick={() => setBinding(active ? null : target)}>{active ? 'Press key…' : keyLabel(mapping(settings, target))}</button>
  }
  return <div className="r64-configuration" data-no-game-keys>
    <div className="r64-config-tabs" role="group" aria-label="Input device">
      <button type="button" aria-pressed={page === 'keyboard'} onClick={() => {setBinding(null); setPage('keyboard')}}><Keyboard size={16}/> Keyboard</button>
      <button type="button" aria-pressed={page === 'gamepad'} onClick={() => {setBinding(null); setPage('gamepad')}}><Gamepad2 size={16}/> Gamepad</button>
      <button type="button" onClick={onEditLayout}><PanelTop size={16}/> Touch layout</button>
    </div>
    <div className="r64-config-players" role="group" aria-label="Player">
      {([0,1] as const).map(p => <button key={p} type="button" aria-pressed={player === p} onClick={() => { setBinding(null); setPlayer(p) }}>Player {p+1}</button>)}
    </div>
    {page === 'keyboard' ? <>
      <div className="r64-config-grid">{buttons.map(name => <div className="r64-config-row" key={name}><span>{name}</span>{keyButton({player,name})}</div>)}</div>
      <h3>Shortcuts</h3>
      <div className="r64-config-grid">{(Object.keys(settings.shortcuts) as Shortcut[]).map(name => <div className="r64-config-row" key={name}><span>{name}</span>{keyButton({player:'shortcut',name})}</div>)}</div>
    </> : <>
      <div className="r64-config-options">
        <label>Controller <select value={settings.assigned[player] ?? ''} onChange={e => {
          const val = e.target.value === '' ? null : Number(e.target.value)
          setSettings(s => {
            const assigned: InputSettings['assigned'] = [...s.assigned]
            const other = player === 0 ? 1 : 0
            if (val !== null && assigned[other] === val) assigned[other] = assigned[player]
            assigned[player] = val
            return {...s, assigned}
          })
        }}>
          <option value="">Automatic</option>
          {settings.assigned[player] !== null && !pads.some(p => p.index === settings.assigned[player]) && <option value={settings.assigned[player]!}>Disconnected controller</option>}
          {pads.map(p => <option key={p.index} value={p.index}>{p.index+1}. {p.name}</option>)}
        </select></label>
        {!pads.length && <small>Connect a gamepad and press a button to detect it.</small>}
        <label>Stick dead zone <input type="range" min=".1" max=".9" step=".01" value={settings.deadZone} onChange={e => setSettings({...settings, deadZone: Number(e.target.value)})}/> {Math.round(settings.deadZone*100)}%</label>
      </div>
      <div className="r64-config-grid">{buttons.map(name => <label key={name} className="r64-config-row">{name}
        <select value={settings.pads[player][name]} onChange={e => {
          const value = Number(e.target.value)
          setSettings(s => {
            const next = structuredClone(s)
            const previous = buttons.find(b => next.pads[player][b] === value)
            if (previous) next.pads[player][previous] = next.pads[player][name]
            next.pads[player][name] = value
            return next
          })
        }}>{Array.from({length: Math.max(32,settings.pads[player][name]+1)}, (_, i) => <option key={i} value={i}>Button {i}</option>)}</select>
      </label>)}</div>
    </>}
    <div className="r64-config-options">
      <label><input type="checkbox" checked={settings.vibration} onChange={e => setSettings({...settings,vibration:e.target.checked})}/> Touch vibration</label>
    </div>
    <button className="r64-config-reset" type="button" onClick={() => { setBinding(null); setSettings(defaults()) }}><RotateCcw size={14}/> Restore default controls</button>
  </div>
}
