import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  deleteRom, deleteState, exportState, getState, importRom, importState, listRoms, listStates,
  markPlayed, putState, renameRom, toggleFavorite, validateRom,
} from '../src/library/storage'

function romBytes(trainer = false) {
  const bytes = new Uint8Array(16 + 16384 + (trainer ? 512 : 0))
  bytes.set([78, 69, 83, 26, 1, 0, trainer ? 4 : 0])
  return bytes
}

describe('ROM validation', () => {
  it('detects iNES header, mapper, file size and trainer', () => {
    const bytes = romBytes(true)
    bytes[6] |= 0x20
    expect(validateRom(bytes)).toEqual({ format: 'iNES', mapper: 2, size: bytes.length })
    expect(() => validateRom(bytes.subarray(0, bytes.length - 1))).toThrow(/incomplete/)
  })
  it('supports NES 2.0 extended mapper and exponent sizes', () => {
    const bytes = romBytes()
    bytes.set([14 << 2, 0, 0x10, 0x28, 1, 15], 4)
    expect(validateRom(bytes)).toEqual({ format: 'NES 2.0', mapper: 0x121, size: bytes.length })
  })
  it('rejects bad magic, empty programs and truncated headers', () => {
    expect(() => validateRom(new Uint8Array(15))).toThrow(/header/)
    const bytes = romBytes()
    bytes[4] = 0
    expect(() => validateRom(bytes)).toThrow(/program size/)
    bytes[0] = 0
    expect(() => validateRom(bytes)).toThrow(/header/)
  })
})

describe('persistent ROM library', () => {
  beforeEach(async () => { for (const entry of await listRoms()) await deleteRom(entry.hash) })
  it('imports bytes and metadata and recognizes duplicate content under another filename', async () => {
    const bytes = romBytes()
    const entry = await importRom(new File([bytes], 'Test cart.nes'))
    expect(entry.hash).toMatch(/^[a-f0-9]{64}$/)
    expect(entry.name).toBe('Test cart')
    await expect(importRom(new File([bytes], 'Renamed.nes'))).rejects.toThrow(/already/)
    const [copy] = await listRoms()
    expect(new Uint8Array(await copy.blob.arrayBuffer())).toEqual(bytes)
    expect(copy.hash).toBe(entry.hash)
  })
  it('handles simultaneous duplicate imports atomically', async () => {
    const file = new File([romBytes()], 'Demo.nes')
    const attempts = await Promise.allSettled([importRom(file), importRom(file)])
    expect(attempts.filter(a => a.status === 'fulfilled')).toHaveLength(1)
    expect(await listRoms()).toHaveLength(1)
  })
  it('persists name, last played time and favorite across independent updates', async () => {
    const { hash } = await importRom(new File([romBytes()], 'Demo.nes'))
    await Promise.all([renameRom(hash, ' New name '), toggleFavorite(hash), markPlayed(hash)])
    const [entry] = await listRoms()
    expect(entry).toMatchObject({ hash, name: 'New name', favorite: true, lastPlayed: expect.any(Number) })
  })
  it('round-trips state data only for compatible metadata and deletes associated slots', async () => {
    const { hash } = await importRom(new File([romBytes()], 'Demo.nes'))
    const data = new Uint8Array([5, 2, 8])
    const state = await putState(hash, 'fceumm', 'test', 0, data)
    const backup = exportState(state)
    expect(await getState(hash, 'nestopia', 'test', 0)).toBeUndefined()
    await expect(importState(backup, hash, 'nestopia', 'test', 1)).rejects.toThrow(/requires/)
    await expect(importState(backup, 'other', 'fceumm', 'test', 1)).rejects.toThrow(/requires/)
    await expect(importState(backup.slice(0, -1), hash, 'fceumm', 'test', 1)).rejects.toThrow(/incomplete/)
    await importState(backup, hash, 'fceumm', 'test', 1)
    expect((await getState(hash, 'fceumm', 'test', 1))?.data).toEqual(data)
    expect(await listStates(hash)).toHaveLength(2)
    await deleteState(hash, 'fceumm', 'test', 0)
    await deleteRom(hash)
    expect(await listStates(hash)).toHaveLength(0)
    expect(await listRoms()).toHaveLength(0)
  })
})
