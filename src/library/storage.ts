export type RomInfo = { format: 'iNES' | 'NES 2.0'; mapper: number; size: number }
export const libraryEvents = new EventTarget()
export type RomEntry = RomInfo & {
  hash: string
  name: string
  blob: Blob
  addedAt: number
  lastPlayed: number | null
  favorite: boolean
}
export type SavedState = {
  hash: string
  core: string
  version: string
  slot: number
  savedAt: number
  data: Uint8Array<ArrayBuffer>
}

function romBankSize(low: number, high: number, bank: number) {
  return high === 15 ? 2 ** (low >> 2) * ((low & 3) * 2 + 1) : (low + (high << 8)) * bank
}

/** Inspect the declared ROM payload, including optional trainer and NES 2.0 exponents. */
export function validateRom(bytes: Uint8Array): RomInfo {
  if (bytes.length < 16 || bytes[0] !== 78 || bytes[1] !== 69 || bytes[2] !== 83 || bytes[3] !== 26) {
    throw new Error('Choose an uncompressed NES ROM with an iNES or NES 2.0 header.')
  }
  const nes2 = (bytes[7] & 12) === 8
  const prg = romBankSize(bytes[4], nes2 ? bytes[9] & 15 : 0, 16384)
  const chr = romBankSize(bytes[5], nes2 ? bytes[9] >> 4 : 0, 8192)
  const trainer = bytes[6] & 4 ? 512 : 0
  if (!prg || bytes.length < 16 + trainer + prg + chr) {
    throw new Error('The ROM is incomplete or its header declares an invalid program size.')
  }
  const mapper = (bytes[6] >> 4) | (bytes[7] & 240) | (nes2 ? (bytes[8] & 15) << 8 : 0)
  return { format: nes2 ? 'NES 2.0' : 'iNES', mapper, size: bytes.length }
}

let opening: Promise<IDBDatabase> | undefined
function database(): Promise<IDBDatabase> {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('retro64-library', 1)
      req.onupgradeneeded = () => {
        req.result.createObjectStore('roms', { keyPath: 'hash' })
        req.result.createObjectStore('states', { keyPath: ['hash', 'core', 'version', 'slot'] })
          .createIndex('rom', 'hash')
      }
      req.onsuccess = () => {
        const db = req.result
        db.onversionchange = () => { db.close(); opening = undefined }
        resolve(db)
      }
      req.onerror = () => reject(req.error)
    }).catch(error => { opening = undefined; throw error })
  }
  return opening
}

async function transact<T>(
  name: string | string[],
  mode: IDBTransactionMode,
  start: (tx: IDBTransaction, result: (value: T) => void) => void,
): Promise<T> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode)
    let result: T
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => {
      const error = tx.error
      reject(error?.name === 'QuotaExceededError'
        ? new Error('Device storage is full. Free some space and try again.')
        : error || new Error('Local storage operation was interrupted.'))
    }
    start(tx, value => { result = value })
  })
}

export async function readRom(file: File): Promise<RomEntry> {
  if (file.size > 128 * 1024 * 1024) throw new Error('The local import limit is 128 MiB per ROM.')
  const bytes = await file.arrayBuffer()
  const data = new Uint8Array(bytes)
  const info = validateRom(data)
  // Browsers expose Web Crypto on HTTPS and localhost, but omit it on HTTP LAN origins.
  const digest = globalThis.crypto?.subtle
    ? new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))
    : (await import('@noble/hashes/sha256')).sha256(data)
  const hash = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('')
  const name = file.name.replace(/\.nes$/i, '').trim() || 'Untitled ROM'
  return { ...info, hash, name, blob: file, addedAt: Date.now(), lastPlayed: null, favorite: false }
}

export async function importRom(file: File): Promise<RomEntry> {
  const entry = await readRom(file)
  try {
    await transact<void>('roms', 'readwrite', tx => { tx.objectStore('roms').add(entry) })
  } catch (error) {
    if ((error as Error)?.name === 'ConstraintError') throw new Error('This ROM is already in your library.')
    throw error
  }
  libraryEvents.dispatchEvent(new Event('import'))
  return entry
}

export function listRoms(): Promise<RomEntry[]> {
  return transact('roms', 'readonly', (tx, done) => {
    const req = tx.objectStore('roms').getAll()
    req.onsuccess = () => done((req.result as RomEntry[]).sort((a, b) => a.name.localeCompare(b.name)))
  })
}

function updateRom(hash: string, update: (rom: RomEntry) => RomEntry) {
  return transact<void>('roms', 'readwrite', tx => {
    const store = tx.objectStore('roms')
    const req = store.get(hash)
    req.onsuccess = () => { if (req.result) store.put(update(req.result)) }
  })
}

export function renameRom(hash: string, name: string) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Enter a name for the ROM.')
  return updateRom(hash, entry => ({ ...entry, name: trimmed }))
}
export const toggleFavorite = (hash: string) => updateRom(hash, entry => ({ ...entry, favorite: !entry.favorite }))
export const markPlayed = (hash: string) => updateRom(hash, entry => ({ ...entry, lastPlayed: Date.now() }))

export function deleteRom(hash: string) {
  return transact<void>(['roms', 'states'], 'readwrite', tx => {
    tx.objectStore('roms').delete(hash)
    const states = tx.objectStore('states')
    const req = states.index('rom').openKeyCursor(hash)
    req.onsuccess = () => {
      if (req.result) { states.delete(req.result.primaryKey); req.result.continue() }
    }
  })
}

export function listStates(hash: string): Promise<SavedState[]> {
  return transact('states', 'readonly', (tx, done) => {
    const req = tx.objectStore('states').index('rom').getAll(hash)
    req.onsuccess = () => done(req.result.sort((a, b) => b.savedAt - a.savedAt))
  })
}
export function putState(hash: string, core: string, version: string, slot: number, data: Uint8Array) {
  if (!hash || !core || !version || !Number.isInteger(slot) || slot < 0 || !data.byteLength) {
    throw new Error('Save data is missing required information.')
  }
  const entry: SavedState = { hash, core, version, slot, savedAt: Date.now(), data: new Uint8Array(data) }
  return transact<SavedState>('states', 'readwrite', (tx, done) => {
    tx.objectStore('states').put(entry)
    done(entry)
  })
}
export function getState(hash: string, core: string, version: string, slot: number): Promise<SavedState | undefined> {
  return transact('states', 'readonly', (tx, done) => {
    const req = tx.objectStore('states').get([hash, core, version, slot])
    req.onsuccess = () => done(req.result)
  })
}
export function deleteState(hash: string, core: string, version: string, slot: number) {
  return transact<void>('states', 'readwrite', tx => { tx.objectStore('states').delete([hash, core, version, slot]) })
}

// Length-prefixed JSON metadata followed by the exact emulator state bytes.
export function exportState({ data, ...metadata }: SavedState) {
  const header = new TextEncoder().encode(JSON.stringify({ format: 'retro64-state-v1', ...metadata, length: data.length }))
  const length = new ArrayBuffer(4)
  new DataView(length).setUint32(0, header.length)
  return new Blob([length, header, data], { type: 'application/octet-stream' })
}
export async function importState(file: Blob, hash: string, core: string, version: string, slot: number) {
  if (file.size < 6 || file.size > 128 * 1024 * 1024) throw new Error('Invalid save file size.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const n = new DataView(bytes.buffer).getUint32(0)
  if (n > 8192 || n + 4 >= bytes.length) throw new Error('Invalid Retro64 save header.')
  let meta
  try { meta = JSON.parse(new TextDecoder().decode(bytes.subarray(4, n + 4))) }
  catch { throw new Error('Invalid Retro64 save header.') }
  if (meta?.format !== 'retro64-state-v1' || meta.length !== bytes.length - n - 4) {
    throw new Error('The save file is incomplete or its format is unknown.')
  }
  if (meta.hash !== hash || meta.core !== core || meta.version !== version) {
    throw new Error('This save requires its original ROM, emulator core and version.')
  }
  return putState(hash, core, version, slot, bytes.subarray(n + 4))
}
