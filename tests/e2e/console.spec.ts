import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function launchDemo(page: Page) {
  await button(page, 'Library').click()
  await button(page, 'Play Star Forager').click()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
  await expect(page.frameLocator('iframe').locator('canvas').first()).toBeVisible()
}

async function gameImage(page: Page) {
  const pending = page.waitForEvent('download', { timeout: 10000 })
  await button(page, 'Capture screenshot').click()
  const download = await pending
  const path = await download.path()
  if (!path) throw Error('Screenshot download produced no file.')
  const bytes = await readFile(path)
  expect(bytes.subarray(1, 4).toString()).toBe('PNG')
  // Compare decoded pixels. PNG ancillary chunks may vary between captures.
  return page.evaluate(async source => {
    const bitmap = await createImageBitmap(await (await fetch(source)).blob())
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    const colors = new Set(new Uint32Array(pixels.buffer)).size
    const digest = await crypto.subtle.digest('SHA-256', pixels)
    return { colors, hash: Array.from(new Uint8Array(digest)).join('-') }
  }, 'data:image/png;base64,' + bytes.toString('base64'))
}

async function initialImage(page: Page) {
  await expect.poll(async () => (await gameImage(page)).colors).toBeGreaterThan(2)
  return (await gameImage(page)).hash
}

test('desktop console starts with 64-in-1, toggles power, persists settings and enters fullscreen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await expect(page.getByRole('banner')).toBeVisible()
  const header = (await page.getByRole('banner').boundingBox())!
  expect(header.height).toBeLessThan(55)
  await expect(button(page, 'Player 1 RIGHT')).toHaveCount(0)
  await button(page, 'Controller').click()
  await expect(button(page, 'Player 1 RIGHT')).toBeVisible()
  await button(page, 'Controller').click()
  await expect(page.getByRole('heading', { name: '64-in-1', exact: true }).first()).toBeVisible()
  await button(page, 'PRESS START').click()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
  const video = (await page.locator('iframe[title="NES game display"]').boundingBox())!
  expect(video.height).toBeGreaterThan(560)
  await expect(button(page, 'Fullscreen')).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1024, height: 600 })
  const closedHeight = (await page.locator('.screen').boundingBox())!.height
  await button(page, 'Controller').click()
  await expect(page.getByRole('region', { name: 'Virtual controller' })).toBeInViewport({ ratio: 1 })
  await expect(button(page, 'Fullscreen')).toBeInViewport({ ratio: 1 })
  expect((await page.locator('.screen').boundingBox())!.height).toBeLessThan(closedHeight)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(600)
  await button(page, 'Controller').click()
  const menu = await initialImage(page)
  await page.keyboard.down('ShiftRight')
  await expect.poll(async () => (await gameImage(page)).hash).not.toBe(menu)
  await page.keyboard.up('ShiftRight')
  await button(page, 'Power').click()
  await expect(page.getByText('Power off', { exact: true })).toBeVisible()
  await button(page, 'Power on').click()
  await button(page, 'Settings').click()
  const lines = page.getByLabel('CRT scanlines')
  const checked = await lines.isChecked()
  await lines.setChecked(!checked)
  await page.reload()
  await button(page, 'Settings').click()
  await expect(lines).toBeChecked({ checked: !checked })
  await button(page, 'Close').click()
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await button(page, 'Fullscreen').click()
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  }
})

test('plain HTTP on a LAN origin seeds the library and starts 64-in-1', async ({ page, baseURL }) => {
  // Use a private IP origin that Chromium treats as insecure. Route it to the test server.
  const lan = 'http://192.168.1.17:5173'
  await page.route(lan + '/**', async route => {
    const path = route.request().url().slice(lan.length)
    await route.fulfill({ response: await route.fetch({ url: new URL(path, baseURL).href }) })
  })
  await page.goto(lan)
  expect(await page.evaluate(() => window.isSecureContext)).toBe(false)
  expect(await page.evaluate(() => typeof globalThis.crypto.subtle)).toBe('undefined')

  await button(page, 'Library').click()
  await expect(button(page, 'Play 64-in-1')).toBeVisible()
  await expect(button(page, 'Play Star Forager')).toBeVisible()
  await page.getByLabel('Import NES ROMs').setInputFiles('public/games/64-in-1.nes')
  await expect(page.getByRole('status')).toContainText('already in your library')
  await button(page, 'Close').click()
  await page.reload()
  await expect(page.getByRole('heading', { name: '64-in-1', exact: true }).first()).toBeVisible()
  await button(page, 'PRESS START').click()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
  await expect(page.frameLocator('iframe').locator('canvas').first()).toBeVisible()
})

test('phone portrait and landscape show the screen and both sides of the controller', async ({ page }) => {
  for (const [width,height] of [[320,568],[390,844],[844,390]]) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(button(page, 'Player 1 LEFT')).toBeVisible()
    await expect(button(page, 'Player 1 A')).toBeVisible()
    await expect(button(page, 'PRESS START')).toBeVisible()
    await expect(button(page, 'Library')).toBeInViewport({ ratio: 1 })
    await expect(button(page, 'Fullscreen')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(17, 17, 25)')
    if (height > width) {
      const screen = (await page.locator('.screen').boundingBox())!
      expect(screen.width).toBeGreaterThan(width - 35)
      expect(screen.width / screen.height).toBeCloseTo(4 / 3, 1)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})

test('imports and manages a local cartridge, detects duplicates and invalid files', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Library').click()
  const input = page.getByLabel('Import NES ROMs')
  await input.setInputFiles({ name: 'bad.nes', mimeType: 'application/octet-stream', buffer: Buffer.from('invalid') })
  await expect(page.getByRole('status')).toContainText('uncompressed NES ROM')
  // A trailing byte gives this authorized demo a distinct content hash.
  const buffer = Buffer.concat([await readFile('public/games/star-forager.nes'), Buffer.from([1])])
  const cart = { name: 'Local test.nes', mimeType: 'application/octet-stream', buffer }
  await input.setInputFiles(cart)
  await expect(button(page, 'Play Local test')).toBeVisible()
  await input.setInputFiles(cart)
  await expect(page.getByRole('status')).toContainText('already in your library')
  await button(page, 'Rename Local test').click()
  await page.getByLabel('Cartridge name').fill('Edited cart')
  await button(page, 'Save name').click()
  await button(page, 'Favorite Edited cart').click()
  await button(page, 'Favorites').click()
  await expect(button(page, 'Play Edited cart')).toBeVisible()
  await page.reload()
  await button(page, 'Library').click()
  await button(page, 'Play Edited cart').click()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
  await expect(page.locator('iframe')).toHaveCount(1)
  await button(page, 'Library').click()
  await button(page, 'Recent').click()
  await expect(button(page, 'Play Edited cart')).toBeVisible()
})

test('starts a real NES session, accepts input, pauses, resets and reloads saves', async ({ page }) => {
  await page.goto('/')
  await launchDemo(page)
  await button(page, 'Controller').click()
  const baseline = await initialImage(page)
  await page.keyboard.down('ArrowRight')
  await expect(button(page, 'Player 1 RIGHT')).toHaveAttribute('aria-pressed', 'true')
  // This original ROM changes pixels only on input. Hold long enough for a few NES frames.
  await expect.poll(async () => (await gameImage(page)).hash).not.toBe(baseline)
  await page.keyboard.up('ArrowRight')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Resume game')).toBeVisible()
  await button(page, 'Resume game').click()
  await button(page, 'Save slots').click()
  await button(page, 'Save here').click()
  await expect(button(page, 'Load state')).toBeEnabled()
  await button(page, 'Load state').click()
  await expect(page.getByRole('status')).toContainText('Save state loaded')
  await button(page, 'Close').click()
  await button(page, 'Reset').click()
  await expect(page.getByRole('status')).toContainText('Console reset')
  await expect.poll(async () => (await gameImage(page)).hash).toBe(baseline)
  await expect(button(page, 'Pause')).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(1)
})

test('Nestopia executes the original two-game multicart menu and resets to it', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Settings').click()
  await page.getByLabel('Emulation core').selectOption('nestopia')
  await button(page, 'Close').click()
  await button(page, 'Library').click()
  await button(page, 'Play Orbit Duo').click()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
  const menuImage = await initialImage(page)
  await page.keyboard.down('ArrowDown')
  await expect.poll(async () => (await gameImage(page)).hash).not.toBe(menuImage)
  await page.keyboard.up('ArrowDown')
  await page.locator('main').focus()
  await page.keyboard.down('Enter')
  const first = (await gameImage(page)).hash
  await page.keyboard.up('Enter')
  // Meteor Watch runs an animated hazard after selecting the second entry.
  await expect.poll(async () => (await gameImage(page)).hash).not.toBe(first)
  await button(page, 'Reset').click()
  await expect.poll(async () => (await gameImage(page)).hash).toBe(menuImage)
})

test('simultaneous mobile touches move the playable demo and release both controls', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  try {
    const page = await context.newPage()
    await page.goto('/')
    await launchDemo(page)
    const initial = await initialImage(page)
    const right = button(page, 'Player 1 RIGHT')
    const a = button(page, 'Player 1 A')
    await right.scrollIntoViewIfNeeded()
    const points = await Promise.all([right,a].map(async (el,index) => {
      const box = await el.boundingBox()
      if (!box) throw Error('Missing touch target')
      return { id: index + 1, x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }))
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
    await expect(right).toHaveAttribute('aria-pressed','true')
    await expect(a).toHaveAttribute('aria-pressed','true')
    // Allow the emulated NES to poll the controller during multiple video frames.
    await page.waitForTimeout(200)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(right).toHaveAttribute('aria-pressed','false')
    await expect(a).toHaveAttribute('aria-pressed','false')
    await expect.poll(async () => (await gameImage(page)).hash).not.toBe(initial)
  } finally { await context.close() }
})

test('shows a loading and recoverable emulator failure', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ serviceWorkers: 'block', baseURL })
  try {
    const page = await context.newPage()
    let release!: () => void
    const hold = new Promise<void>(resolve => { release = resolve })
    await page.route('**/emulator/loader.js', async route => { await hold; await route.abort() })
    await page.goto('/')
    await button(page, 'PRESS START').click()
    try { await expect(page.getByText('Reading cartridge…')).toBeVisible() }
    finally { release() }
    await expect(page.getByText('Cartridge error', { exact: true })).toBeVisible()
    await page.unroute('**/emulator/loader.js')
    await button(page, 'Retry').click()
    await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
  } finally { await context.close() }
})

for (const fallback of [false, true]) {
  test(`Press Start opens touch fullscreen in both orientations (${fallback ? 'viewport fallback' : 'native'})`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 },
    })
    try {
      if (fallback) {
        await context.addInitScript(() => {
          Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { value: undefined })
        })
      }
      const page = await context.newPage()
      await page.goto('/')
      await button(page, 'PRESS START').tap()
      await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
      const exit = button(page, 'Exit fullscreen')
      await expect(exit).toBeVisible()
      await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(!fallback)
      await expect(page.frameLocator('iframe').locator('.ejs_virtualGamepad_open')).toBeHidden()

      const left = button(page, 'Player 1 LEFT')
      const a = button(page, 'Player 1 A')
      const start = button(page, 'Player 1 START')
      for (const [width, height] of [[320, 568], [844, 390]]) {
        await page.setViewportSize({ width, height })
        const screen = await page.locator('.screen').boundingBox()
        expect(screen).toEqual({ x: 0, y: 0, width, height })
        for (const control of [left, a, start, exit]) {
          await expect(control).toBeInViewport({ ratio: 1 })
        }
        const leftBox = (await left.boundingBox())!
        const actionBox = (await a.boundingBox())!
        const startBox = (await start.boundingBox())!
        expect(leftBox.x + leftBox.width).toBeLessThan(startBox.x)
        expect(startBox.x + startBox.width).toBeLessThan(actionBox.x)
        expect(await a.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgba(252, 251, 237, 0.25)')
      }

      const cdp = await context.newCDPSession(page)
      const points = await Promise.all([left, a].map(async (control, index) => {
        const box = (await control.boundingBox())!
        return { id: index + 1, x: box.x + box.width / 2, y: box.y + box.height / 2 }
      }))
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
      await expect(left).toHaveAttribute('aria-pressed', 'true')
      await expect(a).toHaveAttribute('aria-pressed', 'true')
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect(left).toHaveAttribute('aria-pressed', 'false')
      await expect(a).toHaveAttribute('aria-pressed', 'false')
      await exit.tap()
      await expect(exit).toHaveCount(0)
      await expect(button(page, 'Pause')).toBeVisible()
      expect((await page.locator('.screen').boundingBox())!.height).toBeLessThan(270)
      await button(page, 'Fullscreen').tap()
      await expect(exit).toBeVisible()
    } finally { await context.close() }
  })
}

test('players can drag, customize, save and apply separate touch layouts', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 },
  })
  try {
    const page = await context.newPage()
    await page.goto('/')
    await button(page, 'PRESS START').tap()
    await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
    await button(page, 'Edit touch layout').tap()
    const editor = page.getByRole('dialog', { name: 'Touch layout' })
    const control = button(page, 'Position A')
    await expect(control).toBeVisible()
    const box = (await control.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{x, y}] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{x: x - 45, y: y - 60}] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    const moved = (await control.boundingBox())!
    expect(moved.x).toBeLessThan(box.x - 25)
    expect(moved.y).toBeLessThan(box.y - 40)
    await editor.getByRole('slider', {name: 'A size', exact: true}).press('End')
    await editor.getByLabel('Selected control').selectOption('turbo-a')
    await editor.getByLabel('Show Turbo A').uncheck()
    await editor.getByRole('slider', { name: /Opacity/ }).press('End')
    await button(page, 'landscape').tap()
    await button(page, 'Mirror').tap()
    await button(page, 'Save layout').tap()
    await expect(editor).toHaveCount(0)
    await expect(button(page, 'Player 1 Turbo A')).toHaveCount(0)
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('retro64-touch-layouts-v1')!))
    expect(saved.portrait.controls.a.x).toBeLessThan(75)
    expect(saved.portrait.controls.a.size).toBe(26)
    expect(saved.portrait.opacity).toBe(90)
    expect(saved.landscape.controls.a.x).toBe(7)
    expect(saved.landscape.controls['turbo-a'].visible).toBe(true)

    await page.reload()
    await button(page, 'PRESS START').tap()
    await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
    await expect(button(page, 'Exit fullscreen')).toBeVisible()
    await expect(button(page, 'Player 1 Turbo A')).toHaveCount(0)
    await expect(button(page, 'Player 1 A')).toHaveCSS('background-color', 'rgba(252, 251, 237, 0.9)')
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(button(page, 'Player 1 Turbo A')).toBeVisible()
    await expect(button(page, 'Player 1 A')).toHaveCSS('background-color', 'rgba(252, 251, 237, 0.25)')
    await expect.poll(async () => (await button(page, 'Player 1 A').boundingBox())!.x).toBeLessThan(100)
  } finally { await context.close() }
})

test('warm production installation reloads and plays a stored cartridge offline', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }))
    }
  })
  const source = await readFile('public/games/star-forager.nes')
  await button(page, 'Library').click()
  await page.getByLabel('Import NES ROMs').setInputFiles({
    name: 'Offline cart.nes', mimeType: 'application/octet-stream',
    buffer: Buffer.concat([source, Buffer.from([2])]),
  })
  await button(page, 'Play Offline cart').click()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
  await button(page, 'Power').click()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Television' })).toBeVisible()
  await button(page, 'Library').click()
  await button(page, 'Play Offline cart').click()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 50000 })
  await expect(page.frameLocator('iframe').locator('canvas').first()).toBeVisible()
})
