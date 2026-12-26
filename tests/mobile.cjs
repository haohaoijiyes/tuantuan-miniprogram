// Optional browser smoke test, requires Playwright and Chromium.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { readFile } = require('node:fs/promises')
const { output } = require('../web/preview.cjs')

async function exportSave(page, expectedLife = { entries: [], sleepSince: '' }) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出存档' }).tap(),
  ])
  assert.match(download.suggestedFilename(), /^tuantuan-\d{4}-[\dTZ-]+\.json$/)
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'))
  assert.equal(backup.format, 'tuantuan')
  assert.equal(backup.version, 4)
  assert.equal(new Date(backup.exportedAt).toISOString(), backup.exportedAt)
  assert.deepEqual(backup.data.life, expectedLife)
  const { life, ...game } = backup.data
  return game
}

async function checkLife(page) {
  const el = selector => page.locator(selector)
  const tap = selector => el(selector).tap()
  const save = () => tap('.entry-form .life-save')
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('tuantuan.life')))
  await tap('.destination[data-tab=diary]')
  await tap('[data-ml="200"]')
  assert.equal(await el('.water-total').innerText(), '200')
  await tap('.undo')
  assert.equal(await el('.water-total').innerText(), '0')
  await tap('.custom')
  await el('input.life-input').fill('245')
  await save()
  await tap('.sc-meal')
  await tap('[data-option="早餐"]')
  await el('input.life-input').fill('粥和 <b>玉米</b>')
  await save()
  assert.equal(await el('.entry-text:visible').innerText(), '粥和 <b>玉米</b>')
  await tap('.log-edit[data-kind=meal]')
  await el('input.life-input').fill('鸡丝粥')
  await save()
  await tap('.sc-weight')
  await el('input.life-input').fill('52.35')
  await save()
  await tap('.sc-mood')
  await tap('.mini-mood[data-option="有点开心"]')
  await el('.mood-lines').fill('春天\n出门了')
  await save()
  await tap('.time-sleep')
  await page.reload()
  await tap('.destination[data-tab=diary]')
  assert.ok(await el('.lights-out').isVisible())
  const life = await read()
  assert.ok(life.sleepSince)
  assert.deepEqual(life.entries.map(r => r.value), [52.35, '鸡丝粥', 245])
  const game = await exportSave(page, life)
  assert.equal(game.moodRecords[0].mood, '有点开心')
  assert.equal(game.moodRecords[0].text, '春天\n出门了')
  page.once('dialog', dialog => dialog.accept())
  await tap('.stop-sleep')
  await tap('.destination[data-tab=review]')
  assert.ok(await el('.selected-date .mood-dot').isVisible())
  assert.equal(await el('.bar-label').last().innerText(), '245')
  await tap('[data-metric=weight]')
  assert.equal(await el('.bar-label').last().innerText(), '52.35')
  await tap('.write-day')
  await el('.pick-day input').fill('2024-02-29')
  await tap('[data-ml="100"]')
  assert.equal((await read()).entries[0].when.slice(0,10), '2024-02-29')
  page.once('dialog', dialog => dialog.accept())
  await tap('.log-delete[data-kind=water]')
  assert.equal(await el('.water-total').innerText(), '0')
  await tap('.back-today')
  assert.equal(await el('.water-total').innerText(), '245')
  await page.evaluate(() => localStorage.setItem('tuantuan.life', '{"entries":[{}],"sleepSince":""}'))
  await tap('#export-save')
  assert.match(await el('#backup-status').innerText(), /未导出/)
  await page.evaluate(() => localStorage.removeItem('tuantuan.life'))
}

const original = { accessory: 'bow', outfit: 'plain', background: 'room', layout: {} }

async function checkStudio(page) {
  const el = selector => page.locator(selector)
  const tap = selector => el(selector).tap()
  await page.evaluate(() => localStorage.setItem('tuantuan.accessory', JSON.stringify('flower')))
  await page.reload()
  await tap('.open-closet')
  assert.ok(await el('.chosen[data-id="flower"]').isVisible())
  await tap('.shuffle')
  assert.ok(await el('.clothes').isVisible())
  await tap('[data-id="none"]')
  assert.ok(await el('.hat').isHidden())
  await tap('.cancel-design')
  assert.ok(await el('.clothes').isHidden())
  await tap('.open-closet')
  await tap('[data-id="jam"]')
  await tap('[data-id="crown"]')
  assert.deepEqual(await exportSave(page), { ...original, kitten: null, accessory: 'flower', moodRecords: [] })
  await tap('.save-design')
  await tap('.open-decor')
  await tap('[data-id="garden"]')
  for (const piece of ['lamp', 'books', 'pot', 'nest', 'cloud']) {
    await tap('.choice[data-piece="' + piece + '"]')
  }
  assert.equal(await el('.furniture:visible').count(), 5)
  await tap('.choice[data-piece="books"]')
  assert.equal(await el('.furniture:visible').count(), 4)
  const target = '.move-piece[data-piece="nest"]'
  const box = await el(target).boundingBox()
  const scene = await el('.scene').boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints})
  await touch('touchStart', [{ x, y }])
  // A deliberate drag, with a pause before release to avoid a synthetic flick.
  for (let step = 1; step <= 7; step++) {
    await touch('touchMove', [{ x: x + scene.width * .05 * step, y }])
  }
  await page.waitForTimeout(120)
  await touch('touchEnd', [])
  await cdp.detach()
  assert.ok((await el(target).boundingBox()).x - box.x > scene.width * .32)
  await tap('.save-design')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tuantuan.studio')))
  assert.equal(saved.background, 'garden')
  assert.equal(saved.outfit, 'jam')
  assert.equal(saved.accessory, 'crown')
  assert.ok(Math.abs(saved.layout.nest.x - 48) < 1)
  await page.reload()
  assert.equal(await el('.furniture:visible').count(), 4)
  assert.ok(await el('.clothes').isVisible())
  await tap('.open-decor')
  await tap('.reset-design')
  assert.equal(await el('.furniture:visible').count(), 0)
  await tap('.cancel-design')
  assert.deepEqual(await exportSave(page), { ...saved, kitten: null, moodRecords: [] })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), scene.width)
  return saved
}

async function checkKitten(page) {
  const el = selector => page.locator(selector)
  const tap = selector => el(selector).tap()
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('tuantuan.kitten')))
  await tap('.cat-entry')
  await tap('.cat-back')
  assert.equal(await saved(), null)
  await tap('.cat-entry')
  await tap('.adopt')
  assert.equal((await saved()).bond, 0)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const meal = '[data-care="kibble"]'
  const feed = async hit => {
    const start = await el(meal).boundingBox()
    const spot = await el('.touch-cat').boundingBox()
    const x = start.x + start.width / 2
    const y = start.y + start.height / 2
    const endX = hit ? spot.x + spot.width / 2 : 10
    const endY = spot.y + spot.height / 2
    await touch('touchStart', [{ x, y }])
    for (let i = 1; i <= 7; i++) {
      await touch('touchMove', [{ x: x + (endX - x) * i / 7, y: y + (endY - y) * i / 7 }])
    }
    assert.ok(await el('.carried').isVisible())
    await page.waitForTimeout(120)
    await touch('touchEnd', [])
    assert.ok(await el('.carried').isHidden())
  }
  await feed(false)
  assert.equal((await saved()).mealAt, null)
  await feed(true)
  await cdp.detach()
  const mealAt = (await saved()).mealAt
  assert.ok(mealAt)
  assert.match(await el('.belly').innerText(), /吃饱/)
  await tap(meal)
  assert.ok(await el('.cat-full').isVisible())
  for (const action of ['fish', 'treat', 'play', 'bath', 'sleep', 'stroke', 'collar', 'bed']) {
    await tap('[data-care="' + action + '"]')
    assert.ok(await el('.scene.cat-' + action).isVisible(), action)
  }
  const cat = await saved()
  assert.equal(cat.bond, 1)
  assert.equal(cat.mealAt, mealAt)
  assert.equal(cat.collar, 'pink')
  assert.equal(cat.bed, 'lemon')
  await tap('.cat-back')
  await page.reload()
  const small = await el('.cat-spot').boundingBox()
  const rabbit = await el('.rabbit').boundingBox()
  assert.ok(small.height < rabbit.height / 2)
  await tap('.visit-cat')
  assert.ok(await el('.adopt').isHidden())
  assert.ok((await el('.cat-spot').boundingBox()).height > small.height)
  assert.match(await el('.belly').innerText(), /吃饱/)
  assert.match(await el('.mood-cat').innerText(), /自在/)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), await el('.scene').evaluate(n => n.clientWidth))
  await tap('.cat-back')
  return cat
}

async function checkPlay(page) {
  const el = selector => page.locator(selector)
  const tap = selector => el(selector).tap()
  await tap('.reset')
  assert.equal(await el('.tool').count(), 5)
  for (const name of ['hammer', 'slipper', 'pie', 'feather', 'water']) {
    await tap('.tool-' + name)
    assert.ok(await el('.scene.' + name + ' .fx-' + name).isVisible())
  }
  assert.ok(await el('.scene.trick-stars .stars').isVisible())
  assert.match(await el('.speech').innerText(), /5 连击/)
  await tap('.sound-toggle')
  assert.match(await el('.speech').innerText(), /已开启/)
  await tap('.sound-toggle')
  await tap('.reset')
  const box = await el('.lion .target').boundingBox()
  const x = Math.round(box.x + box.width / 2)
  const y = Math.round(box.y + box.height / 2)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, ...xs) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: xs.map((x, id) => ({ x, y, id })),
  })
  await touch('touchStart', x - 34, x + 34)
  await touch('touchMove', x - 16, x + 16)
  assert.ok(await el('.scene.pinch').isVisible())
  assert.match(await el('.lion .motion').getAttribute('style'), /scale\(0\.68/)
  await touch('touchEnd')
  assert.ok(await el('.scene.land').isVisible())
  await tap('.reset')
  await touch('touchStart', x)
  await touch('touchMove', x - 44)
  assert.ok(await el('.scene.drag').isVisible())
  await touch('touchMove', x - 156)
  await touch('touchEnd')
  assert.ok(await el('.scene.fly').isVisible())
  await el('.scene.land').waitFor()
  await tap('.reset')
  await touch('touchStart', x)
  await el('.scene.drag').waitFor()
  await touch('touchCancel')
  assert.equal(await el('.lion').getAttribute('style'), '')
  assert.equal(await el('.scene.drag').count(), 0)
  await cdp.detach()
  await tap('.lion .target')
  assert.ok(await el('.scene.pet').isVisible())
  assert.ok(await el('tuantuan-room img').evaluateAll(imgs => imgs.every(img => img.naturalWidth)))
}

async function check(browser, width, url) {
  const page = await browser.newPage({
    viewport: { width, height: 720 }, isMobile: true, hasTouch: true,
  })
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', res => { if (res.status() >= 400) errors.push(res.status()) })
  const el = selector => page.locator(selector)
  const tap = selector => el(selector).tap()
  if (!url) {
    // Serve only the generated bytes on an isolated browser origin. Fail any
    // extra request so the download cannot accidentally depend on a server.
    await page.route('**/*', route => {
      if (route.request().url() === 'http://localhost/tuantuan.html') {
        return route.fulfill({ path: output, contentType: 'text/html; charset=utf-8' })
      }
      errors.push(route.request().url())
      return route.abort()
    })
  }
  await page.goto(url || 'http://localhost/tuantuan.html')
  assert.equal(await el('.mood').count(), 6)
  assert.equal(await el('.actor').count(), 2)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  assert.ok(await el('main img').evaluateAll(imgs => imgs.length > 10 && imgs.every(img => img.naturalWidth)))
  assert.deepEqual(await exportSave(page), { ...original, kitten: null, moodRecords: [] })
  const look = await checkStudio(page)
  const kitten = await checkKitten(page)
  await checkPlay(page)
  await tap('.rabbit .target')
  assert.ok(await el('.scene.hop').isVisible())
  await tap('.accessory')
  await tap('.lion .target')
  assert.ok(await el('.scene.pet').isVisible())
  await tap('.box')
  await tap('.box')
  assert.match(await el('.speech').innerText(), /2 连击/)
  await tap('.cuddle')
  assert.ok(await el('.scene.hug').isVisible())
  assert.match(await el('.note-title').innerText(), /抱住团团/)
  await tap('[data-id="happy"]')
  assert.match(await el('.speech').innerText(), /蹦高高/)
  const note = await el('.note-title').innerText()
  await tap('.next-button')
  assert.notEqual(await el('.note-title').innerText(), note)
  await tap('.breath')
  await tap('.breath-panel .small-button:visible')
  assert.match(await el('.breath-orb').innerText(), /吸气/)
  await tap('.breath-panel .small-button:visible')
  assert.match(await el('.breath-orb').innerText(), /24 秒/)
  await tap('.journal')
  const draft = '<b>今天开心</b> & {{hello}}'
  await el('.record-input').fill(draft)
  await tap('.small-button:visible')
  assert.equal(await el('.record-text').innerText(), draft)
  assert.equal(await el('.record-text b').count(), 0)
  await el('.record-input').fill('今天有彩虹 🌈')
  await tap('.small-button:visible')
  const records = await page.evaluate(() => {
    localStorage.setItem('unrelated', 'private')
    return JSON.parse(localStorage.getItem('tuantuan.moodRecords'))
  })
  assert.equal(records.length, 2)
  await page.reload()
  // Export without opening the journal. Only app data should be present.
  assert.deepEqual(await exportSave(page), { ...look, kitten, accessory: 'bow', moodRecords: records })
  assert.match(await el('.rabbit .hat').getAttribute('src'), /^data:image/)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('tuantuan.studio')).accessory), 'bow')
  await tap('.journal')
  assert.equal(await el('.record-text').first().innerText(), '今天有彩虹 🌈')
  page.once('dialog', dialog => dialog.accept())
  await el('.delete-button').first().tap()
  assert.equal(await el('.record-text').innerText(), draft)
  await el('.record-input').fill('还没保存')
  assert.deepEqual(await exportSave(page), { ...look, kitten, accessory: 'bow', moodRecords: [records[1]] })
  assert.match(await el('#backup-status').innerText(), /草稿未导出/)
  assert.equal(await el('.record-input').inputValue(), '还没保存')
  page.once('dialog', dialog => dialog.dismiss())
  await tap('.delete-button')
  assert.equal(await el('.record').count(), 1)
  page.once('dialog', dialog => dialog.accept())
  await tap('.delete-button')
  assert.equal(await el('.record').count(), 0)
  await checkLife(page)
  await page.evaluate(() => localStorage.setItem('tuantuan.moodRecords', 'bad JSON'))
  await tap('#export-save')
  assert.match(await el('#backup-status').innerText(), /未导出/)
  assert.deepEqual(errors, [])
  await page.close()
  console.log('Mobile interactions OK:', width, url ? 'server' : 'standalone')
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN })
  try {
    for (const width of [320, 375, 430]) await check(browser, width, process.argv[2])
    if (process.argv[2]) await check(browser, 375)
  } finally {
    await browser.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
