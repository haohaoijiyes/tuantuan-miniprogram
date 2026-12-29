// Browser integration against the same files and project path used by Pages.
const { chromium } = require('playwright')
const { readFile } = require('node:fs/promises')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { build, server, site } = require('../web/preview.cjs')
const { buildSite } = require('../web/site.cjs')

async function main() {
  const prefix = '/tuantuan-miniprogram/'
  let files = site()
  const http = server(prefix, () => files).listen(0, '127.0.0.1')
  await once(http, 'listening')
  const base = 'http://127.0.0.1:' + http.address().port + prefix
  // A fresh temporary profile is needed because incognito blocks PWA installation.
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROMIUM_BIN,
    viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true,
  })
  try {
    const errors = []
    context.setDefaultTimeout(8000)
    context.on('page', p => p.on('pageerror', e => errors.push(e.message)))
    let page = await context.newPage()
    const el = selector => page.locator(selector)
    const tap = selector => el(selector).tap()
    const ready = () => el('#offline-state.ready').waitFor()
    const saved = () => page.evaluate(() => ({ ...localStorage }))
    const pick = obj => el('#save-file').setInputFiles({
      name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(obj)),
    })
    const reloadAfter = async fn => {
      page.once('dialog', d => d.accept())
      await Promise.all([page.waitForEvent('load'), fn()])
      await ready()
    }

    await page.goto(base + '?v=2.11')
    await ready()
    const cdp = await context.newCDPSession(page)
    const { errors: manifestErrors, url } = await cdp.send('Page.getAppManifest')
    assert.deepEqual(manifestErrors, [])
    assert.equal(url, base + 'manifest.webmanifest')
    assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, [])
    await cdp.detach()
    await tap('#install-menu')
    await tap('[data-platform=ios]')
    assert.match(await el('#ios-tip').innerText(), /Safari.*共享.*添加到主屏幕.*作为网页 App 打开.*新图标/s)
    await tap('[data-platform=android]')
    assert.match(await el('#android-tip').innerText(), /Edge/)
    await tap('#go-saves')
    assert.ok(await el('#import-save').isVisible())

    await tap('.cuddle')
    await tap('.farm-link')
    await tap('.plot-box[data-slot="0"]')
    await tap('.farm-tab[data-panel=ranch]')
    await tap('[data-op=adopt][data-id=cow]')
    await tap('[data-op=nurse][data-id=cow]')
    await tap('.farm-tab[data-panel=cafe]')
    await tap('[data-op=openCafe]')
    await tap('.cafe-ticket [data-panel=cook]')
    await tap('[data-op=cook][data-id=pudding]')
    await tap('.cookbook [data-panel=cafe]')
    assert.ok(await el('[data-op=serve]').isVisible())
    await tap('.destination[data-tab=home]')
    await tap('.journal')
    await el('.record-input').fill('离线测试 <b>一朵云</b>')
    await tap('.small-button:visible')
    await page.evaluate(async () => {
      localStorage.setItem('unrelated', 'unchanged')
      await caches.open('some-unrelated-cache')
    })
    const [download] = await Promise.all([page.waitForEvent('download'), tap('#export-save')])
    const backup = JSON.parse(await readFile(await download.path(), 'utf8'))
    assert.equal(backup.data.market.balance, 10)
    assert.equal(backup.data.market.farm.made.pudding, 1)
    assert.equal(backup.data.market.farm.cafe.dish, 'pudding')
    assert.equal(backup.data.market.farm.fields[0].id, 'berryfruit')
    assert.equal(backup.data.moodRecords.length, 1)
    assert.ok(backup.data.market.farm.herd.cow.started > 0)
    const original = await saved()
    // Simulated OS dialogs only. No access to the host file system or real share targets.
    const device = await context.newPage()
    await device.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true })
      if (location.search === '?share') {
        window.showSaveFilePicker = undefined
        Object.defineProperty(navigator, 'canShare', { value: ({ files }) => files[0].type === 'text/plain' })
        Object.defineProperty(navigator, 'share', { value: async ({ files }) => { window.shared = files[0] } })
      } else {
        window.showSaveFilePicker = async ({ suggestedName }) => {
          if (window.cancelSave) throw new DOMException('Cancel', 'AbortError')
          return {
            createWritable: async () => ({
              write: async text => { window.written = text },
              close: async () => { window.closedFile = true },
            }),
            getFile: async () => new File([window.truncate ? '{}' : window.written], suggestedName),
          }
        }
      }
    })
    await device.goto(base + '?picker')
    assert.equal(await device.locator('#install-menu').innerText(), '应用设置')
    await device.locator('#save-as').tap()
    await device.locator('#backup-status:not(:empty)').waitFor()
    assert.match(await device.locator('#backup-status').innerText(), /已写入并核对.*\.txt/)
    assert.ok(await device.evaluate(() => window.closedFile))
    assert.deepEqual(JSON.parse(await device.evaluate(() => window.written)).data, backup.data)
    await device.evaluate(() => { window.truncate = true })
    await device.locator('#save-as').tap()
    await device.locator('#backup-status.error').waitFor()
    assert.match(await device.locator('#backup-status').innerText(), /无法确认/)
    await device.evaluate(() => { window.cancelSave = true })
    await device.locator('#save-as').tap()
    assert.match(await device.locator('#backup-status').innerText(), /已取消/)
    await device.goto(base + '?share')
    device.once('dialog', d => d.dismiss())
    await device.locator('#save-as').tap()
    assert.equal(await device.evaluate(() => window.shared), undefined)
    device.once('dialog', d => d.accept())
    await device.locator('#save-as').tap()
    const shared = await device.evaluate(async () => [window.shared.name, await window.shared.text()])
    assert.match(shared[0], /\.txt$/)
    assert.deepEqual(JSON.parse(shared[1]).data, backup.data)
    await device.locator('#check-file').setInputFiles({
      name: shared[0], mimeType: 'text/plain', buffer: Buffer.from(shared[1]),
    })
    await device.locator('#backup-status').filter({ hasText: '与当前进度一致' }).waitFor()
    await device.close()
    assert.deepEqual(await saved(), original)
    console.log('OK: picker write verification, mismatch, cancellation and TXT file handoff')
    // If Cache Storage itself fails, a working network must still load the app.
    const worker = context.serviceWorkers().find(w => w.url() === base + 'sw.js')
    await worker.evaluate(() => {
      self.originalOpen = caches.open
      caches.open = async () => { throw Error('Cache Storage unavailable') }
    })
    await page.reload()
    await el('.rabbit .target').waitFor()
    await el('#offline-state').filter({ hasText: '离线尚未就绪' }).waitFor()
    await context.setOffline(true)
    assert.equal((await page.reload()).status(), 503)
    await context.setOffline(false)
    await worker.evaluate(() => { caches.open = self.originalOpen })
    await page.getByRole('link', { name: '重新打开' }).tap()
    await ready()
    assert.deepEqual(await saved(), original)
    console.log('OK: startup with inaccessible cache, offline retry and save retention')
    const status = el('#backup-status')
    await el('#check-file').setInputFiles(await download.path())
    await status.filter({ hasText: '与当前进度一致' }).waitFor()
    await el('#check-file').setInputFiles({
      name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"format":'),
    })
    await status.filter({ hasText: '无法读取文件' }).waitFor()
    await page.evaluate(() => {
      // Simulate a browser with no usable download or clipboard integration.
      URL.createObjectURL = () => { throw Error('Unavailable') }
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    })
    await tap('#export-save')
    assert.match(await status.innerText(), /文字备份/)
    await tap('#text-save')
    assert.match(await el('#save-summary').innerText(), /10 枚萝萝币/)
    await tap('#copy-save')
    const text = await el('#manual-copy').inputValue()
    assert.deepEqual(JSON.parse(text).data, backup.data)
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text } } })
    })
    await tap('#copy-save')
    assert.deepEqual(JSON.parse(await page.evaluate(() => window.copied)).data, backup.data)
    assert.ok(await el('#manual-copy').isHidden())
    await el('#paste-save').fill(text)
    await tap('#check-text')
    assert.match(await status.innerText(), /与当前进度一致/)
    assert.ok(await el('#restore-text').isVisible())
    await el('#paste-save').fill(text.slice(0, -1))
    assert.ok(await el('#restore-text').isHidden())
    await tap('#check-text')
    assert.match(await status.innerText(), /完整的存档文字/)
    await tap('#text-save')
    assert.equal(await el('#paste-save').inputValue(), '')
    assert.equal(await el('#manual-copy').inputValue(), '')
    assert.deepEqual(await saved(), original)
    console.log('OK: file verification, download failure, clipboard fallback and incomplete text')

    // Close the page, launch from the manifest URL with the server unreachable.
    await page.close()
    await context.setOffline(true)
    page = await context.newPage()
    await page.goto(base)
    await ready()
    assert.deepEqual(await saved(), original)
    await tap('.farm-link')
    assert.equal(await el('.plot-box .plot-name').first().innerText(), '草莓')
    await tap('.farm-tab[data-panel=cafe]')
    await tap('[data-op=serve]')
    assert.equal(JSON.parse((await saved())['tuantuan.market']).farm.cafe.served, 1)
    await tap('.destination[data-tab=home]')
    await tap('.journal')
    assert.match(await el('.record-text').innerText(), /<b>一朵云<\/b>/)
    await tap('.rabbit .target')
    const before = await saved()
    assert.equal(JSON.parse(before['tuantuan.market']).balance, 40)
    console.log('OK: installability, subpath, offline launch and gameplay')

    await tap('#text-save')
    await el('#paste-save').fill(text)
    await tap('#check-text')
    assert.match(await el('#backup-status').innerText(), /与当前进度有差异/)
    assert.deepEqual(await saved(), before)
    page.once('dialog', d => d.dismiss())
    await tap('#restore-text')
    assert.deepEqual(await saved(), before)
    await reloadAfter(() => tap('#restore-text'))
    assert.equal((await saved())['tuantuan.market'], original['tuantuan.market'])
    await reloadAfter(() => tap('#undo-import'))
    assert.equal((await saved())['tuantuan.market'], before['tuantuan.market'])
    const legacy = structuredClone(backup)
    delete legacy.data.market.farm.fields[0].duration
    delete legacy.data.market.ledger
    delete legacy.data.market.farm.herd
    delete legacy.data.market.farm.cafe
    delete legacy.data.market.farm.made
    delete legacy.data.market.farm.bag.blueberrySeed
    delete legacy.data.market.farm.bag.pumpkinSeed
    await reloadAfter(() => pick(legacy))
    const oldFarm = JSON.parse((await saved())['tuantuan.market']).farm
    assert.deepEqual(oldFarm, legacy.data.market.farm)
    await reloadAfter(() => tap('#undo-import'))
    assert.deepEqual(JSON.parse((await saved())['tuantuan.market']).farm, JSON.parse(before['tuantuan.market']).farm)
    console.log('OK: pre-ranch backup and recovery of offline feeding times')
    const afterUndo = await saved()
    const corrupt = structuredClone(backup)
    corrupt.data.market.farm.bag.feed = -1
    for (const file of [corrupt, { ...backup, version: 123 }, { ...backup, data: {} }]) {
      await pick(file)
      await el('#backup-status.error').waitFor()
      assert.deepEqual(await saved(), afterUndo)
    }
    page.once('dialog', d => d.dismiss())
    await pick(backup)
    assert.deepEqual(await saved(), afterUndo)
    await page.evaluate(() => {
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function(key, value) {
        if (key === 'tuantuan.life') {
          Storage.prototype.setItem = set
          throw new DOMException('full', 'QuotaExceededError')
        }
        return set.call(this, key, value)
      }
    })
    page.once('dialog', d => d.accept())
    await pick(backup)
    await el('#backup-status').filter({ hasText: '已保留原存档' }).waitFor()
    assert.deepEqual(await saved(), afterUndo)
    await reloadAfter(() => pick(backup))
    assert.equal((await saved())['tuantuan.market'], original['tuantuan.market'])
    assert.equal((await saved()).unrelated, 'unchanged')
    await reloadAfter(() => tap('#undo-import'))
    assert.equal((await saved())['tuantuan.market'], before['tuantuan.market'])
    page.once('dialog', d => d.accept())
    await tap('#clear-previous')
    assert.equal((await saved())['tuantuan.beforeImport'], undefined)
    console.log('OK: offline import, rejection, cancellation, failed write rollback and undo')

    // Buy and decorate in an offline, disposable profile, then round-trip a real export.
    await page.evaluate(() => {
      const w = JSON.parse(localStorage.getItem('tuantuan.market'))
      w.farm.bag.wheat = 1
      w.farm.grades = { wheat: [0, 1, 0] }
      localStorage.setItem('tuantuan.market', JSON.stringify({ ...w, balance: 3500 }))
    })
    await tap('.open-decor')
    await tap('.choice[data-piece=nest]')
    await tap('.design-tabs [data-panel=rooms]')
    await tap('[data-room=orchard]')
    assert.ok(await el('[data-project=build]').isDisabled())
    await tap('[data-project=wish]')
    await tap('[data-room=balcony]')
    page.once('dialog', d => d.accept())
    await tap('[data-project=build]')
    await tap('.design-tabs [data-panel=sets]')
    await tap('[data-suite=story]')
    await tap('.save-design')
    await tap('[data-daily=furniture]')
    await tap('.suite-play')
    assert.ok(await el('.suite-fx').isVisible())
    await tap('.farm-link')
    await tap('[data-pace=slow]')
    await tap('[data-seed=blueberry]')
    await tap('[data-op=sowAll]')
    await tap('[data-op=waterAll]')
    await tap('[data-pace=quick]')
    assert.match(await el('.plot-box[data-slot="1"]').innerText(), /慢养/)
    await tap('.farm-tab[data-panel=work]')
    page.once('dialog', d => d.accept())
    await tap('[data-op=install][data-id=mill]')
    page.once('dialog', d => d.accept())
    await tap('[data-op=process][data-input=wheat]')
    await tap('.destination[data-tab=home]')
    const [file] = await Promise.all([page.waitForEvent('download'), tap('#export-save')])
    const built = JSON.parse(await readFile(await file.path(), 'utf8'))
    assert.equal(built.data.market.farm.fields[1].duration, 27000)
    assert.equal(built.data.market.farm.works.mill.grade, 2)
    assert.equal(built.data.market.farm.works.mill.output, 'flour')
    assert.equal(built.data.market.wish, 'orchard')
    assert.equal(built.data.otherRooms.home.layout.nest.x, 13)
    assert.equal(built.data.space, 'balcony')
    await reloadAfter(() => pick(backup))
    await reloadAfter(() => pick(built))
    assert.deepEqual(JSON.parse((await saved())['tuantuan.market']), built.data.market)
    assert.equal(await el('.furniture:visible').count(), 3)
    await tap('.open-decor')
    await tap('.design-tabs [data-panel=rooms]')
    await tap('[data-room=home]')
    await tap('.save-design')
    assert.ok(await el('.touch-piece[data-play=nest]').isVisible())
    console.log('OK: offline room purchase, furniture set, mixed cycles and restored layouts')

    // An intact registration with an evicted cache must repair itself when online.
    await context.setOffline(false)
    await page.evaluate(async () => {
      for (const key of await caches.keys()) if (key.startsWith('tuantuan-pwa:')) await caches.delete(key)
    })
    await page.reload()
    await ready()
    assert.equal(await page.evaluate(async () => (await caches.match('./index.html'))?.status), 200)

    // First serve a mixed deployment, then a complete new version. Neither may overwrite a draft.
    await context.setOffline(false)
    const next = buildSite(build().replace('<title>', '<title>NEW '), 'TEST')
    files = { ...next, 'index.html': files['index.html'] }
    await tap('#install-menu')
    await tap('#check-release')
    await el('#release-info').filter({ hasText: '下载未完成' }).waitFor()
    assert.ok(await el('#apply-release').isHidden())
    await context.setOffline(true)
    await page.goto(base + 'index.html?v=1')
    await ready()
    assert.doesNotMatch(await page.title(), /^NEW/)
    await context.setOffline(false)
    files = buildSite(build().replace('<title>', '<title>NEW '), 'TEST2')
    await tap('#install-menu')
    await tap('#check-release')
    await el('#apply-release').waitFor()
    page.once('dialog', d => d.dismiss())
    await tap('#apply-release')
    assert.doesNotMatch(await page.title(), /^NEW/)
    const progress = await saved()
    await reloadAfter(() => tap('#apply-release'))
    assert.match(await page.title(), /^NEW/)
    assert.deepEqual(await saved(), progress)
    assert.ok(await page.evaluate(() => caches.has('some-unrelated-cache')))
    await context.setOffline(true)
    await page.goto(base + '?v=2.12')
    await ready()
    assert.match(await page.title(), /^NEW/)
    assert.deepEqual(errors, [])
    console.log('OK: incomplete update rejected, opt-in update, old links and save retention')
  } finally {
    await context.close()
    http.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
