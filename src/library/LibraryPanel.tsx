import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, FileUp, Pencil, Play, Star, Trash2, X } from 'lucide-react'
import { deleteRom, importRom, libraryEvents, listRoms, renameRom, toggleFavorite, type RomEntry } from './storage'
import './library.css'

type Props = { onLaunch: (rom: RomEntry) => void; onChange?: () => void }
type Filter = 'All' | 'Favorites' | 'Recent'
const pageSize = 6
const message = (error: unknown) => error instanceof Error ? error.message : 'Local storage is unavailable.'

export function LibraryPanel({ onLaunch, onChange }: Props) {
  const [roms, setRoms] = useState<RomEntry[]>([])
  const [filter, setFilter] = useState<Filter>('All')
  const [index, setIndex] = useState(0)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [editing, setEditing] = useState('')
  const [name, setName] = useState('')
  const [removing, setRemoving] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const refresh = useCallback(async () => setRoms(await listRoms()), [])
  useEffect(() => {
    const reload = () => { void refresh().catch(error => setNotice(message(error))) }
    libraryEvents.addEventListener('import', reload)
    reload()
    return () => libraryEvents.removeEventListener('import', reload)
  }, [refresh])
  const filtered = filter === 'Favorites' ? roms.filter(rom => rom.favorite)
    : filter === 'Recent' ? roms.filter(rom => rom.lastPlayed).sort((a,b) => b.lastPlayed! - a.lastPlayed!) : roms
  const selected = Math.min(index, Math.max(filtered.length - 1, 0))
  const page = Math.floor(selected / pageSize)
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize)
  async function update(operation: () => Promise<unknown>) {
    try { await operation(); await refresh(); onChange?.() }
    catch (error) { setNotice(message(error)) }
  }
  async function importFiles(files: File[]) {
    if (!files.length || busy) return
    setBusy(true)
    const errors: string[] = []
    let count = 0
    try {
      for (const file of files) {
        try { await importRom(file); count++ }
        catch (error) { errors.push(file.name + ' — ' + message(error)) }
      }
      await refresh()
      onChange?.()
      setFilter('All')
      setNotice([count ? 'Imported ' + count + (count === 1 ? ' ROM.' : ' ROMs.') : '', ...errors].filter(Boolean).join(' '))
    } catch (error) { setNotice(message(error)) }
    finally { setBusy(false) }
  }
  return <section className={'rom-library' + (dragging ? ' is-dragging' : '')}
    aria-label="Local game library"
    onDragOver={event => { event.preventDefault(); setDragging(true) }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false) }}
    onDrop={event => { event.preventDefault(); event.stopPropagation(); setDragging(false); void importFiles(Array.from(event.dataTransfer.files)) }}>
    <header className="rom-heading"><strong>{roms.length} {roms.length === 1 ? 'cartridge' : 'cartridges'}</strong><button className="rom-import" disabled={busy} onClick={() => picker.current?.click()}><FileUp size={16}/>{busy ? 'Importing…' : 'Import ROMs'}</button></header>
    <input ref={picker} type="file" hidden multiple accept=".nes,application/octet-stream" aria-label="Import NES ROMs" onChange={event => {
      void importFiles(Array.from(event.target.files || [])); event.target.value = ''
    }}/>
    <nav className="rom-tabs" aria-label="Filter library">{(['All','Favorites','Recent'] as const).map(item =>
      <button key={item} aria-pressed={filter === item} onClick={() => { setFilter(item); setIndex(0) }}>{item}</button>)}</nav>
    {notice && <p className="rom-notice" role="status">{notice}<button aria-label="Dismiss message" onClick={() => setNotice('')}><X size={14}/></button></p>}
    {filtered.length === 0 ? <div className="rom-empty">
      <FileUp size={26}/><strong>{filter === 'All' ? 'Insert your first cartridge' : filter === 'Favorites' ? 'No favorite cartridges' : 'No recently played cartridges'}</strong>
      <span>{filter === 'All' ? 'Drop your .nes files here or use Import ROMs.' : filter === 'Favorites' ? 'Star a cartridge to keep it here.' : 'Launch an imported cartridge to see it here.'}</span>
    </div> : <div className="rom-list" ref={menu} tabIndex={0} aria-label="Cartridges. Use arrow keys to select and Enter to play." onKeyDown={event => {
      if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return
      const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: -pageSize, ArrowRight: pageSize }
      if (event.key in steps) { event.preventDefault(); setIndex(Math.max(0, Math.min(filtered.length - 1, selected + steps[event.key]))) }
      if (event.key === 'Enter' && !event.repeat) { event.preventDefault(); onLaunch(filtered[selected]) }
    }}>
      {visible.map((rom, i) => {
        const position = page * pageSize + i
        return <div key={rom.hash} className={'rom-row' + (position === selected ? ' is-current' : '')}>
          <span className="rom-number">{String(position + 1).padStart(2, '0')}</span>
          {editing === rom.hash ? <form className="rom-edit" onSubmit={event => {
            event.preventDefault()
            void update(async () => { await renameRom(rom.hash, name); setEditing('') })
          }}>
            <input aria-label="Cartridge name" required autoFocus value={name} onChange={event => setName(event.target.value)} maxLength={160}/>
            <button aria-label="Save name"><Check size={16}/></button><button type="button" aria-label="Cancel rename" onClick={() => setEditing('')}><X size={16}/></button>
          </form> : removing === rom.hash ? <div className="rom-confirm"><span>Delete cartridge and saves?</span><button onClick={() => void update(async () => { await deleteRom(rom.hash); setRemoving('') })}>Delete</button><button onClick={() => setRemoving('')}>Cancel</button></div> : <>
            <button className="rom-title" onFocus={() => setIndex(position)} onClick={() => onLaunch(rom)}>
              <strong>{rom.name}</strong><small>{rom.format} · Mapper {rom.mapper} · {(rom.size / 1024).toFixed(0)} KiB</small>
            </button>
            <div className="rom-actions">
              <button title="Favorite" aria-label={'Favorite ' + rom.name} aria-pressed={rom.favorite} onClick={() => void update(() => toggleFavorite(rom.hash))}><Star size={15} fill={rom.favorite ? 'currentColor' : 'none'}/></button>
              <button title="Rename" aria-label={'Rename ' + rom.name} onClick={() => { setName(rom.name); setEditing(rom.hash) }}><Pencil size={15}/></button>
              <button title="Delete" aria-label={'Delete ' + rom.name} onClick={() => setRemoving(rom.hash)}><Trash2 size={15}/></button>
              <button title="Play" aria-label={'Play ' + rom.name} onClick={() => onLaunch(rom)}><Play size={15}/></button>
            </div>
          </>}
        </div>
      })}
    </div>}
    {pages > 1 && <footer className="rom-pagination">
      <button aria-label="Previous cartridge page" disabled={page === 0} onClick={() => { setIndex((page - 1) * pageSize); menu.current?.focus() }}><ChevronLeft size={16}/></button>
      Page {page + 1} of {pages}
      <button aria-label="Next cartridge page" disabled={page >= pages - 1} onClick={() => { setIndex((page + 1) * pageSize); menu.current?.focus() }}><ChevronRight size={16}/></button>
    </footer>}
  </section>
}
