import { describe, it, expect, vi, afterEach } from 'vitest'
import { assignPads, defaults, InputRouter, readSettings, storageKey } from '../src/controller/input'
import { remap } from '../src/controller/ControlSettings'

describe('controller routing', () => {
  it('merges device holds and releases all simultaneous controls on blur', () => {
    const send = vi.fn()
    const router = new InputRouter(send)
    router.press('key',0,'a')
    router.press('touch',0,'a')
    router.press('touch2',0,'left')
    router.release('key')
    expect(send.mock.calls).toEqual([[0,'a',true],[0,'left',true]])
    router.clear()
    expect(send.mock.calls.slice(2)).toEqual([[0,'a',false],[0,'left',false]])
  })
  it('keeps ports independent and ignores repeated presses', () => {
    const send = vi.fn()
    const router = new InputRouter(send)
    router.press('a',0,'b'); router.press('a',0,'b'); router.press('b',1,'b')
    router.release('a'); router.release('a')
    expect(send.mock.calls).toEqual([[0,'b',true],[1,'b',true],[0,'b',false]])
  })
  it('reserves explicit gamepad assignments and assigns free ports in order', () => {
    expect(assignPads([0,1],[1,null])).toEqual([1,0])
    expect(assignPads([0],[2,null])).toEqual([undefined,0])
    expect(assignPads([3,5],[null,null])).toEqual([3,5])
  })
  it('swaps conflicting keys across players and shortcuts', () => {
    const settings = remap(defaults(), {player:0,name:'a'}, 'KeyG')
    expect(settings.keys[1].a).toBe('KeyX')
    expect(settings.keys[0].a).toBe('KeyG')
    const next = remap(settings,{player:'shortcut',name:'pause'},'KeyG')
    expect(next.keys[0].a).toBe('Escape')
  })
})
describe('persistent input settings', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('restores saved settings and clamps invalid inputs', () => {
    const settings = defaults()
    settings.keys[1].a = 'Space'
    settings.deadZone = 9
    const getItem = vi.fn().mockReturnValue(JSON.stringify(settings))
    vi.stubGlobal('localStorage', {getItem})
    const value = readSettings()
    expect(getItem).toHaveBeenCalledWith(storageKey)
    expect(value.keys[1].a).toBe('Space')
    expect(value.deadZone).toBe(.9)
  })
  it('recovers from invalid stored JSON', () => {
    vi.stubGlobal('localStorage',{getItem: () => '{'})
    expect(readSettings()).toEqual(defaults())
  })
})
