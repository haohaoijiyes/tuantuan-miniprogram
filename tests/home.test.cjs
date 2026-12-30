// Run with node --test tests/home.test.cjs. No device data or network required.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, existsSync } = require('node:fs')
const { join } = require('node:path')

const root = join(__dirname, '..')
let component, home
global.Component = options => { component = options }
global.Page = options => { home = options }
require('../components/room/index')
require('../pages/home/index')

const event = dataset => ({ currentTarget: { dataset } })
function setup(t, storage = new Map()) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] })
  global.wx = {
    getStorageSync: key => storage.get(key) || '',
    setStorageSync: (key, value) => storage.set(key, value),
    showModal: ({ success }) => success({ confirm: true }),
    nextTick: fn => fn(),
    pageScrollTo() {},
  }
  const page = {
    ...home,
    data: { ...home.data },
    setData(update) {
      const previous = this.data.moodId
      Object.assign(this.data, update)
      if (update.moodId) component.properties.mood.observer.call(room, update.moodId, previous)
    },
  }
  const room = {
    ...component.methods,
    data: { ...component.data },
    setData(update) { Object.assign(this.data, update) },
    triggerEvent(name, detail) {
      if (name === 'catname') return page.onCatName({detail})
      assert.equal(name, 'hug')
      page.giveHug()
    },
  }
  component.lifetimes.attached.call(room)
  t.after(() => {
    page.onUnload()
    component.lifetimes.detached.call(room)
  })
  return { page, room, storage }
}

test('100 punches restart the combo timeout and a new hug cancels it', t => {
  const { room, page } = setup(t)
  for (let n = 1; n <= 100; n++) {
    room.punch()
    assert.equal(room.data.hits, n)
    t.mock.timers.tick(100)
  }
  t.mock.timers.tick(1150)
  assert.equal(room.data.hits, 0)
  room.punch()
  room.hug()
  t.mock.timers.tick(1300)
  assert.equal(room.data.action, 'hug')
  assert.equal(room.data.hits, 0)
  assert.equal(page.data.hugging, true)
  assert.equal(page.data.note.title, '抱住团团啦。')
  component.pageLifetimes.hide.call(room)
  assert.equal(room.data.action, '')
})

test('rabbit hops, lion responds, accessory survives remount and failed persistence', t => {
  const { room, storage } = setup(t)
  room.hop()
  assert.equal(room.data.action, 'hop')
  room.pet()
  assert.equal(room.data.action, 'pet')
  room.dress()
  assert.equal(storage.get('tuantuan.studio').accessory, 'flower')
  room.data.accessory = 'bow'
  component.lifetimes.attached.call(room)
  assert.equal(room.data.accessory, 'flower')
  wx.setStorageSync = () => { throw Error('full') }
  room.dress()
  assert.equal(room.data.accessory, 'bow')
  assert.match(room.data.line, /暂时/)
})

test('all six moods have icons, reactions and five notes, independent of hugs', t => {
  const { page, room } = setup(t)
  assert.equal(page.data.choices.length, 6)
  for (const { id } of page.data.choices) {
    assert.ok(existsSync(join(root, 'assets/icons', id + '.png')))
    page.selectMood(event({ id }))
    assert.ok(room.data.line)
    const titles = new Set()
    for (let n = 0; n < 5; n++) {
      titles.add(page.data.note.title)
      page.showNextNote()
    }
    assert.equal(titles.size, 5)
    const note = page.data.note
    room.hug()
    page.selectMood(event({ id }))
    assert.equal(page.data.note, note)
  }
})

test('old records survive a save and delete, storage errors retain the draft', t => {
  const key = 'tuantuan.moodRecords'
  const original = [{ id: '15', when: '2025-01-01 00:00', mood: '累了', text: '旧记录' }]
  const { page, storage } = setup(t, new Map([[key, original]]))
  page.togglePanel(event({ panel: 'records' }))
  page.editDraft({ detail: { value: '  今天开心  ' } })
  page.saveRecord()
  assert.equal(storage.get(key)[0].text, '今天开心')
  assert.equal(storage.get(key).length, 2)
  const remove = event({ id: page.data.records[0].id })
  wx.showModal = ({ success }) => success({ confirm: false })
  page.deleteRecord(remove)
  assert.equal(storage.get(key).length, 2)
  wx.showModal = ({ success }) => success({ confirm: true })
  page.deleteRecord(remove)
  assert.deepEqual(storage.get(key), original)
  wx.setStorageSync = () => { throw Error('full') }
  page.editDraft({ detail: { value: '没保存' } })
  page.saveRecord()
  assert.equal(page.data.draft, '没保存')
  assert.deepEqual(page.data.records, original)
})

test('breathing alternates every four seconds, completes at 24s, stops on hide or panel change', t => {
  const { page, room } = setup(t)
  page.togglePanel(event({ panel: 'breath' }))
  page.startBreathing()
  room.punch()
  for (let i = 0; i < 6; i++) {
    assert.equal(page.data.breathPhase, i % 2 ? '呼气' : '吸气')
    assert.equal(page.data.breathRemaining, 24 - 4 * i)
    t.mock.timers.tick(4000)
  }
  assert.equal(page.data.breathState, 'done')
  page.startBreathing()
  page.onHide()
  assert.equal(page.data.breathState, 'idle')
  page.startBreathing()
  page.togglePanel(event({ panel: 'records' }))
  t.mock.timers.tick(25000)
  assert.equal(page.data.breathState, 'idle')
})

test('template handlers and static local images resolve', () => {
  for (const [dir, methods] of [['pages/home', home], ['components/room', component.methods]]) {
    const markup = readFileSync(join(root, dir, 'index.wxml'), 'utf8')
    for (const [, name] of markup.matchAll(/(?:bind|catch)[\w:]+="(\w+)"/g)) {
      assert.equal(typeof methods[name], 'function', name)
    }
    for (const [, path] of markup.matchAll(/src="(\/assets\/[^"{]+)"/g)) {
      assert.ok(existsSync(join(root, path)), path)
    }
  }
})

const fingers = (...pairs) => ({ touches: pairs.map(([clientX, clientY]) => ({ clientX, clientY })) })

test('one tap pets once, holding lifts, and a slow drag settles without a fling', t => {
  const { room } = setup(t)
  const down = fingers([235, 170])
  room.grab(down)
  room.drag(fingers([238, 172]))
  room.drop(fingers())
  room.pet() // Native tap after touchend.
  assert.equal(room.data.action, 'pet')
  assert.equal(room.turns.pet, 1)
  room.grab(down)
  t.mock.timers.tick(280)
  assert.equal(room.data.action, 'drag')
  room.drag(fingers([10, 8]))
  assert.match(room.data.pose, /translate\(-120.00%/)
  t.mock.timers.tick(150)
  room.drop(fingers())
  room.pet()
  assert.equal(room.data.action, 'land')
  assert.equal(room.data.pose, '')
  t.mock.timers.tick(2200)
  assert.equal(room.data.action, '')
})

test('flick returns to the rug, and hiding or resetting cancels pending motion', t => {
  const { room } = setup(t)
  function fling() {
    room.grab(fingers([235, 170]))
    t.mock.timers.tick(42)
    room.drag(fingers([88, 42]))
    room.drop(fingers())
    assert.equal(room.data.action, 'fly')
    const pose = room.data.pose
    t.mock.timers.tick(144)
    assert.notEqual(room.data.pose, pose)
  }
  fling()
  t.mock.timers.tick(336)
  assert.equal(room.data.action, 'land')
  assert.equal(room.data.eyes, 'dizzy')
  fling()
  component.pageLifetimes.hide.call(room)
  t.mock.timers.tick(480)
  assert.equal(room.data.action, '')
  fling()
  room.rest()
  t.mock.timers.tick(480)
  assert.equal(room.data.pose, '')
  assert.equal(room.data.action, '')
  room.grab(fingers([235, 170]))
  room.cancelGrab()
  t.mock.timers.tick(300)
  assert.equal(room.data.action, '')
})

test('pinch is bounded, survives one finger lifting and never launches a fling', t => {
  const { room } = setup(t)
  room.grab(fingers([200, 160], [290, 160]))
  room.drag(fingers([240, 160], [250, 160]))
  t.mock.timers.tick(300)
  assert.equal(room.data.action, 'pinch')
  assert.match(room.data.squeeze, /scale\(0.68,/)
  room.drag(fingers([100, 160], [360, 160]))
  assert.match(room.data.squeeze, /scale\(1.35,/)
  room.drop(fingers([100, 160]))
  room.drag(fingers([25, 160]))
  room.drop(fingers())
  assert.equal(room.data.squeeze, '')
  assert.equal(room.data.action, 'land')
})

test('props share a combo, restart effects and trigger guaranteed milestone reactions', t => {
  const { room } = setup(t)
  const tricks = {5:'stars',10:'burst',20:'shield',30:'dodge',50:'spin',100:'flag'}
  assert.equal(room.data.props.length, 5)
  for (let i = 1; i <= 100; i++) {
    const tool = room.data.props[i % 5].id
    assert.ok(existsSync(join(root, 'assets/room', tool + '.png')))
    room.prank(event({ tool }))
    assert.deepEqual(room.data.effects, [{id:i, tool}])
    if (tricks[i]) assert.equal(room.data.trick, tricks[i])
  }
  room.punch()
  assert.equal(room.data.hits, 101)
  room.rest()
  assert.deepEqual(room.data.effects, [])
  assert.equal(room.data.trick, '')
})

test('sound and vibration are opt-in, vibration is rate limited, sound stops on hide', t => {
  const { room } = setup(t)
  let plays = 0, buzzes = 0, playing = false
  wx.createInnerAudioContext = () => ({
    play() { plays++; playing = true }, stop() { playing = false }, destroy() {},
  })
  wx.vibrateShort = () => { buzzes++ }
  room.punch()
  assert.equal(plays + buzzes, 0)
  room.toggleSound()
  room.punch()
  assert.equal(plays, 2)
  assert.equal(buzzes, 1)
  t.mock.timers.tick(250)
  room.punch()
  assert.equal(buzzes, 2)
  component.pageLifetimes.hide.call(room)
  assert.equal(playing, false)
  room.toggleSound()
  room.punch()
  assert.equal(plays, 3)
})

test('wardrobe loads old hats, previews without saving and persists the selected pair', t => {
  const storage = new Map([['tuantuan.accessory', 'flower']])
  const { room } = setup(t, storage)
  assert.equal(room.data.accessory, 'flower')
  room.punch()
  room.edit(event({ mode: 'closet' }))
  assert.equal(room.data.hits, 0)
  room.shuffle()
  assert.notEqual(room.data.outfit, 'plain')
  assert.notEqual(room.data.accessory, 'flower')
  assert.equal(storage.has('tuantuan.studio'), false)
  room.cancelDesign()
  assert.equal(room.data.accessory, 'flower')
  assert.equal(room.data.outfit, 'plain')
  room.edit(event({ mode: 'closet' }))
  room.choose(event({ field: 'outfit', id: 'denim' }))
  room.choose(event({ field: 'accessory', id: 'none' }))
  room.saveDesign()
  room.data.outfit = 'plain'
  component.lifetimes.attached.call(room)
  assert.equal(room.data.outfit, 'denim')
  assert.equal(room.data.accessory, 'none')
  assert.equal(storage.get('tuantuan.accessory'), 'flower')
})

test('room editing clips drags, keeps the saved layout separate and can remove furniture', t => {
  const { room, storage } = setup(t)
  room.edit(event({ mode: 'decor' }))
  room.choose(event({ field: 'background', id: 'night' }))
  const nest = event({ piece: 'nest' })
  room.togglePiece(nest)
  room.startMove({ ...nest, ...fingers([60, 220]) })
  room.movePiece(fingers([800, -50]))
  assert.equal(room.data.layout.nest.x, 89.5)
  assert.ok(room.data.layout.nest.y > 32)
  component.pageLifetimes.hide.call(room)
  assert.equal(room.data.moving, '')
  room.saveDesign()
  const saved = storage.get('tuantuan.studio')
  assert.equal(saved.background, 'night')
  room.edit(event({ mode: 'decor' }))
  room.resetDesign()
  assert.deepEqual(room.data.layout, {})
  assert.equal(room.data.background, 'room')
  room.cancelDesign()
  assert.deepEqual(room.data.layout, saved.layout)
  assert.equal(room.data.background, 'night')
  room.dress()
  assert.deepEqual(storage.get('tuantuan.studio').layout, saved.layout)
  room.edit(event({ mode: 'decor' }))
  room.togglePiece(nest)
  room.saveDesign()
  assert.deepEqual(storage.get('tuantuan.studio').layout, {})
})

test('failed saves keep the preview open and corrupt selections cannot supply file paths', t => {
  const { room } = setup(t, new Map([['tuantuan.studio', {
    outfit: '../unknown', background: 'lamp', accessory: 'berry',
    layout: { nest: { x: NaN, y: 50 }, secret: { x: 33, y: 42 } },
  }]]))
  assert.deepEqual(room.saved, { outfit: 'plain', accessory: 'berry', background: 'room', layout: {} })
  room.edit(event({ mode: 'closet' }))
  room.choose(event({ field: 'accessory', id: 'crown' }))
  room.choose(event({ field: 'background', id: 'garden' }))
  room.choose(event({ field: 'outfit', id: 'unknown' }))
  assert.equal(room.data.background, 'room')
  assert.equal(room.data.outfit, 'plain')
  wx.setStorageSync = () => { throw Error('full') }
  room.saveDesign()
  assert.match(room.data.notice, /失败/)
  assert.equal(room.data.mode, 'closet')
  assert.equal(room.data.accessory, 'crown')
  assert.equal(room.saved.accessory, 'berry')
  room.cancelDesign()
  assert.equal(room.data.accessory, 'berry')
})

test('every studio option has matching local assets', () => {
  const { catalog, pieces } = require('../components/room/studio')
  const check = id => assert.ok(existsSync(join(root, 'assets/room', id + '.png')), id)
  for (const { id } of [...catalog.outfit, ...catalog.accessory]) {
    check('mini-' + id)
    if (!['none', 'plain'].includes(id)) check(id)
  }
  for (const { id } of [...catalog.background, ...pieces]) check(id)
  check('fitting')
})

const catKey = 'tuantuan.kitten'
const care = (room, action) => room.care(event({ care: action }))
const hour = 60 * 60 * 1000

test('adoption is explicit, survives remount and keeps only a snapshot', t => {
  const { room, storage } = setup(t)
  room.openCat()
  room.closeCat()
  assert.equal(storage.has(catKey), false)
  room.openCat()
  room.adopt()
  care(room, 'treat')
  assert.equal(room.data.cat.mealAt, null)
  assert.equal(room.data.happy, true)
  care(room, 'kibble')
  care(room, 'collar')
  care(room, 'bed')
  const snapshot = storage.get(catKey)
  assert.deepEqual(Object.keys(snapshot).sort(), ['adoptedAt', 'bed', 'bond', 'collar', 'lastCareDay', 'mealAt'])
  room.closeCat()
  component.lifetimes.attached.call(room)
  room.openCat()
  room.adopt()
  assert.equal(room.data.happy, false)
  assert.equal(room.data.hasCat, true)
  assert.equal(room.data.cat.bond, 1)
  assert.equal(room.data.cat.bed, 'lemon')
  assert.equal(room.data.cat.collar, 'pink')
  assert.equal(room.data.appetite, '吃饱啦')
})

test('cat name follows the kitten through care, daily tasks, picnic, diary and fishing', t => {
  const {room,page,storage,deal} = garden(t,250)
  page.switchTab('kitten')
  room.adopt()
  care(room,'kibble')
  care(room,'collar')
  const before = structuredClone(storage.get(catKey))
  room.editCatName()
  room.typeCatName({detail:{value:' 芝麻汤圆 '}})
  room.saveCatName()
  const name = '芝麻汤圆'
  assert.deepEqual(storage.get(catKey),{...before,name})
  assert.equal(page.data.tabs.find(t=>t.id==='kitten').label,name)
  assert.ok(room.data.daily.find(t=>t.id==='care').label.includes(name))
  assert.ok(room.data.awards.some(a=>a.label.includes(name) && a.hint.includes(name)))
  assert.ok(room.data.rooms.find(r=>r.id==='balcony').hint.includes(name))
  assert.ok(room.data.products.find(p=>p.id==='sunset').hint.includes(name))
  room.catReact('miss')
  assert.ok(room.data.catLine.includes(name))
  care(room,'bed')
  assert.equal(storage.get(catKey).name,name)
  page.visitFarm()
  deal('buy','mat')
  room.goFarm(event({panel:'outing'}))
  room.shareDish(event({diner:'kitty'}))
  assert.ok(room.data.picnicLine.includes(name))
  page.switchTab('diary')
  page.logWater(event({ml:200}))
  assert.ok(page.data.hint.includes(name))
  page.visitHome()
  page.openGame(event({game:'fishing'}))
  page.startGame()
  page.reel()
  page.reel()
  assert.ok(page.data.message.includes(name))
})

test('cat name validates before saving, survives reload and can revert to the original snapshot', t => {
  const {room,page,storage} = setup(t)
  room.openCat()
  room.adopt()
  const original = structuredClone(storage.get(catKey))
  const save = value => {
    room.editCatName()
    room.typeCatName({detail:{value}})
    room.saveCatName()
  }
  for (const value of ['  ','名字太长啦','<b>']) {
    save(value)
    assert.ok(room.data.catNameError)
    assert.deepEqual(storage.get(catKey),original)
  }
  const write = t.mock.method(wx,'setStorageSync',()=>{throw Error('full')})
  save('小满')
  assert.match(room.data.catNameError,/未保存/)
  assert.equal(page.data.catName,'小乖')
  write.mock.restore()
  room.saveCatName()
  room.closeCat()
  component.lifetimes.attached.call(room)
  room.openCat()
  assert.equal(room.data.catName,'小满')
  room.editCatName()
  room.resetCatName()
  room.cancelCatName()
  assert.equal(room.data.catName,'小满')
  room.editCatName()
  room.resetCatName()
  room.saveCatName()
  assert.equal(page.data.catName,'小乖')
  assert.deepEqual(storage.get(catKey),original)
})

test('hunger changes after 4 and 8 hours, snacks affect mood only, mood fades after 15 min', t => {
  const { room } = setup(t)
  room.openCat()
  room.adopt()
  care(room, 'kibble')
  const advance = ms => {
    component.pageLifetimes.hide.call(room)
    t.mock.timers.tick(ms)
    component.pageLifetimes.show.call(room)
  }
  advance(4 * hour - 1)
  care(room, 'kibble')
  assert.equal(room.data.catAction, 'full')
  assert.equal(room.data.cat.mealAt, 0)
  advance(1)
  assert.equal(room.data.appetite, '刚刚好')
  advance(4 * hour)
  assert.equal(room.data.appetite, '想吃饭')
  care(room, 'fish')
  assert.equal(room.data.cat.mealAt, 0)
  assert.equal(room.data.appetite, '想吃饭')
  advance(hour / 4 - 1)
  assert.equal(room.data.happy, true)
  advance(1)
  assert.equal(room.data.happy, false)
  care(room, 'kibble')
  assert.equal(room.data.cat.mealAt, Date.now())
})

test('one bond per local day unlocks kneading and rubbing, without streaks or idle writes', t => {
  const { room, storage } = setup(t)
  let writes = 0, rewards = 0
  wx.setStorageSync = (key, data) => {
    if (key === 'tuantuan.market') rewards++
    else writes++
    storage.set(key, data)
  }
  room.openCat()
  room.adopt()
  for (let i = 0; i < 15; i++) care(room, 'stroke')
  assert.equal(writes, 2)
  assert.equal(rewards, 1)
  assert.equal(room.data.cat.bond, 1)
  for (const bond of [2, 3, 4]) {
    room.closeCat()
    t.mock.timers.tick(24 * hour)
    room.openCat()
    care(room, 'stroke')
    assert.equal(room.data.catAction, bond === 4 ? 'rub' : 'knead')
    assert.equal(room.data.cat.bond, bond)
  }
  room.closeCat()
  t.mock.timers.tick(180 * 24 * hour)
  room.openCat()
  assert.equal(room.data.cat.bond, 4)
  assert.equal(room.data.stage, '大猫咪')
  t.mock.timers.tick(18000)
  assert.equal(room.data.catAction, 'watch')
  component.pageLifetimes.hide.call(room)
  t.mock.timers.tick(18000)
  assert.equal(room.data.catAction, '')
  assert.equal(writes, 5)
  assert.equal(rewards, 4)
})

test('an interrupted food drag cannot award a meal or play an idle scene in the background', t => {
  const { room } = setup(t)
  room.openCat()
  room.adopt()
  room.startFood({ ...event({ care: 'kibble' }), ...fingers([67, 415]) })
  room.moveFood({ ...event({ care: 'kibble' }), ...fingers([170, 140]) })
  assert.equal(room.data.draggingFood, 'kibble')
  component.pageLifetimes.hide.call(room)
  room.finishFood({ changedTouches: [{ clientX: 171, clientY: 139 }] })
  t.mock.timers.tick(18500)
  assert.equal(room.data.cat.mealAt, null)
  assert.equal(room.data.catAction, '')
  assert.equal(room.data.draggingFood, '')
})

test('saving can recover from a storage failure, and loaded cat data is allowlisted', t => {
  const { room, storage } = setup(t)
  const write = wx.setStorageSync
  wx.setStorageSync = () => { throw Error('full') }
  room.openCat()
  room.adopt()
  assert.match(room.data.catWarning, /保存失败/)
  wx.setStorageSync = write
  care(room, 'play')
  assert.equal(room.data.catWarning, '')
  storage.set(catKey, { ...storage.get(catKey), bed: 'invalid', collar: '../test', extra: 'unrelated' })
  room.loadCat()
  assert.equal(room.data.cat.collar, 'mint')
  assert.equal(room.data.cat.bed, 'peach')
  assert.equal('extra' in room.data.cat, false)
})

test('native drop measures the kitten and discards callbacks after leaving the nest', t => {
  const { room } = setup(t)
  room.openCat()
  room.adopt()
  let measured
  room.createSelectorQuery = () => ({
    select(selector) { assert.equal(selector, '.cat-spot'); return this },
    boundingClientRect(callback) { measured = callback; return this },
    exec() {},
  })
  const meal = event({ care: 'kibble' })
  const drop = () => {
    room.startFood({ ...meal, ...fingers([90, 400]) })
    room.moveFood({ ...meal, ...fingers([160, 170]) })
    room.finishFood({ ...meal, changedTouches: [{ clientX: 160, clientY: 170 }] })
    room.tapFood(meal)
  }
  const rect = { left: 80, top: 80, width: 170, height: 170 }
  drop()
  room.closeCat()
  measured(rect)
  assert.equal(room.data.cat.mealAt, null)
  room.openCat()
  drop()
  measured(rect)
  assert.equal(room.data.catAction, 'kibble')
  assert.equal(room.data.cat.bond, 1)
})

test('unreadable kitten data is not overwritten by a new adoption', t => {
  const { room, storage } = setup(t, new Map([[catKey, 'broken']]))
  room.openCat()
  room.adopt()
  assert.match(room.data.catWarning, /读取/)
  assert.equal(storage.get(catKey), 'broken')
})

function diarySetup(t, initial = new Map()) {
  const { page, storage } = setup(t, initial)
  t.mock.timers.setTime(new Date(2026, 4, 12, 23, 45).getTime())
  page.switchTab('diary')
  const enter = (kind, fields, id) => {
    page.beginEntry(event({ kind, id }))
    for (const [field, value] of Object.entries(fields)) {
      page.updateEntry({ ...event({ field }), detail: { value } })
    }
    page.submitEntry()
  }
  return { page, storage, enter }
}

test('cups, undo, edits, backdating and deletion refresh the whole day', t => {
  const { page, enter, storage } = diarySetup(t)
  page.logWater(event({ ml: 300 }))
  page.logWater(event({ ml: 100 }))
  assert.equal(page.data.totals.water, 400)
  page.undoWater()
  page.undoWater()
  assert.equal(page.data.points[6].value, 300)
  enter('water', { value: '1.5' })
  assert.match(page.data.lifeError, /正整数/)
  page.cancelEntry()
  enter('meal', { value: ' 米饭 ', meal: '午餐', time: '12:00' })
  assert.equal(page.data.totals.meals, 1)
  const id = page.data.timeline[1].id
  enter('meal', { date: '2026-05-11', value: '面条' }, id)
  assert.equal(page.data.timeline[0].detail, '面条')
  assert.equal(page.data.dayLabel, '昨天')
  page.removeEntry(event({ kind: 'meal', id }))
  assert.equal(page.data.timeline.length, 0)
  page.pickDay(event({ step: 1 }))
  assert.equal(page.data.totals.meals, 0)
  assert.equal(storage.get('tuantuan.life').entries.length, 1)
  t.mock.timers.tick(hour)
  page.logWater(event({ ml: 500 }))
  assert.equal(page.data.date, '2026-05-13')
  assert.equal(page.data.totals.water, 500)
  assert.equal(page.data.points[5].value, 300)
})

test('sleep timer survives reopening and assigns overnight sleep to the wake date once', t => {
  const { page, storage, enter } = diarySetup(t)
  page.toggleSleep()
  page.toggleSleep()
  assert.match(page.data.lifeError, /分钟/)
  t.mock.timers.tick(8 * hour)
  page.life = null
  page.onShow()
  assert.equal(page.data.sleepSince, '2026-05-12 23:45')
  enter('sleep', { startTime: '23:55' })
  assert.match(page.data.lifeError, /计时重叠/)
  page.cancelEntry()
  page.toggleSleep()
  assert.equal(storage.get('tuantuan.life').sleepSince, '')
  assert.equal(page.data.totals.sleep, 480)
  page.changeMetric(event({ metric: 'sleep' }))
  assert.deepEqual(page.data.points.slice(-2).map(p => p.value), [0, 8])
  enter('sleep', { startTime: '23:00' })
  assert.match(page.data.lifeError, /重叠/)
  page.cancelEntry()
  enter('sleep', { startTime: '20:00', date: '2026-05-12', startDate: '2026-05-12', time: '20:30' })
  assert.equal(page.data.totals.sleep, 30)
})

test('historical moods remain editable, including leap days, and the calendar crosses years', t => {
  const key = 'tuantuan.moodRecords'
  const old = [{ id: '99', when: '2024-02-29 12:40', mood: '累了', text: '春天' }]
  const { page, storage, enter } = diarySetup(t, new Map([[key, old]]))
  page.switchTab('review')
  page.pickDay(event({ day: '2024-02-29' }))
  assert.equal(page.data.grid.at(-1).mood, '累了')
  assert.equal(page.data.timeline[0].detail, '春天')
  enter('mood', { text: '出门了', mood: '想抱抱' }, '99')
  assert.equal(storage.get(key).length, 1)
  assert.equal(page.data.grid.at(-1).face, 'hug')
  page.removeEntry(event({ kind: 'mood', id: '99' }))
  assert.equal(page.data.grid.at(-1).logged, false)
  page.pickDay(event({ month: -1 }))
  page.pickDay(event({ month: -1 }))
  assert.equal(page.data.date, '2023-12-01')
  page.pickDay(event({ day: '2027-02-29' }))
  assert.equal(page.data.date, '2023-12-01')
})

test('weight trend takes the latest reading and leaves missing days blank', t => {
  const { page, enter } = diarySetup(t)
  enter('weight', { value: '51.456' })
  assert.match(page.data.lifeError, /小数/)
  page.cancelEntry()
  enter('weight', { value: '52.5', date: '2026-05-10' })
  enter('weight', { value: '52.15', date: '2026-05-12', time: '12:00' })
  enter('weight', { value: '52.8', time: '09:00' })
  page.changeMetric(event({ metric: 'weight' }))
  assert.deepEqual(page.data.points.slice(-3).map(p => p.value), [52.5, null, 52.15])
  assert.match(page.data.points[4].segment, /rotate/)
  assert.equal(page.data.totals.weight, 52.15)
})

test('diary protects corrupt and newer local data and preserves drafts on failed writes', t => {
  const key = 'tuantuan.life'
  const { page, storage, enter } = diarySetup(t, new Map([[key, { entries: [null], sleepSince: '' }]]))
  assert.equal(page.data.lifeReady, false)
  storage.delete(key)
  page.retryLife()
  storage.set(key, { entries: [], sleepSince: '2026-05-12 23:00' })
  page.logWater(event({ ml: 100 }))
  assert.match(page.data.lifeError, /更新/)
  assert.equal(storage.get(key).entries.length, 0)
  page.retryLife()
  wx.setStorageSync = () => { throw Error('full') }
  enter('meal', { value: '汤圆' })
  assert.equal(page.data.form.value, '汤圆')
  assert.match(page.data.lifeError, /未保存/)
  assert.equal(page.data.timeline.length, 0)
})

const marketKey = 'tuantuan.market'
const spend = (room, product) => room.selectProduct(event({ product }))

test('diary milestones count distinct wake dates, include backfills and keep every mood equal', t => {
  const {room,storage} = setup(t)
  t.mock.timers.setTime(new Date(2026,4,13,12).getTime())
  const entries = [
    {id:String(new Date(2026,4,13,8).getTime()),kind:'sleep',start:'2026-05-12 23:30',when:'2026-05-13 07:00'},
    {id:String(new Date(2026,4,13,9).getTime()),kind:'sleep',start:'2026-05-10 22:30',when:'2026-05-11 06:00'},
    {id:'w1',kind:'water',when:'2026-05-12 09:00',value:100},
    {id:'w2',kind:'water',when:'2026-05-12 12:00',value:200},
    {id:'food',kind:'meal',when:'2026-05-12 12:00',meal:'午餐',value:'面包'},
  ]
  storage.set('tuantuan.life',{entries,sleepSince:'2026-05-13 11:00'})
  storage.set('tuantuan.moodRecords',['开心','委屈'].map((mood,i)=>({mood,id:String(i),when:'2026-05-12 12:00',text:'test'})))
  room.openShop()
  room.selectShelf(event({section:'badges'}))
  const row = id => room.data.milestoneRows.find(r=>r.id === id)
  assert.match(row('sleep').progress,/2 天/)
  for (const id of ['promptSleep','mood','water','meal']) assert.match(row(id).progress,/1 天/)
  assert.equal(room.data.pending,50)
  assert.equal(storage.has(marketKey),false)
  room.claimMilestones()
  assert.equal(room.data.balance,50)
  assert.equal(room.data.todayEarned,0)
  assert.equal(room.data.pending,0)
  storage.set('tuantuan.life',{entries:[],sleepSince:''})
  room.updateWallet()
  assert.equal(room.data.milestoneLit,5)
  storage.set('tuantuan.life',{entries,sleepSince:''})
  room.updateWallet()
  assert.equal(room.data.pending,0)
})

test('milestone payout includes previous kitchen and cafe progress and never pays twice', t => {
  const game = garden(t,940)
  const {room,storage,wallet} = game
  stockFarm(game,{}, {made:{shake:9,bread:1},cafe:{served:10,income:240,dish:'',rug:false}})
  room.openShop()
  room.selectShelf(event({section:'badges'}))
  assert.equal(room.data.milestoneLit,5)
  assert.equal(room.data.pending,90)
  const before = structuredClone(wallet())
  const write = t.mock.method(wx,'setStorageSync',()=>{throw Error('full')})
  room.claimMilestones()
  assert.ok(room.data.walletError)
  assert.deepEqual(wallet(),before)
  write.mock.restore()
  room.retryWallet()
  room.claimMilestones()
  assert.equal(wallet().balance,1030)
  assert.equal(wallet().ledger.income,90)
  assert.deepEqual(wallet().claimedStages,{cooked:10,recipes:1,served:10})
  assert.deepEqual(wallet().farm,before.farm)
  room.setData({pending:90})
  room.claimMilestones()
  assert.equal(wallet().balance,1030)
  const saved = structuredClone(wallet())
  saved.farm.made.shake = 49
  storage.set(marketKey,saved)
  room.openShop()
  assert.equal(room.data.pending,80)
  const {read} = require('../components/room/market')
  assert.deepEqual(read(saved),saved)
  assert.throws(()=>read({...saved,claimedStages:{served:11}}))
})

test('milestones recheck diary edits before crediting and isolate unreadable records', t => {
  const {room,storage} = setup(t)
  t.mock.timers.setTime(new Date(2026,4,13,12).getTime())
  const entries = Array.from({length:7},(_,i)=>({id:String(i),kind:'water',when:'2026-05-0'+(i+1)+' 12:00',value:200}))
  storage.set('tuantuan.life',{entries,sleepSince:''})
  room.openShop()
  room.selectShelf(event({section:'badges'}))
  assert.equal(room.data.pending,40)
  storage.set('tuantuan.life',{entries:entries.slice(1),sleepSince:''})
  room.claimMilestones()
  assert.equal(room.data.balance,10)
  storage.set('tuantuan.life','broken')
  room.updateWallet()
  assert.equal(room.data.diaryError,true)
  assert.equal(room.data.walletError,'')
  assert.equal(storage.get('tuantuan.life'),'broken')
})

test('five play rewards, no automatic diary payouts, no duplicate payouts and no missed-day penalty', t => {
  const { page, room, storage } = setup(t)
  page.switchTab('diary')
  page.logWater(event({ ml: 200 }))
  assert.equal(storage.has(marketKey), false)
  page.switchTab('home')
  room.hop()
  assert.match(room.data.coinToast, /10 枚萝萝币/)
  room.hug()
  for (let i = 0; i < 20; i++) room.punch()
  assert.equal(room.data.balance, 30)
  assert.equal(room.data.earnedCount, 2)
  room.edit(event({ mode: 'decor' }))
  room.saveDesign()
  room.openCat()
  room.adopt()
  care(room, 'collar')
  assert.equal(room.data.balance, 40)
  care(room, 'play')
  assert.equal(room.data.todayEarned, 50)
  room.closeCat()
  component.lifetimes.attached.call(room)
  room.hug()
  assert.equal(room.data.balance, 50)
  for (const gap of [1, 8]) {
    t.mock.timers.tick(gap * 24 * hour)
    room.hug()
    room.openCat()
    care(room, 'stroke')
    room.closeCat()
    assert.equal(room.data.todayEarned, 20)
  }
  assert.equal(room.data.balance, 90)
  assert.equal(room.data.earnedCount, 4)
  assert.equal(storage.get(marketKey).cares, 3)
})

test('shop blocks unowned items, duplicate confirmations, stale balances and failed purchases', t => {
  const { room, storage } = setup(t)
  room.edit(event({ mode: 'closet' }))
  room.choose(event({ field: 'outfit', id: 'tea' }))
  assert.equal(room.data.outfit, 'plain')
  room.cancelDesign()
  room.hug()
  room.hop()
  room.openShop()
  spend(room, 'tea')
  assert.equal(room.data.deal.outfit, 'tea')
  assert.equal(room.data.outfit, 'plain')
  room.confirmDeal()
  assert.equal(room.data.balance, 20)
  const price = room.data.products.find(g => g.id === 'sprout').price
  const before = { ...storage.get(marketKey), balance: price }
  storage.set(marketKey, before)
  spend(room, 'sprout')
  storage.set(marketKey, { ...before, balance: 10 })
  room.confirmDeal()
  assert.deepEqual(room.data.owned, [])
  assert.equal(room.data.balance, 10)
  storage.set(marketKey, before)
  const write = wx.setStorageSync
  wx.setStorageSync = () => { throw Error('full') }
  spend(room, 'sprout')
  room.confirmDeal()
  assert.match(room.data.walletError, /失败/)
  assert.deepEqual(storage.get(marketKey), before)
  assert.equal(room.data.balance, price)
  wx.setStorageSync = write
  spend(room, 'sprout')
  room.confirmDeal()
  room.confirmDeal()
  assert.deepEqual(storage.get(marketKey).owned, ['sprout'])
  assert.equal(storage.get(marketKey).balance, 0)
  assert.equal(storage.get(marketKey).ledger.expense, price)
  assert.ok(room.data.hats.some(i => i.id === 'sprout'))
})

test('all six original purchases persist and can be equipped through studio and kitten controls', t => {
  const { goods } = require('../components/room/market')
  const { room, storage } = setup(t)
  room.openCat()
  room.adopt()
  care(room, 'bath')
  room.closeCat()
  const original = goods.slice(0, 6)
  const price = room.data.products.slice(0, 6).reduce((sum, g) => sum + g.price, 0)
  storage.set(marketKey, { ...storage.get(marketKey), balance: price })
  room.openShop()
  for (const item of room.data.products) {
    assert.ok(existsSync(join(root, 'assets/room', item.icon + '.png')))
    if (original.some(g => g.id === item.id)) { spend(room, item.id); room.confirmDeal() }
  }
  assert.equal(room.data.balance, 0)
  assert.deepEqual(room.data.awards.slice(-2).map(a => a.earned), [true, true])
  room.setData({ mode: '' })
  for (const g of goods) {
    const cat = ['bed', 'collar'].includes(g.type)
    const filename = (cat ? g.type + '-' : '') + g.id + '.png'
    assert.ok(existsSync(join(root, 'assets/room', filename)), filename)
    if (!original.includes(g)) continue
    if (cat) room.openCat()
    room.useProduct(g.id)
    if (cat) room.closeCat()
    else room.saveDesign()
  }
  component.lifetimes.attached.call(room)
  assert.equal(room.data.cat.collar, 'sunset')
  assert.equal(room.data.cat.bed, 'melon')
  assert.equal(room.saved.accessory, 'sprout')
  assert.equal(room.saved.outfit, 'tea')
  assert.deepEqual(Object.keys(room.saved.layout).sort(), ['globe', 'tulip'])
  room.openCat()
  for (let i = 0; i < 4; i++) {
    care(room, 'collar')
    care(room, 'bed')
  }
  assert.equal(room.data.cat.collar, 'sunset')
  assert.equal(room.data.cat.bed, 'melon')
})

test('broken wallets are never overwritten by playing or shopping', t => {
  const broken = { balance: -10, owned: ['bad'] }
  const { room, storage } = setup(t, new Map([[marketKey, broken]]))
  room.hug()
  room.openShop()
  spend(room, 'sprout')
  assert.match(room.data.walletError, /读写失败/)
  assert.equal(storage.get(marketKey), broken)
  storage.delete(marketKey)
  room.retryWallet()
  assert.equal(room.data.walletError, '')
  assert.equal(room.data.balance, 0)
})

const gameKey = 'tuantuan.games'
function play(t, game, initial) {
  const world = setup(t, initial)
  const { page, room } = world
  page.selectComponent = () => room
  page.openGame(event({ game }))
  page.startGame()
  return world
}

test('slide across the playfield, catch stars, avoid lions and pause in the background', t => {
  const { page, storage } = play(t, 'stars')
  const slide = x => page.slideGame({ board: { width: 300, left: 30 }, touches: [{ clientX: x }] })
  slide(0)
  assert.equal(page.data.playerX, 10)
  slide(380)
  assert.equal(page.data.playerX, 90)
  slide(180)
  t.mock.timers.tick(2080)
  assert.equal(page.data.score, 1)
  page.onHide()
  const seconds = page.data.seconds
  t.mock.timers.tick(90000)
  assert.equal(page.data.seconds, seconds)
  assert.equal(page.data.roundState, 'paused')
  page.resumeGame()
  const objects = page.match.objects
  for (const drop of objects) drop.x = drop.lion ? 50 : 10
  t.mock.timers.tick(1800)
  assert.equal(page.data.score, 0)
  assert.equal(page.data.mood, 'oops')
  page.leaveGame()
  page.leaveGame()
  t.mock.timers.tick(31000)
  assert.equal(page.data.tab, 'home')
  assert.equal(storage.has(gameKey), false)
})

test('fishing handles early, late, timely and duplicate reels without adoption or coin rewards', t => {
  const { page, storage } = play(t, 'fishing')
  page.reel()
  page.reel()
  assert.equal(page.data.hook, 'missed')
  t.mock.timers.tick(1000)
  page.reel()
  t.mock.timers.tick(4000)
  assert.equal(page.data.hook, 'missed')
  t.mock.timers.tick(1000)
  page.reel()
  const wait = page.match.bite + 100 - (Date.now() - page.match.start)
  t.mock.timers.tick(wait)
  assert.equal(page.data.hook, 'bite')
  page.onHide()
  t.mock.timers.tick(30000)
  page.resumeGame()
  page.reel()
  page.reel()
  assert.equal(page.data.hook, 'caught')
  const score = page.data.score
  assert.ok(score >= 1 && score <= 3)
  assert.equal(page.data.catches[score - 1], 1)
  t.mock.timers.tick(30000)
  assert.equal(page.data.roundState, 'over')
  assert.equal(page.data.newBest, true)
  assert.deepEqual(storage.get(gameKey), { stars: 0, fishing: score })
  page.startGame()
  t.mock.timers.tick(30000)
  assert.equal(page.data.newBest, false)
  assert.equal(page.data.best, score)
  assert.equal(storage.has('tuantuan.market'), false)
  assert.equal(storage.has('tuantuan.kitten'), false)
})

test('scores respect newer records in storage and keep previous outfits', t => {
  const { page, storage } = play(t, 'stars', new Map([
    [gameKey, { stars: 4, fishing: 5 }], ['tuantuan.studio', { accessory: 'flower', outfit: 'denim' }],
  ]))
  assert.equal(page.data.gameCoat, 'denim')
  assert.equal(page.data.gameHat, 'flower')
  storage.set(gameKey, { stars: 45, fishing: 9 })
  t.mock.timers.tick(30000)
  assert.equal(page.data.best, 45)
  assert.equal(page.data.newBest, false)
  assert.deepEqual(storage.get(gameKey), { stars: 45, fishing: 9 })
  page.startGame()
  storage.set(gameKey, { stars: 0, fishing: 9 })
  t.mock.timers.tick(2200)
  page.setData({ score: 50 })
  page.finishGame()
  assert.deepEqual(storage.get(gameKey), { stars: 50, fishing: 9 })
})

test('an unreadable score or failed write cannot destroy a previous game record', t => {
  const bad = { stars: -1, fishing: 7 }
  const { page, storage } = play(t, 'stars', new Map([[gameKey, bad]]))
  t.mock.timers.tick(30000)
  assert.equal(storage.get(gameKey), bad)
  assert.match(page.data.gameWarning, /未能保存/)
  storage.set(gameKey, { stars: 0, fishing: 8 })
  wx.setStorageSync = () => { throw Error('full') }
  page.startGame()
  t.mock.timers.tick(2100)
  page.finishGame()
  assert.equal(page.data.score, 1)
  assert.match(page.data.gameWarning, /未能保存/)
  assert.deepEqual(storage.get(gameKey), { stars: 0, fishing: 8 })
})

function garden(t, balance = 0) {
  const { room, page, storage } = setup(t)
  page.selectComponent = () => room
  page.visitFarm()
  const wallet = () => storage.get(marketKey)
  if (balance) {
    storage.set(marketKey, { ...wallet(), balance })
    room.updateWallet()
  }
  const act = (op, id, slot = 0) => room.farmAction(event({ op, id, slot }))
  const deal = (op, id, amount = 1) => {
    act(op, id)
    if (amount > 1) room.changeAmount(event({ delta: amount - 1 }))
    room.confirmDeal()
  }
  return { room, page, storage, wallet, act, deal }
}

test('farm grows while away, watering shortens growth and free berries prevent getting stuck', t => {
  const { room, act, wallet } = garden(t)
  assert.equal(room.data.plots.length, 3)
  for (let i = 0; i < 3; i++) act('plant', null, i)
  act('plant')
  assert.equal(wallet().farm.bag.berryfruitSeed, undefined)
  act('water')
  const watered = wallet()
  t.mock.timers.tick(59999)
  act('harvest')
  assert.equal(wallet(), watered)
  t.mock.timers.tick(1)
  assert.equal(room.data.plots[0].action, 'harvest')
  assert.equal(room.data.plots[1].action, 'water')
  act('harvest')
  act('harvest')
  assert.equal(wallet().farm.bag.berryfruit, 2)
  act('plant')
  assert.equal(wallet().farm.fields[0].id, 'berryfruit')
  component.pageLifetimes.hide.call(room)
  const before = wallet()
  t.mock.timers.tick(7 * 86400000)
  component.pageLifetimes.show.call(room)
  assert.equal(wallet(), before)
  assert.ok(room.data.plots.every(p => p.action === 'harvest'))
  assert.equal(room.data.balance, 0)
})

test('fertilizer needs water and confirmation, and is saved if crops ripen while deciding', t => {
  const { room, act, deal, wallet } = garden(t)
  act('plant')
  deal('fertilize')
  assert.equal(wallet().farm.bag.feed, 2)
  act('water')
  act('fertilize')
  t.mock.timers.tick(60000)
  room.confirmDeal()
  assert.equal(wallet().farm.bag.feed, 2)
  act('harvest')
  act('plant')
  act('water')
  deal('fertilize')
  assert.equal(wallet().farm.bag.feed, 1)
  assert.equal(room.data.plots[0].action, 'harvest')
})

test('the five original recipes consume the correct ingredients without writing life records', t => {
  const { room, storage, act, wallet } = garden(t)
  const life = { entries: [], sleepSince: '' }
  storage.set('tuantuan.life', life)
  const menu = [
    ['berryfruit', 'shake', 1, 'sip'], ['tomato', 'omelet', 1, 'bite'], ['wheat', 'bread', 0, 'bite'],
    ['corn', 'popcorn', 1, 'bite'], ['watermelon', 'melonjuice', 1, 'sip'],
  ]
  for (const [seed, recipe, leftover, gesture] of menu) {
    room.chooseSeed(event({ seed }))
    act('plant')
    t.mock.timers.tick(450000)
    act('harvest')
    act('cook', recipe)
    assert.equal(wallet().farm.bag[seed] || 0, leftover)
    assert.equal(wallet().farm.bag[recipe], 1)
    act('use', recipe)
    assert.equal(room.data.tasting, gesture)
    assert.equal(wallet().farm.bag[recipe], undefined)
    t.mock.timers.tick(2500)
    assert.equal(room.data.tasting, '')
  }
  const after = wallet()
  act('plant')
  act('cook', 'shake')
  assert.equal(wallet(), after)
  assert.equal(after.farm.bag.milk, undefined)
  assert.equal(after.farm.bag.egg, undefined)
  assert.equal(storage.get('tuantuan.life'), life)
  assert.deepEqual(after.done, [])
})

test('farm trades cap quantities and prevent stale or repeated confirmations', t => {
  t.mock.method(Math, 'random', () => .8)
  const { room, act, deal, wallet, storage } = garden(t)
  act('plant')
  t.mock.timers.tick(90000)
  act('harvest')
  act('sell', 'berryfruit')
  room.changeAmount(event({ delta: 5 }))
  assert.equal(room.data.deal.total, 4)
  room.cancelDeal()
  assert.equal(wallet().balance, 0)
  deal('sell', 'berryfruit', 2)
  room.confirmDeal()
  assert.equal(wallet().balance, 4)
  assert.equal(wallet().farm.bag.berryfruit, undefined)
  const before = wallet()
  deal('buy', 'feed')
  assert.equal(wallet(), before)
  act('buy', 'wheatSeed')
  storage.set(marketKey, { ...before, farm: { ...before.farm, rev: before.farm.rev + 1 } })
  room.confirmDeal()
  assert.match(room.data.farmNote, /已刷新/)
  assert.equal(wallet().balance, 4)
  deal('buy', 'tomatoSeed', 2)
  assert.equal(wallet().farm.bag.tomatoSeed, 4)
  assert.equal(wallet().balance, 0)
  assert.ok(room.data.awards[0].earned)
})

test('write failure and bad inventory cannot partially debit or overwrite a wallet', t => {
  const { room, deal, wallet, storage } = garden(t, 43)
  const before = structuredClone(wallet())
  const write = wx.setStorageSync
  wx.setStorageSync = () => { throw Error('full') }
  deal('buy', 'feed')
  assert.match(room.data.walletError, /失败/)
  assert.deepEqual(wallet(), before)
  wx.setStorageSync = write
  room.resumeFarm()
  deal('buy', 'feed')
  assert.equal(wallet().balance, 15)
  assert.equal(wallet().farm.bag.feed, 3)
  const broken = { ...wallet(), farm: { ...wallet().farm, bag: { milk: -1 } } }
  storage.set(marketKey, broken)
  room.resumeFarm()
  room.earn('hop')
  assert.match(room.data.walletError, /失败/)
  assert.equal(wallet(), broken)
})

test('lion pays once per fulfilled order, swapping is optional and free', t => {
  t.mock.method(Math, 'random', () => .8)
  const { room, act, wallet } = garden(t)
  const { id, qty, pay } = room.data.order
  act('deliver', id)
  assert.equal(wallet().balance, 0)
  room.chooseSeed(event({ seed: id }))
  act('plant')
  t.mock.timers.tick(450000)
  act('harvest')
  assert.equal(wallet().farm.bag[id], qty)
  act('deliver', id)
  act('deliver', id)
  assert.equal(wallet().farm.bag[id], undefined)
  assert.equal(wallet().balance, pay)
  const next = wallet().farm.order
  assert.notEqual(next, id)
  act('skip', next)
  assert.notEqual(wallet().farm.order, next)
  assert.equal(wallet().balance, pay)
  assert.deepEqual(wallet().done, [])
})

test('land and reusable decor survive studio, shop and daily reward writes', t => {
  const { room, page, act, deal, wallet, storage } = garden(t, 1600)
  for (let i = 0; i < 4; i++) deal('expand')
  assert.equal(wallet().farm.fields.length, 6)
  assert.equal(wallet().balance, 350)
  for (const id of ['mat', 'planter']) {
    deal('buy', id)
    deal('buy', id)
    act('use', id)
    assert.equal(wallet().farm[id], true)
    assert.equal(wallet().farm.bag[id], 1)
  }
  assert.equal(wallet().balance, 130)
  const saved = structuredClone(wallet().farm)
  page.switchTab('shop')
  spend(room, 'sprout')
  const cost = room.data.deal.total
  room.confirmDeal()
  page.switchTab('home')
  room.edit(event({ mode: 'decor' }))
  room.togglePiece(event({ piece: 'planter' }))
  room.saveDesign()
  assert.ok(storage.get('tuantuan.studio').layout.planter)
  assert.equal(wallet().balance, 140 - cost)
  page.visitFarm()
  assert.deepEqual(wallet().farm, saved)
  assert.equal(room.data.picnic, true)
  act('use', 'mat')
  assert.equal(room.data.picnic, false)
})

test('daylight follows local time, manual weather is temporary and idle visitors stop offscreen', t => {
  const { sky } = require('../components/room/daily')
  const at = hour => new Date(2026, 5, 12, hour)
  assert.deepEqual([5, 6, 16, 17, 18, 19].map(h => sky(at(h)).phase),
    ['moon', 'day', 'day', 'sunset', 'sunset', 'moon'])
  assert.notEqual(sky(at(8)).skyType, sky(at(9)).skyType)
  assert.equal(sky(at(9), 'petal').skyType, 'petal')
  const { page, room, storage } = setup(t)
  page.selectComponent = () => room
  room.setSky(event({ sky: 'snow' }))
  t.mock.timers.tick(22000)
  assert.ok(['stretch', 'sway'].includes(room.data.action))
  assert.equal(room.data.skyType, 'snow')
  assert.equal(storage.size, 0)
  page.switchTab('diary')
  t.mock.timers.tick(45000)
  assert.equal(room.data.action, '')
  page.switchTab('home')
  component.pageLifetimes.hide.call(room)
  t.mock.timers.tick(45000)
  assert.equal(room.data.action, '')
  component.pageLifetimes.show.call(room)
  room.setSky(event({ sky: '' }))
  assert.equal(room.data.skyType, sky(new Date()).skyType)
  assert.equal(storage.size, 0)
})

test('interactive furniture respects the saved layout and never starts a sleep record', t => {
  const { room, storage } = setup(t)
  const nap = event({ play: 'cot' })
  room.playPiece(nap)
  assert.equal(room.data.action, '')
  room.openEditor('decor')
  room.toggleFurniture('cot')
  room.toggleFurniture('sofa')
  room.playPiece(nap)
  assert.equal(room.data.action, '')
  room.saveDesign()
  const saved = structuredClone(storage)
  room.playPiece(nap)
  assert.equal(room.data.action, 'using-cot')
  t.mock.timers.tick(6500)
  assert.equal(room.data.action, '')
  room.playPiece(event({ play: 'sofa' }))
  assert.equal(room.data.action, 'using-sofa')
  room.punch()
  assert.equal(room.data.action, 'punch')
  assert.deepEqual(storage, saved)
})

test('the nest responds to adoption without changing care records or furniture placement', t => {
  const { room, storage } = setup(t)
  const nest = event({ play: 'nest' })
  room.openEditor('decor')
  room.toggleFurniture('nest')
  room.saveDesign()
  room.playPiece(nest)
  assert.match(room.data.line, /领养/)
  room.openCat()
  room.adopt()
  room.closeCat()
  const saved = structuredClone(storage)
  room.playPiece(nest)
  assert.equal(room.data.action, 'using-nest')
  assert.match(room.data.line, /呼噜噜/)
  t.mock.timers.tick(2300)
  assert.equal(room.data.action, '')
  assert.deepEqual(storage, saved)
})

test('picnic unlock uses existing ownership, even when the garden mat is put away', t => {
  const { room, act, deal, page, wallet } = garden(t, 120)
  const outing = event({ panel: 'outing' })
  room.goFarm(outing)
  const milk = event({ dish: 'milk' })
  room.packDish(milk)
  assert.equal(room.data.selectedPlate, -1)
  deal('buy', 'mat')
  act('use', 'mat')
  act('use', 'mat')
  assert.equal(wallet().balance, 0)
  page.switchTab('home')
  page.visitFarm()
  room.goFarm(outing)
  assert.ok(room.data.hasMat)
  assert.equal(room.data.picnic, false)
  const before = structuredClone(wallet())
  room.packDish(milk)
  room.packDish(milk)
  room.packDish(event({ dish: 'egg' }))
  assert.deepEqual(room.data.plates, ['milk', '', ''])
  room.chooseDish(event({ plate: 0 }))
  assert.equal(room.data.selectedPlate, -1)
  room.packDish(milk)
  room.goFarm(event({ panel: 'bag' }))
  assert.deepEqual(room.data.plates, ['', '', ''])
  assert.deepEqual(wallet(), before)
})

test('one portion per picnic tap, kitten has its own treat and old orders are unaffected', t => {
  const game = garden(t, 250)
  const { room, deal, wallet, storage, page } = game
  page.switchTab('kitten')
  room.adopt()
  page.visitFarm()
  const cat = structuredClone(storage.get(catKey))
  deal('buy', 'mat')
  stockFarm(game,{pudding:2,cocoa:1})
  room.goFarm(event({ panel: 'outing' }))
  const before = structuredClone(wallet())
  for (const dish of ['pudding', 'pudding', 'cocoa', 'milk']) room.packDish(event({ dish }))
  assert.deepEqual(room.data.plates, ['pudding', 'pudding', 'cocoa'])
  room.shareDish(event({ diner: 'kitty' }))
  assert.equal(room.data.diner, 'kitty')
  assert.deepEqual(storage.get(catKey), cat)
  assert.deepEqual(wallet(), before)
  t.mock.timers.tick(2000)
  room.chooseDish(event({ plate: 1 }))
  room.shareDish(event({ diner: 'lion' }))
  room.shareDish(event({ diner: 'bunny' }))
  assert.equal(wallet().farm.bag.pudding, 1)
  assert.equal(room.data.diner, 'lion')
  t.mock.timers.tick(2000)
  room.chooseDish(event({ plate: 2 }))
  room.shareDish(event({ diner: 'bunny' }))
  assert.equal(wallet().farm.bag.cocoa, undefined)
  assert.equal(room.data.picnicTrick, 'gulp')
  assert.equal(wallet().balance, before.balance)
  assert.equal(wallet().farm.order, before.farm.order)
  assert.equal(storage.has('tuantuan.life'), false)
  component.pageLifetimes.hide.call(room)
  assert.equal(room.data.diner, '')
})

test('a failed or stale picnic write keeps food in the bag and skips the animation', t => {
  const { room, deal, wallet, storage } = garden(t, 120)
  deal('buy', 'mat')
  room.goFarm(event({ panel: 'outing' }))
  const before = structuredClone(wallet())
  room.packDish(event({ dish: 'milk' }))
  const write = wx.setStorageSync
  wx.setStorageSync = () => { throw Error('full') }
  room.shareDish(event({ diner: 'lion' }))
  assert.deepEqual(wallet(), before)
  assert.ok(room.data.walletError)
  assert.equal(room.data.diner, '')
  wx.setStorageSync = write
  room.resumeFarm()
  before.farm.rev++
  storage.set(marketKey, before)
  room.shareDish(event({ diner: 'lion' }))
  assert.equal(room.data.selectedPlate, -1)
  assert.match(room.data.picnicLine, /刷新/)
  assert.equal(wallet().farm.bag.milk, 1)
  assert.equal(room.data.diner, '')
})

test('garden dot turns on from the kitchen and clears only after the last harvest', t => {
  const {room,act} = garden(t)
  act('sowAll')
  room.goFarm(event({panel:'cook'}))
  assert.equal(room.data.landReady,false)
  t.mock.timers.tick(90000)
  room.refreshPlots()
  assert.equal(room.data.landReady,true)
  room.goFarm(event({panel:'land'}))
  act('harvest',null,0)
  assert.equal(room.data.landReady,true)
  act('harvestAll')
  assert.equal(room.data.landReady,false)
})

test('lion gift adds once to an existing wallet and survives reload and daily reset', t => {
  const {room,page,wallet} = garden(t,940)
  page.switchTab('shop')
  const farm = structuredClone(wallet().farm)
  room.claimLionGift()
  assert.equal(room.data.giftClaimed,true)
  assert.equal(wallet().balance,10940)
  assert.equal(wallet().ledger.income,10000)
  assert.deepEqual(wallet().farm,farm)
  assert.equal(room.data.todayEarned,0)
  t.mock.timers.tick(86400000)
  room.openShop()
  room.claimLionGift()
  assert.equal(wallet().balance,10940)
  assert.equal(room.data.giftClaimed,true)
})

test('a legacy farm keeps its original shape until adoption, and pens progress offline', t => {
  const { room, page, wallet, act, storage, deal } = garden(t)
  const original = structuredClone(wallet())
  assert.equal(original.farm.herd, undefined)
  room.goFarm(event({ panel: 'ranch' }))
  assert.deepEqual(wallet(), original)
  act('adopt', 'hen')
  act('adopt', 'cow')
  assert.deepEqual(wallet().farm.bag, original.farm.bag)
  act('nurse', 'hen')
  act('nurse', 'cow')
  const fed = wallet()
  act('collect', 'hen')
  act('adopt', 'hen')
  act('nurse', 'hen')
  assert.equal(wallet(), fed)
  page.switchTab('home')
  t.mock.timers.tick(120000)
  page.visitFarm()
  assert.ok(room.data.ranchReady)
  act('collect', 'hen')
  act('collect', 'hen')
  assert.equal(wallet().farm.bag.egg, 2)
  assert.equal(room.data.ranchReady, false)
  t.mock.timers.tick(60000)
  act('collect', 'cow')
  assert.equal(wallet().farm.bag.milk, 3)
  deal('sell', 'egg')
  deal('sell', 'milk')
  assert.equal(wallet().balance, 10)
  assert.equal(storage.has('tuantuan.life'), false)
})

test('crops halve the production time and repeated feeding or collecting never duplicates stock', t => {
  const { room, wallet, act } = garden(t)
  for (const [animal, crop, product, duration] of [['hen', 'wheat', 'egg', 60], ['cow', 'corn', 'milk', 90]]) {
    act('adopt', animal)
    const before = wallet()
    act('boost', animal)
    assert.equal(wallet(), before)
    room.chooseSeed(event({ seed: crop }))
    act('plant')
    act('water')
    t.mock.timers.tick(120000)
    act('harvest')
    act('boost', animal)
    act('boost', animal)
    assert.equal(wallet().farm.bag[crop], 1)
    t.mock.timers.tick(duration * 1000 - 1)
    act('collect', animal)
    assert.equal(wallet().farm.bag[product], 1)
    t.mock.timers.tick(1)
    act('collect', animal)
    act('collect', animal)
    assert.equal(wallet().farm.bag[product], animal === 'cow' ? 6 : 4)
  }
  assert.equal(wallet().balance, 0)
})

test('failed, stale and invalid ranch writes preserve the stored wallet', t => {
  const { room, storage, wallet, act } = garden(t)
  act('adopt', 'hen')
  act('nurse', 'hen')
  t.mock.timers.tick(120000)
  const before = structuredClone(wallet())
  const write = wx.setStorageSync
  wx.setStorageSync = () => { throw Error('full') }
  act('collect', 'hen')
  assert.ok(room.data.walletError)
  assert.deepEqual(wallet(), before)
  wx.setStorageSync = write
  room.refreshFarm()
  const secondTab = structuredClone(before)
  secondTab.farm.rev++
  storage.set(marketKey, secondTab)
  act('collect', 'hen')
  assert.match(room.data.farmNote, /已刷新/)
  assert.deepEqual(wallet(), secondTab)
  for (const herd of [{ dog: { started: null, extra: false } }, { hen: { started: -1, extra: false } },
    { cow: { started: null, extra: true } }, null]) {
    const bad = { ...before, farm: { ...before.farm, herd } }
    storage.set(marketKey, bad)
    room.refreshFarm()
    assert.ok(room.data.walletError)
    assert.equal(wallet(), bad)
  }
})

test('cooking keeps the menu in place, refreshes availability and shows a temporary receipt', t => {
  const { room, act, wallet } = garden(t)
  room.goFarm(event({ panel: 'cook' }))
  const ids = () => room.data.farmRows.map(r => r.id)
  const order = ids()
  assert.equal(order[0], 'pudding')
  const scroll = t.mock.method(wx, 'pageScrollTo')
  act('cook', 'pudding')
  assert.equal(scroll.mock.callCount(), 0)
  assert.deepEqual(ids(), order)
  assert.equal(room.data.farmRows[0].canCook, false)
  assert.equal(wallet().farm.bag.pudding, 1)
  assert.match(room.data.farmToast, /焦糖布丁.*放入背包/)
  t.mock.timers.tick(2100)
  assert.equal(room.data.farmToast, '')
  room.goFarm(event({ store: 'ready' }))
  assert.deepEqual(ids(), [])
})

test('farm categories cover every item exactly once and 36 recipes consume real quantities', t => {
  const { room, storage, wallet, act, deal } = garden(t, 20)
  const show = (panel, store) => {
    room.goFarm(event({ panel, store }))
    return room.data.farmRows
  }
  const book = show('cook')
  assert.equal(book.length, 36)
  assert.deepEqual(show('cook', 'ready').map(r => r.id), ['pudding'])
  const menu = ['meal', 'sweet', 'drink'].flatMap(cat => show('cook', cat).map(r => r.id))
  assert.deepEqual(menu.sort(), book.map(r => r.id).sort())
  for (const { icon } of [...book, ...room.data.farmTabs]) assert.ok(existsSync(join(root, 'assets/room', icon + '.png')))
  const supply = { berryfruit: 1, wheat: 3, corn: 1, apple: 1, egg: 4, milk: 4 }
  const start = structuredClone(wallet())
  Object.assign(start.farm.bag, supply)
  storage.set(marketKey, start)
  room.refreshFarm()
  for (const id of ['cake', 'cookie', 'pudding', 'chowder', 'pancakes', 'applemilk']) {
    act('cook', id)
    assert.equal(wallet().farm.bag[id], 1)
  }
  for (const id of Object.keys(supply)) assert.equal(wallet().farm.bag[id], undefined)
  const cooked = wallet()
  act('cook', 'applemilk')
  assert.equal(wallet(), cooked)
  deal('sell', 'chowder')
  assert.equal(wallet().balance, 44)
  const bag = show('bag').map(row => row.id)
  const filtered = room.data.stores.slice(1).flatMap(({ id }) => show('bag', id).map(row => row.id))
  assert.deepEqual(filtered.sort(), bag.sort())
  show('fair')
  assert.deepEqual(room.data.stores.map(row => row.id), ['tools','decor'])
  assert.ok(show('fair', 'tools').every(row => row.id.endsWith('Seed') || ['feed','enrich'].includes(row.id)))
  assert.equal(storage.has('tuantuan.life'), false)
})

test('bulk actions use only available seeds, unwatered fields and ripe crops in one revision', t => {
  const { room, wallet, act } = garden(t)
  room.chooseSeed(event({ seed: 'pumpkin' }))
  act('sowAll')
  assert.deepEqual(wallet().farm.fields.map(p => p?.id), ['pumpkin', undefined, undefined])
  const one = wallet()
  act('sowAll')
  assert.equal(wallet(), one)
  room.chooseSeed(event({ seed: 'blueberry' }))
  act('sowAll')
  assert.equal(wallet().farm.rev, 2)
  assert.equal(wallet().farm.bag.blueberrySeed, undefined)
  act('waterAll')
  const watered = wallet()
  act('waterAll')
  act('harvestAll')
  assert.equal(wallet(), watered)
  t.mock.timers.tick(240000)
  act('harvestAll')
  assert.equal(wallet().farm.bag.pumpkin, 2)
  assert.equal(wallet().farm.fields[1].id, 'blueberry')
  t.mock.timers.tick(60000)
  act('harvestAll')
  assert.equal(wallet().farm.bag.blueberry, 4)
  assert.equal(wallet().farm.rev, 5)
})

test('trade keypad validates pasted quantities, caps shortcuts and settles exactly once', t => {
  const game = garden(t,360)
  const { room, wallet, act } = game
  stockFarm(game,{milk:17})
  const type = value => room.typeAmount({ detail: { value } })
  const step = delta => room.changeAmount(event({ delta }))
  act('buy', 'pumpkinSeed')
  const start = wallet()
  for (const text of ['', '0', '-1', '3.5', '1e1', 'A', '21', '100']) {
    type(text)
    room.confirmDeal()
    assert.equal(wallet(), start)
    assert.ok(room.data.deal.invalid)
  }
  type('2')
  step(10)
  assert.equal(room.data.deal.total, 216)
  step(99)
  assert.equal(room.data.deal.qty, 20)
  step(-10)
  assert.equal(room.data.deal.qty, 10)
  type('16')
  room.confirmDeal()
  room.confirmDeal()
  assert.equal(wallet().farm.bag.pumpkinSeed, 17)
  assert.equal(wallet().balance, 72)
  act('sell', 'milk')
  step(10)
  assert.equal(room.data.deal.qty, 11)
  step(10)
  assert.equal(room.data.deal.qty, 17)
  type('12')
  room.confirmDeal()
  assert.equal(wallet().balance, 144)
  assert.equal(wallet().farm.bag.milk, 5)
})

test('new animals mature after three collections, wool upgrade charges once', t => {
  const { room, wallet, act } = garden(t)
  for (const [id, crop, product, seconds] of [['sheep', 'pumpkin', 'wool', 360], ['duck', 'blueberry', 'duckegg', 240]]) {
    room.chooseSeed(event({ seed: crop }))
    act('plant')
    t.mock.timers.tick(450000)
    act('harvest')
    act('adopt', id)
    for (let i = 0; i < 4; i++) {
      act(i === 0 ? 'boost' : 'nurse', id)
      t.mock.timers.tick(seconds * (i === 0 ? 500 : 1000))
      act('collect', id)
      act('collect', id)
    }
    assert.equal(wallet().farm.herd[id].rounds, 3)
    assert.equal(wallet().farm.bag[product], 7)
  }
  act('weave')
  act('weave')
  assert.equal(wallet().farm.bag.wool, 4)
  assert.equal(wallet().farm.cafe.rug, true)
})

test('cookbook unlocks by distinct recipes, enforces batch limits and tracks dish quality', t => {
  const { room, storage, wallet, act } = garden(t)
  const w = structuredClone(wallet())
  Object.assign(w.farm.bag, { blueberry: 5, duckegg: 2, pumpkin: 4, egg: 8, milk: 9, wheat: 4, corn: 1 })
  storage.set(marketKey, w)
  room.goFarm(event({ panel: 'cook' }))
  act('cook', 'berrytart')
  assert.equal(wallet(), w)
  act('batch', 'pudding')
  assert.equal(room.data.deal.max, 8)
  room.typeAmount({ detail: { value: '9' } })
  room.confirmDeal()
  assert.equal(wallet(), w)
  room.typeAmount({ detail: { value: '8' } })
  room.confirmDeal()
  assert.equal(room.data.learned, 1)
  assert.equal(wallet().farm.bag.pudding, 8)
  assert.equal(wallet().farm.bag.milk, 1)
  assert.equal(room.data.farmRows.find(r => r.id === 'pudding').stars, '★★★')
  for (const id of ['pumpkinsoup', 'bread', 'berryice', 'popcorn', 'berrytart']) act('cook', id)
  assert.equal(room.data.learned, 6)
  assert.equal(wallet().farm.bag.duckegg, 1)
  assert.equal(wallet().farm.bag.berrytart, 1)
  assert.equal(wallet().farm.bag.blueberry, 1)
})

test('cafe serves from stock, waits across visits, keeps the third bill stable and refuses stale or failed writes', t => {
  t.mock.method(Math, 'random', () => .99)
  const { room, storage, wallet, act } = garden(t)
  const w = structuredClone(wallet())
  Object.assign(w.farm.bag, { pudding: 2, cookie: 2, wool: 3 })
  w.farm.made = { pudding: 3 }
  storage.set(marketKey, w)
  room.goFarm(event({ panel: 'cafe' }))
  act('weave')
  act('openCafe')
  let c = room.data.cafe
  assert.equal(c.dish, 'pudding')
  assert.equal(c.pay, 24)
  const before = wallet()
  const write = wx.setStorageSync
  wx.setStorageSync = () => { throw Error('full') }
  act('serve', c.dish)
  assert.equal(wallet(), before)
  wx.setStorageSync = write
  room.resumeFarm()
  const concurrent = structuredClone(before)
  concurrent.farm.rev++
  storage.set(marketKey, concurrent)
  act('serve', c.dish)
  assert.equal(wallet(), concurrent)
  act('serve', c.dish)
  act('serve', c.dish)
  assert.equal(wallet().balance, 24)
  assert.equal(wallet().farm.bag.pudding, 1)
  assert.equal(room.data.cafe.dish, 'cookie')
  room.goFarm(event({ panel: 'land' }))
  t.mock.timers.tick(80000)
  room.goFarm(event({ panel: 'cafe' }))
  act('serve', 'cookie')
  c = room.data.cafe
  assert.equal(c.pay, 24)
  act('serve', c.dish)
  assert.equal(wallet().balance, 73)
  assert.equal(wallet().farm.cafe.income, 73)
  const current = wallet().farm.cafe
  assert.equal(current.served, 3)
  t.mock.timers.tick(8000)
  act('swapDish', current.dish)
  assert.notEqual(wallet().farm.cafe.dish, current.dish)
  act('closeCafe', wallet().farm.cafe.dish)
  assert.equal(wallet().farm.cafe.dish, '')
  assert.equal(wallet().balance, 73)
  assert.equal(storage.has('tuantuan.life'), false)
})

test('old wallets keep property and only new cash movements affect the local daily ledger', t => {
  t.mock.method(Math, 'random', () => .99)
  const { room, page, storage, wallet, deal, act } = garden(t, 2600)
  const legacy = structuredClone(wallet())
  legacy.owned = ['globe', 'tea']
  legacy.farm.bag.milk = 3
  legacy.farm.bag.mat = 1
  legacy.farm.cafe = { income: 999, served: 32, dish: 'pudding', rug: true }
  legacy.farm.made = { pudding: 9 }
  storage.set(marketKey, legacy)
  room.refreshFarm()
  assert.deepEqual(require('../components/room/market').read(legacy), legacy)
  assert.equal(room.data.income, 0)
  deal('sell', 'milk', 2)
  deal('buy', 'tomatoSeed', 5)
  deal('expand')
  room.earn('hop')
  room.earn('hop')
  act('cook', 'pudding')
  const pay = room.data.cafe.pay
  act('serve', 'pudding')
  assert.equal(room.data.income, 22 + pay)
  assert.equal(room.data.expense, 160)
  assert.equal(wallet().balance, 2600 + room.data.net)
  assert.deepEqual(wallet().owned, legacy.owned)
  assert.equal(wallet().farm.bag.mat, 1)
  assert.equal(wallet().farm.cafe.income, 999 + pay)
  assert.equal(wallet().farm.made.pudding, 10)
  page.switchTab('shop')
  const stored = wallet()
  t.mock.timers.tick(24 * hour)
  assert.equal(room.data.income, 0)
  assert.equal(room.data.expense, 0)
  assert.equal(stored, wallet())
  room.earn('hop')
  assert.equal(wallet().ledger.income, 10)
  assert.equal(wallet().ledger.expense, 0)
  assert.throws(() => require('../components/room/market').read({ ...stored, ledger: { ...stored.ledger, expense: -1 } }))
})

test('daily sale survives reload, limited previews never charge across midnight, owned items stay usable', t => {
  const { room, page, wallet } = garden(t, 5000)
  page.switchTab('shop')
  const special = () => room.data.products.find(g => g.special)
  const limited = () => room.data.products.find(g => g.tier === '限定' && g.available)
  const original = wallet()
  const sale = special()
  assert.equal(sale.price, sale.original * 0.8)
  assert.equal(room.data.visible.length, 6)
  assert.equal(room.data.visible[0].id, sale.id)
  spend(room, sale.id)
  room.cancelDeal()
  assert.equal(wallet(), original)
  room.openShop()
  assert.equal(special().id, sale.id)
  spend(room, sale.id)
  room.confirmDeal()
  assert.equal(wallet().balance, 5000 - sale.price)
  const today = limited()
  spend(room, today.id)
  t.mock.timers.tick(24 * hour)
  room.confirmDeal()
  assert.match(room.data.marketNote, /重新确认/)
  assert.equal(wallet().balance, 5000 - sale.price)
  const tomorrow = limited()
  assert.notEqual(tomorrow.id, today.id)
  spend(room, today.id)
  assert.equal(room.data.deal.available, false)
  room.confirmDeal()
  assert.deepEqual(wallet().owned, [sale.id])
  spend(room, tomorrow.id)
  room.confirmDeal()
  assert.equal(wallet().ledger.expense, tomorrow.price)
  t.mock.timers.tick(24 * hour)
  assert.equal(limited().id, today.id)
  page.switchTab('home')
  room.useProduct(tomorrow.id)
  room.saveDesign()
  if (tomorrow.type === 'piece') assert.ok(room.saved.layout[tomorrow.id])
  else assert.equal(room.saved.accessory, tomorrow.id)
})

test('groceries reuse farm prices, quantities and unique decor even before the first farm visit', t => {
  const { room, page, storage } = setup(t)
  page.selectComponent = () => room
  room.hop()
  storage.set(marketKey, { ...storage.get(marketKey), balance: 500 })
  page.switchTab('shop')
  room.chooseDepartment(event({ department: 'daily' }))
  spend(room, 'enrich')
  assert.equal(storage.get(marketKey).farm, undefined)
  room.changeAmount(event({ delta: 10 }))
  assert.equal(room.data.deal.total, 66)
  room.confirmDeal()
  room.confirmDeal()
  spend(room, 'mat')
  room.confirmDeal()
  const saved = storage.get(marketKey)
  assert.equal(saved.farm.bag.mat, 1)
  assert.equal(saved.farm.bag.enrich, 11)
  assert.equal(saved.ledger.expense, 186)
  assert.equal(saved.balance, 314)
  page.visitFarm()
  room.farmAction(event({ op: 'buy', id: 'mat' }))
  room.confirmDeal()
  assert.equal(storage.get(marketKey), saved)
  room.goFarm(event({ panel: 'fair', store: 'tools' }))
  assert.equal(room.data.farmRows.find(r => r.id === 'enrich').price, 6)
})

test('prices reward home cooking and store goods cannot be served directly', t => {
  const { room } = garden(t)
  const stock = room.data.products.filter(p => p.department === 'daily')
  const price = id => stock.find(p => p.id === id).price
  assert.deepEqual(stock.map(item=>item.id).sort(),['enrich','feed','mat','planter'])
  room.goFarm(event({ panel: 'cook' }))
  const seedCost = seed => {
    const crop = room.data.seedChoices.find(c => c.id === seed)
    return crop.price + crop.bags * price('feed')
  }
  for (const r of room.data.farmRows) {
    assert.equal(r.cafeBase, r.value + 5)
    if (r.id === 'melonjuice') assert.ok(seedCost('watermelon') >= 2 * (r.value + 16))
    if (r.id === 'berryice') assert.ok(seedCost('blueberry') >= r.value + 16)
    assert.ok(r.locked ? r.value >= 60 && r.value <= 215 : r.value >= 15 && r.value <= 50)
    assert.ok(!stock.some(item=>item.id === r.id))
  }
})

// Model a relaxed mixed session. One minute for four tasks, then three minutes per
// harvest, cooking, serving one table and selling leftovers. Replenish every seed.
for (const minutes of [10, 20]) test('casual economy simulation, ' + minutes + ' minutes', t => {
  const { room, act, deal, wallet } = garden(t)
  // Reproducible grade rolls keep the simulated prices independent of test order.
  let state = 1
  t.mock.method(Math, 'random', () => ((state = Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296)
  for (const id of ['hop', 'hug', 'design', 'care']) room.earn(id)
  t.mock.timers.tick(60000)
  act('adopt', 'hen')
  const crops = ['wheat', 'corn', 'tomato']
  for (let i = 0; i < Math.floor((minutes - 1) / 3); i++) {
    act('nurse', 'hen')
    crops.forEach((seed, slot) => {
      room.chooseSeed(event({ seed }))
      act('plant', null, slot)
    })
    act('waterAll')
    t.mock.timers.tick(120000)
    act('harvestAll')
    act('collect', 'hen')
    for (const id of ['bread', 'popcorn', 'popcorn', 'omelet']) act('cook', id)
    if (!i) act('openCafe')
    for (let j = 0; j < 14 && !wallet().farm.bag[room.data.cafe.dish]; j++) act('swapDish', room.data.cafe.dish)
    assert.ok(wallet().farm.bag[room.data.cafe.dish])
    act('serve', room.data.cafe.dish)
    for (const id of ['bread', 'popcorn', 'omelet', 'tomato']) {
      const left = wallet().farm.bag[id]
      if (left) deal('sell', id, left)
    }
    for (const seed of crops) deal('buy', seed + 'Seed')
    t.mock.timers.tick(60000)
  }
  assert.equal(wallet().balance, room.data.net)
  assert.ok(room.data.net >= 200 && room.data.net <= 500)
  t.diagnostic('income ' + room.data.income + ', costs ' + room.data.expense + ', net ' + room.data.net)
})

test('an old field and pen finish on the original schedule, even after another wallet write', t => {
  const { room, storage, act, wallet } = garden(t)
  const old = structuredClone(wallet())
  old.farm.fields[0] = { id: 'blueberry', planted: Date.now(), watered: true, fed: false }
  old.farm.herd = { cow: { started: Date.now(), extra: true, rounds: 2 } }
  storage.set(marketKey, old)
  room.earn('hop')
  assert.deepEqual(wallet().farm, old.farm)
  t.mock.timers.tick(60000)
  act('collect', 'cow')
  assert.equal(wallet().farm.bag.milk, 6)
  act('harvest')
  assert.equal(wallet().farm.bag.blueberry, undefined)
  t.mock.timers.tick(6667)
  act('harvest')
  assert.equal(wallet().farm.bag.blueberry, 2)
  act('nurse', 'cow')
  assert.equal(wallet().farm.herd.cow.duration, 180)
})

test('mixing slow and everyday cycles preserves timing, blocks instant growth, pays exactly once', t => {
  const { room, page, wallet, act, deal } = garden(t)
  room.changePace(event({ pace: 'slow' }))
  room.chooseSeed(event({ seed: 'blueberry' }))
  act('sowAll')
  act('waterAll')
  const before = wallet()
  assert.equal(before.farm.fields[0].duration, 27000)
  deal('fertilize')
  assert.equal(wallet(), before)
  act('adopt', 'hen')
  act('nurse', 'hen')
  room.changePace(event({ pace: 'quick' }))
  room.chooseSeed(event({ seed: 'wheat' }))
  act('plant', null, 2)
  page.switchTab('home')
  t.mock.timers.tick(2 * hour - 1)
  page.visitFarm()
  assert.equal(room.data.slow, false)
  act('collect', 'hen')
  assert.equal(wallet().farm.bag.egg, 1)
  t.mock.timers.tick(1)
  act('collect', 'hen')
  assert.equal(wallet().farm.bag.egg, 4)
  act('harvestAll')
  assert.equal(wallet().farm.bag.wheat, 2)
  room.changePace(event({ pace: 'slow' }))
  act('boost', 'hen')
  page.switchTab('home')
  t.mock.timers.tick(3 * hour - 1)
  page.visitFarm()
  act('collect', 'hen')
  assert.equal(wallet().farm.bag.egg, 9)
  act('harvestAll')
  assert.equal(wallet().farm.bag.blueberry, undefined)
  t.mock.timers.tick(1)
  act('harvest')
  act('harvestAll')
  act('harvestAll')
  assert.equal(wallet().farm.bag.blueberry, 6)
  assert.equal(wallet().farm.bag.feed, 2)
})

test('preview and wish cost nothing, construction is confirmed once and layouts survive switching', t => {
  const { room, page, storage, wallet } = garden(t, 3000)
  page.switchTab('home')
  const browse = id => {
    room.decorPage(event({ panel: 'rooms' }))
    room.viewRoom(event({ room: id }))
  }
  room.openEditor('decor')
  room.choose(event({ field: 'background', id: 'night' }))
  room.toggleFurniture('lamp')
  browse('orchard')
  room.roomAction(event({ project: 'build' }))
  assert.equal(wallet().balance, 3000)
  room.roomAction(event({ project: 'wish' }))
  assert.equal(room.data.wish.gap, 5000)
  browse('balcony')
  const approve = wx.showModal
  wx.showModal = ({ success }) => success({ confirm: false })
  room.roomAction(event({ project: 'build' }))
  assert.equal(wallet().balance, 3000)
  wx.showModal = approve
  room.roomAction(event({ project: 'build' }))
  room.roomAction(event({ project: 'build' }))
  assert.deepEqual(wallet().expanded, ['balcony'])
  assert.equal(wallet().balance, 1000)
  assert.equal(wallet().ledger.expense, 2000)
  assert.deepEqual(room.data.layout, {})
  room.decorPage(event({ panel: 'sets' }))
  room.arrangeSet(event({ suite: 'breeze' }))
  assert.deepEqual(room.data.layout, {})
  room.arrangeSet(event({ suite: 'story' }))
  room.saveDesign()
  const stored = structuredClone(storage.get('tuantuan.studio'))
  assert.ok(stored.layout.cot && stored.otherRooms.home.layout.lamp)
  assert.equal(stored.otherRooms.home.background, 'night')
  component.lifetimes.attached.call(room)
  room.playSet(event({ scene: 'story' }))
  assert.equal(room.data.action, 'party-story')
  room.openEditor('decor')
  browse('home')
  assert.deepEqual(room.data.layout, stored.otherRooms.home.layout)
  room.cancelDesign()
  assert.equal(room.data.space, 'balcony')
  assert.equal(room.data.background, 'balcony')
  room.dress()
  assert.deepEqual(storage.get('tuantuan.studio').otherRooms, stored.otherRooms)
  assert.equal(wallet().wish, 'orchard')
})

test('failed or stale room purchases never spend twice or erase the wish', t => {
  const { room, page, storage, wallet } = garden(t, 8400)
  page.switchTab('home')
  room.openEditor('decor')
  room.decorPage(event({ panel: 'rooms' }))
  room.viewRoom(event({ room: 'bakery' }))
  room.roomAction(event({ project: 'wish' }))
  const original = wallet()
  const write = wx.setStorageSync
  wx.setStorageSync = () => { throw Error('full') }
  room.roomAction(event({ project: 'build' }))
  assert.ok(room.data.walletError)
  assert.equal(wallet(), original)
  wx.setStorageSync = write
  room.retryWallet()
  storage.set(marketKey, { ...original, balance: 1500 })
  room.roomAction(event({ project: 'build' }))
  assert.equal(wallet().balance, 1500)
  assert.equal(wallet().wish, 'bakery')
  storage.set(marketKey, original)
  room.updateWallet()
  room.roomAction(event({ project: 'build' }))
  room.cancelDesign()
  assert.equal(wallet().balance, 5400)
  assert.equal(wallet().wish, undefined)
  assert.equal(room.data.space, 'home')
  assert.deepEqual(wallet().expanded, ['bakery'])
})

test('all seven watered crops mature exactly on time with both schedules', t => {
  const { room, act, wallet, page, storage } = garden(t)
  const times = { berryfruit: 60, tomato: 70, wheat: 90, corn: 120, watermelon: 190, pumpkin: 240, blueberry: 300 }
  const w = structuredClone(wallet())
  for (const id of Object.keys(times)) w.farm.bag[id + 'Seed'] = 2
  storage.set(marketKey, w)
  room.refreshFarm()
  for (const pace of ['quick', 'slow']) {
    for (const [seed, seconds] of Object.entries(times)) {
      room.changePace(event({ pace }))
      room.chooseSeed(event({ seed }))
      act('plant')
      act('water')
      page.switchTab('home')
      t.mock.timers.tick(seconds * (pace === 'slow' ? 60000 : 1000) - 1)
      page.visitFarm()
      assert.notEqual(room.data.plots[0].action, 'harvest', seed)
      t.mock.timers.tick(1)
      act('harvest')
      assert.equal(wallet().farm.bag[seed], pace === 'slow' ? 5 : 2, seed)
    }
  }
})

test('invalid timings and invalid room ownership fail closed', t => {
  const { read } = require('../components/room/market')
  const { act, wallet } = garden(t)
  act('plant')
  act('adopt', 'duck')
  act('nurse', 'duck')
  const w = wallet()
  for (const patch of [{ expanded: ['home'] }, { expanded: ['bakery', 'bakery'] },
    { expanded: ['orchard'], wish: 'orchard' }, { wish: 'unknown' }]) {
    assert.throws(() => read({ ...w, ...patch }))
  }
  for (const value of [0, -1, 1, '90', null]) {
    const field = structuredClone(w)
    field.farm.fields[0].duration = value
    assert.throws(() => read(field))
    const animal = structuredClone(w)
    animal.farm.herd.duck.duration = value
    assert.throws(() => read(animal))
  }
})

function stockFarm(game, bag, progress = {}) {
  const w = structuredClone(game.wallet())
  Object.assign(w.farm.bag, bag)
  Object.assign(w.farm, progress)
  game.storage.set(marketKey, w)
  game.room.refreshFarm()
}

test('each slow crop rolls independently and regrowth never waters the next crop', t => {
  const game = garden(t, 50000)
  const { room, wallet, act, deal, page } = game
  const rolls = [.01, .12, .46]
  for (let i = 0; i < 10; i++) deal('expand')
  assert.equal(wallet().farm.fields.length, 12)
  deal('buy', 'cucumberSeed')
  room.chooseSeed(event({ seed: 'cucumber' }))
  room.changePace(event({ pace: 'slow' }))
  act('sowAll')
  act('waterAll')
  page.switchTab('home')
  t.mock.timers.tick(130 * 60000)
  page.visitFarm()
  t.mock.method(Math, "random", () => rolls.shift() ?? .95)
  act('harvestAll')
  const f = wallet().farm
  assert.deepEqual(f.grades.cucumber, [1, 1, 1])
  assert.equal(f.bag.cucumber, 3)
  assert.equal(f.fields[0].round, 1)
  assert.equal(f.fields[0].watered, false)
  assert.equal(f.fields[0].duration, 195 * 60)
  page.switchTab('home')
  t.mock.timers.tick(195 * 60000)
  page.visitFarm()
  act('harvest')
  assert.equal(wallet().farm.bag.cucumber, 6)
  assert.equal(wallet().farm.fields[0], null)
  assert.equal(wallet().farm.found.cucumber, 3)
})

test('breeding prefers premium even in best mode, asking only for legendary', t => {
  const game = garden(t)
  const {room, act, wallet} = game
  stockFarm(game,{corn:3},{grades:{corn:[1,1,1]}})
  room.setData({best:true})
  const row = () => room.data.breeds.find(r=>r.id === 'corn')
  const modal = t.mock.method(wx,'showModal',({success})=>success({confirm:false}))
  assert.equal(row().cost,'消耗精品玉米 ×1')
  act('breed','corn')
  assert.equal(modal.mock.callCount(),0)
  assert.equal(wallet().farm.bag.rainbowCornSeed,1)
  assert.equal(row().cost,'消耗传说玉米 ×1')
  const before = wallet()
  act('breed','corn')
  assert.match(modal.mock.calls[0].arguments[0].content,/传说玉米.*彩虹玉米/)
  assert.equal(wallet(),before)
  modal.mock.restore()
  act('breed','corn')
  assert.equal(wallet().farm.bag.rainbowCornSeed,2)
  assert.equal(row().ready,false)
  assert.equal(wallet().farm.bag.corn,1)
})

test('rare crops require seeds, premium breeding spends only one eligible item and enrichment is limited', t => {
  const game = garden(t, 100)
  const { room, act, wallet, deal } = game
  stockFarm(game, { berryfruit: 4 }, { grades: { berryfruit: [1, 1, 1] } })
  room.chooseSeed(event({ seed: 'snowBerry' }))
  const before = wallet()
  act('sowAll')
  act('plant')
  deal('buy', 'snowBerrySeed')
  deal('buy', 'peachSeed')
  assert.equal(wallet(), before)
  act('breed', 'berryfruit')
  assert.deepEqual(wallet().farm.grades.berryfruit, [1, 0, 1])
  deal('buy', 'enrich')
  room.toggleFarm(event({ option: 'rich' }))
  act('sowAll')
  assert.ok(wallet().farm.fields[0].rich)
  assert.equal(wallet().farm.fields[1], null)
  assert.equal(wallet().farm.bag.enrich, undefined)
  act('waterAll')
  deal('fertilize')
  assert.equal(wallet().farm.fields[0].fed, false)
  t.mock.method(Math, 'random', () => .09)
  t.mock.timers.tick(360000)
  act('harvest')
  assert.deepEqual(wallet().farm.grades.snowBerry, [0, 2, 0])
})

test('mixed stacks quote exact prices and protect premium sales on cancellation and stale revisions', t => {
  const game = garden(t)
  const { room, act, wallet, storage } = game
  stockFarm(game, { corn: 5 }, { grades: { corn: [1, 1, 1] } })
  act('cook', 'popcorn')
  assert.deepEqual(wallet().farm.grades.corn, [1, 1, 1])
  act('sell', 'corn')
  room.changeAmount(event({ delta: 99 }))
  assert.equal(room.data.deal.total, 9 + 14 + 23 + 45)
  const before = wallet()
  wx.showModal = ({ success }) => success({ confirm: false })
  room.confirmDeal()
  assert.equal(wallet(), before)
  wx.showModal = ({ success }) => success({ confirm: true })
  act('sell', 'corn')
  room.chooseGrade(event({ grade: '3' }))
  assert.equal(room.data.deal.max, 1)
  assert.equal(room.data.deal.total, 45)
  room.confirmDeal()
  assert.equal(wallet().balance, 45)
  assert.deepEqual(wallet().farm.grades.corn, [1, 1, 0])
  act('sell', 'corn')
  room.chooseGrade(event({ grade: '2' }))
  storage.set(marketKey, before)
  room.confirmDeal()
  assert.equal(wallet(), before)
  room.toggleFarm(event({ option: 'best' }))
  act('cook', 'popcorn')
  assert.deepEqual(wallet().farm.grades.popcorn, [0, 0, 1])
})

test('paid pens, batch feeding, affection caps, names and rare products persist across days', t => {
  const { room, page, act, wallet } = garden(t, 1200)
  t.mock.method(Math, 'random', () => .01)
  act('adopt', 'bee')
  assert.equal(wallet().farm.herd, undefined)
  act('barn')
  act('adopt', 'bee')
  act('adopt', 'goat')
  assert.equal(wallet().balance, 550)
  act('adopt', 'hen')
  room.toggleFarm(event({ option: 'name', id: 'bee' }))
  room.nameAnimal({ detail: { value: '团子' } })
  room.saveAnimal()
  act('feedAll')
  const start = wallet()
  act('feedAll')
  assert.equal(wallet(), start)
  for (let i = 0; i < 8; i++) {
    if (i) {
      page.switchTab('home')
      t.mock.timers.tick(86400000)
      page.visitFarm()
    }
    for (let j = 0; j < 4; j++) act('brush', 'bee')
    assert.equal(wallet().farm.herd.bee.bond, 3 * (i + 1))
    const icons = room.data.animals.find(a => a.id === 'bee').love
    assert.equal(icons.length, 5)
    assert.equal(icons.filter(icon => icon.filled).length, 1 + Math.floor((i + 1) / 2))
  }
  act('cuddle', 'bee')
  assert.equal(room.data.cuddle, 'bee')
  act('collectAll')
  const after = wallet()
  assert.equal(after.farm.herd.bee.name, '团子')
  assert.equal(after.farm.bag.honey, 1)
  assert.equal(after.farm.bag.wildHoney, 1)
  assert.equal(after.farm.bag.egg, 2)
  act('collectAll')
  assert.equal(wallet(), after)
})

test('workshop queue starts the next job offline, collects once and retains grades', t => {
  const game = garden(t, 2000)
  const { room, act, wallet, page } = game
  stockFarm(game, { wheat:3 }, { grades:{wheat:[0,2,0]} })
  const process = () => room.farmAction(event({op:'process',id:'mill',input:'wheat'}))
  act('install','dairy')
  act('install','mill')
  act('install','mill')
  assert.equal(wallet().balance,1400)
  process()
  process()
  const full = wallet()
  process()
  act('finish','mill')
  assert.equal(wallet(),full)
  assert.equal(full.farm.bag.wheat,1)
  assert.equal(full.farm.works.mill.queue[0].end,180000)
  page.switchTab('home')
  t.mock.timers.tick(135000)
  page.visitFarm()
  room.goFarm(event({panel:'work'}))
  const mill = () => room.data.machines.find(m => m.id === 'mill')
  assert.deepEqual(mill().slots.map(s => s.state),['done','active'])
  assert.equal(mill().left,45)
  act('finish','mill')
  act('finish','mill')
  assert.equal(wallet().farm.bag.flour,1)
  assert.equal(mill().left,45)
  process()
  page.switchTab('home')
  t.mock.timers.tick(135000)
  page.visitFarm()
  act('finish','mill')
  act('finish','mill')
  assert.equal(wallet().farm.bag.flour,3)
  assert.deepEqual(wallet().farm.grades.flour,[0,2,0])
  assert.equal(wallet().farm.bag.wheat,undefined)
  assert.equal(wallet().farm.works.mill,null)
  assert.equal(wallet().farm.xp.craft,12)
  act('install','dairy')
  assert.equal(wallet().farm.works.dairy,null)
  assert.equal(wallet().balance,600)
})

test('workshop expansion is per machine, confirmed, capped, and cannot overspend', t => {
  const game = garden(t,4300)
  const { room, act, wallet } = game
  stockFarm(game,{}, {works:{presser:null,mill:null}})
  room.goFarm(event({panel:'work'}))
  const upgrade = id => act('expandQueue',id)
  const modal = t.mock.method(wx,'showModal',({success})=>success({confirm:false}))
  upgrade('mill')
  assert.equal(wallet().balance,4300)
  modal.mock.restore()
  for (const balance of [3800,2600,100]) {
    upgrade('mill')
    assert.equal(wallet().balance,balance)
  }
  const max = wallet()
  upgrade('mill')
  upgrade('presser')
  assert.equal(wallet(),max)
  assert.equal(max.ledger.expense,4200)
  room.refreshFarm()
  assert.deepEqual(room.data.machines.slice(0,2).map(m=>m.slots.length),[2,5])
})

test('workshop queue keeps legacy jobs, refunds waiting material, and advances deadlines', t => {
  const game = garden(t,500)
  const { room, act, wallet } = game
  const { readFarm } = require('../components/room/farm')
  stockFarm(game,{blueberry:1,peach:1},{grades:{blueberry:[0,0,1]},works:{presser:{output:'fruitJam',grade:1,end:10000}}})
  room.goFarm(event({panel:'work'}))
  act('expandQueue','presser')
  for (const input of ['blueberry','peach']) room.farmAction(event({ op:'process',id:'presser',input }))
  const saved = wallet().farm
  assert.deepEqual(readFarm(JSON.parse(JSON.stringify(saved))),saved)
  assert.deepEqual(saved.works.presser.queue.map(j=>j.end),[130000,250000])
  act('cancelJob','presser',1)
  assert.deepEqual(wallet().farm.grades.blueberry,[0,0,1])
  assert.equal(wallet().farm.works.presser.queue[0].end,130000)
  t.mock.timers.tick(10000)
  act('cancelJob','presser',1)
  assert.equal(wallet().farm.bag.peach,undefined)
  t.mock.timers.tick(120000)
  act('finish','presser')
  assert.equal(wallet().farm.bag.peachJam,1)
  assert.deepEqual(wallet().farm.grades.fruitJam,[1,0,0])
  assert.equal(wallet().farm.works.presser,null)
  assert.equal(wallet().farm.workSlots.presser,3)
})

test('workshop import rejects invalid capacity, out-of-order jobs and wrong products', t => {
  const {readFarm} = require('../components/room/farm')
  const f = garden(t).wallet().farm
  const job = {output:'flour',grade:1,end:90000}
  for (const queue of [[job],[null],[{...job,end:180000,output:'cloth'}],[{...job,end:180000},{...job,end:270000}]]) {
    assert.throws(()=>readFarm({...f,works:{mill:{...job,queue}}}))
  }
  for (const workSlots of [{mill:6},{dairy:3},{mill:2.5}]) {
    assert.throws(()=>readFarm({...f,works:{mill:null},workSlots}))
  }
})

test('daily requests consume only qualifying items and cannot be replayed across midnight', t => {
  const game = garden(t)
  const { room, wallet } = game
  t.mock.method(Math, 'random', () => 0)
  t.mock.timers.setTime(86400000 - 1000)
  room.goFarm(event({ panel: 'order' }))
  const [first, second, third] = room.data.tickets
  const submit = row => room.farmAction(event({ op:'submit', id:row.id, date:String(row.date) }))
  stockFarm(game, { [second.item]: 3, [third.item]: 1 })
  const before = wallet()
  submit(second)
  assert.equal(wallet(), before)
  stockFarm(game, {}, { grades: { [second.item]: [1, 0, 0] } })
  submit(second)
  submit(second)
  submit(third)
  assert.equal(wallet().balance, second.pay + third.pay)
  assert.equal(wallet().farm.bag[second.item], 2)
  assert.equal(wallet().farm.bag[second.seed + 'Seed'], 1)
  assert.ok(wallet().owned.includes('flowerCart'))
  const completed = wallet()
  t.mock.timers.tick(1000)
  submit(first)
  assert.equal(wallet(), completed)
  assert.ok(room.data.tickets.every(row => !row.done && row.date > first.date))
})

test('restaurant specials, guest preferences, reviews, upgrades and hidden recipe gates', t => {
  const game = garden(t, 5000)
  const { room, act, wallet } = game
  stockFarm(game, { shake: 8, cloth: 4, snowBerry: 2, flour: 3, cheese: 3 }, {
    xp: { cook: 320 }, grades: { snowBerry: [0, 1, 0], shake: [0, 8, 0] },
  })
  act('batch', 'snowCake')
  assert.equal(room.data.deal.max, 1)
  room.confirmDeal()
  act('cook', 'snowCake')
  assert.equal(wallet().farm.bag.snowCake, 1)
  act('feature', 'shake')
  act('openCafe')
  assert.equal(room.data.cafe.dish, 'shake')
  assert.ok(room.data.cafe.likes)
  for (let i = 0; i < 4; i++) {
    act('serve', 'shake')
    t.mock.timers.tick(8000)
  }
  assert.ok(room.data.cafe.critic)
  assert.equal(room.data.cafe.stars, 2)
  act('decorate')
  assert.equal(wallet().farm.bag.cloth, 3)
  act('decorate')
  assert.equal(wallet().farm.decorLevel, 1)
  act('serve', 'shake')
  assert.equal(wallet().farm.fans.critic, 1)
  act('recommend', 'snowCake')
  assert.equal(wallet().farm.cafe.dish, 'snowCake')
  room.goFarm(event({ panel: 'cook' }))
  const locked = id => room.data.farmRows.find(r => r.id === id).locked
  assert.ok(locked('risotto') && locked('aurora'))
  stockFarm(game, {}, { rep: 50 })
  assert.ok(!locked('risotto') && !locked('aurora'))
  act('decorate')
  assert.equal(wallet().farm.decorLevel, 2)
  assert.equal(wallet().farm.bag.cloth, undefined)
})

test('dining seats keep independent tickets, deadlines, rates and stock through reloads', t => {
  t.mock.method(Math, 'random', () => .99)
  const game = garden(t,2000)
  const {room,wallet,act} = game
  const {readFarm} = require('../components/room/farm')
  stockFarm(game,{shake:12,pudding:4})
  room.goFarm(event({panel:'cafe'}))
  act('pricing','cheap')
  act('openCafe')
  const [a,b] = room.data.cafe.tables
  assert.deepEqual([a.dish,b.dish],['shake','pudding'])
  assert.equal(a.pay,19)
  assert.equal(a.gain,3)
  act('pricing','high')
  assert.equal(room.data.cafe.tables[0].pay,a.pay)
  const serve = row=>room.farmAction(event({op:'serve',id:row.dish,slot:row.slot,date:row.ticket}))
  serve(b)
  serve(b)
  assert.equal(wallet().farm.cafe.served,1)
  assert.equal(wallet().farm.bag.pudding,3)
  assert.deepEqual(room.data.cafe.tables[0],a)
  assert.deepEqual(readFarm(wallet().farm),wallet().farm)
  act('closeCafe',wallet().farm.cafe.dish)
  act('openCafe')
  assert.equal(room.data.cafe.tables[1].left,4)
  serve(a)
  const paid = wallet().balance
  assert.equal(paid,2000+a.pay+b.pay)
  room.resumeFarm()
  t.mock.timers.tick(4000)
  assert.ok(room.data.cafe.tables.every(row=>!row.eating && row.rateName === '精品服务'))
  serve(a)
  assert.equal(wallet().balance,paid)
  act('facility','table')
  assert.equal(room.data.cafe.tables.length,3)
  assert.equal(wallet().balance,paid-2000)
  act('facility','table')
  act('facility','bar')
  assert.equal(wallet().balance,paid-2000)
  assert.equal(room.data.cafe.tables.length,3)
  const first = room.data.cafe.tables[0]
  serve(first)
  assert.equal(room.data.cafe.tables[0].left,15)
  assert.equal(wallet().balance,paid-2000+first.pay)
})

test('restaurant construction expands menu and seats, add-on sales charge exactly the shown portions',t=>{
  t.mock.method(Math, 'random', () => .99)
  const game = garden(t,300000)
  const {room,wallet,act} = game
  const {readFarm} = require('../components/room/farm')
  stockFarm(game,{bread:5,shake:2,pudding:4},{grades:{bread:[0,1,0]},rep:90})
  room.goFarm(event({panel:'cafe'}))
  const hot = room.data.menuRows.filter(r=>r.hot)
  assert.equal(hot.length,3)
  const ids = ['bread','shake','pudding','juice','omelet','cookie','salad']
  for (const id of ids) act('feature',id)
  assert.equal(room.data.cafe.featured,3)
  act('facility','kitchen')
  for (const id of ids.slice(3)) act('feature',id)
  assert.equal(room.data.cafe.featured,6)
  act('openCafe')
  for (const id of ['bar','garden','vip','table','fine','palace','case']) act('facility',id)
  assert.equal(wallet().balance,73000)
  assert.equal(room.data.cafe.tables.length,5)
  for (const row of room.data.cafe.tables) act('recommend','bread',row.slot)
  const [main,,gardenSeat,vip] = room.data.cafe.tables
  assert.ok(vip.pay > main.pay)
  assert.ok(gardenSeat.likes && !main.likes)
  assert.equal(gardenSeat.gain,main.gain+2+1) // terrace plus the bear's favourite
  assert.equal(gardenSeat.sides[0].id,'bread')
  assert.deepEqual(main.sides.map(s=>s.id),['shake','pudding'])
  assert.deepEqual(room.data.cafe.stands.map(s=>s.stock),[2,4])
  const extra = main.sides[1]
  const before = wallet().farm.bag[extra.id]
  room.farmAction(event({op:'serve',slot:main.slot,id:'bread',input:'cookie',date:main.ticket}))
  assert.equal(wallet().balance,73000)
  room.farmAction(event({op:'serve',slot:main.slot,id:'bread',input:extra.id,date:main.ticket}))
  assert.equal(wallet().balance,73000+main.pay+extra.pay)
  assert.deepEqual(room.data.cafe.stands.map(s=>s.sold),[0,1])
  assert.equal(room.data.cafe.counterIncome,extra.pay)
  assert.equal(wallet().farm.bag.bread,4)
  assert.equal(wallet().farm.bag[extra.id],before-1)
  assert.equal(wallet().farm.cafe.served,1)
  assert.deepEqual(readFarm(wallet().farm),wallet().farm)
  for (const change of [
    c=>c.builds.push('vip'), c=>c.builds.push('fake'), c=>c.builds.splice(0,1),
    c=>c.tables[0].seat=c.tables[1].seat, c=>c.tables[1].ticket=c.tables[0].ticket,
    c=>c.tables[0].rate='free', c=>c.tables[1].dish='milk', c=>c.tables.pop()
  ]) {
    const f = structuredClone(wallet().farm)
    change(f.cafe)
    assert.throws(()=>readFarm(f))
  }
})

test('restaurant tips use the full bill once, including extras, and survive reload without repricing other tables',t=>{
  const game = garden(t)
  const {room,act,wallet} = game
  const {readFarm} = require('../components/room/farm')
  stockFarm(game,{shake:6,bread:4},{rep:90,cafe:{served:2,dish:'',rug:true,income:80,builds:['bar','palace','vip'],rate:'high'}})
  room.goFarm(event({panel:'cafe'}))
  act('feature','bread')
  act('openCafe')
  const first = room.data.cafe.tables[0]
  const vip = room.data.cafe.tables[2]
  const extra = vip.sides[0]
  const bill = vip.pay + extra.pay
  const rolls = [0,.99]
  const random = t.mock.method(Math,'random',()=>rolls.shift() ?? 0)
  room.refreshFarm()
  const serve = () => room.farmAction(event({op:'serve',slot:vip.slot,date:vip.ticket,id:vip.dish,input:extra.id}))
  serve()
  const tip = Math.round(bill/2)
  assert.match(room.data.farmToast,/豪爽买单 50%/)
  serve()
  room.resumeFarm()
  assert.equal(room.data.cafe.tables[0].pay,first.pay)
  assert.equal(room.data.cafe.tables[2].bill,bill)
  assert.equal(room.data.cafe.tables[2].tip,tip)
  assert.equal(wallet().farm.cafe.income,80+bill+tip)
  assert.equal(wallet().ledger.income,bill+tip)
  assert.equal(wallet().balance,bill+tip)
  assert.equal(wallet().farm.cafe.served,3)
  assert.equal(random.mock.callCount(),2)
  const f = structuredClone(wallet().farm)
  assert.deepEqual(readFarm(f),f)
  const seat = f.cafe.tables.at(-1)
  seat.tipPercent = 51
  assert.throws(()=>readFarm(f))
  delete seat.bill
  delete seat.tipPercent
  assert.deepEqual(readFarm(f),f)
})

test('restaurant tip thresholds include preference, dish grade, regulars, stars and guest personality',t=>{
  const game = garden(t)
  const {room,act,wallet} = game
  let rolls
  t.mock.method(Math,'random',()=>rolls.shift() ?? .99)
  function check(chance,tier,expected,grade=0,served=0) {
    const grades = {shake:[0,0,0]}
    if (grade) grades.shake[grade-1] = 1
    else delete grades.shake
    stockFarm(game,{shake:1},{specials:['shake'],grades,rep:90,fans:{duck:3},cafe:{served,income:0,rug:false,dish:''}})
    act('openCafe')
    const bill = room.data.cafe.tables[0].pay
    rolls = [chance,tier]
    act('serve','shake')
    assert.equal(wallet().farm.cafe.income,bill + Math.round(bill*expected/100))
    assert.equal(room.data.cafe.tables[0].tip,Math.round(bill*expected/100))
  }
  check(.35,0,0)
  check(.34,.59,5)
  check(.39,.60,10,1)
  check(.44,.90,20,2)
  check(.54,.99,50,3)
  check(.55,0,0,3)
  check(.24,0,5,0,6) // fox
  check(.25,0,0,0,10) // pig likes the inexpensive shake
})

test('restaurant hot specials earn six extra coins and the price stays on the ticket overnight',t=>{
  t.mock.method(Math, 'random', () => .99)
  const game = garden(t)
  const {room,act,wallet} = game
  room.goFarm(event({panel:'cafe'}))
  const hot = room.data.menuRows.find(r=>r.hot && r.category === '饮品')
  stockFarm(game,{[hot.id]:5})
  act('feature',hot.id)
  act('openCafe')
  const first = room.data.cafe.tables[0]
  assert.ok(first.hot)
  assert.equal(first.pay,hot.price+6)
  act('feature',hot.id)
  room.stopFarm()
  t.mock.timers.tick(86400000)
  room.openFarm()
  room.goFarm(event({panel:'cafe'}))
  assert.equal(room.data.cafe.tables[0].pay,first.pay)
  act('serve',hot.id)
  assert.equal(wallet().balance,first.pay)
})

test('auto cafe respects reserves for extra portions, credits full receipts once, then pauses', t=>{
  const game = garden(t,100)
  const {room,act,wallet} = game
  stockFarm(game,{bread:3,shake:3,cookie:8},{specials:['bread','shake'],
    cafe:{served:0,income:0,dish:'',rug:false,builds:['bar','case']}})
  room.goFarm(event({panel:'cafe'}))
  for (const id of ['bread','shake']) {
    act('reserve',id)
    room.typeAmount({detail:{value:'2'}})
    room.confirmDeal()
  }
  act('startAuto')
  assert.equal(room.data.cafe.shift.canSell,2)
  assert.equal(room.data.cafe.shift.running,true)
  act('serve','shake')
  assert.equal(wallet().balance,100)
  t.mock.method(Math,'random',()=>0)
  component.pageLifetimes.hide.call(room)
  t.mock.timers.tick(240000)
  assert.equal(wallet().balance,100)
  component.pageLifetimes.show.call(room)
  const {shift} = room.data.cafe
  assert.equal(shift.served,2)
  assert.equal(shift.portions,2)
  assert.equal(shift.empty,true)
  assert.equal(shift.running,false)
  assert.ok(shift.tips > 0)
  assert.equal(shift.food+shift.tips,shift.total)
  assert.equal(wallet().ledger.income,shift.total)
  assert.equal(wallet().farm.cafe.income,shift.total)
  assert.equal(wallet().balance,100+shift.total)
  assert.equal(wallet().farm.bag.bread,2)
  assert.equal(wallet().farm.bag.shake,2)
  assert.equal(wallet().farm.bag.cookie,8)
  const saved = wallet()
  room.resumeFarm()
  act('startAuto')
  assert.equal(wallet(),saved)
  act('reserve','bread')
  room.changeAmount(event({delta:'-9999'}))
  room.confirmDeal()
  assert.equal(room.data.cafe.shift.canSell,2)
  act('startAuto')
  act('closeCafe',room.data.cafe.dish)
  assert.equal(room.data.cafe.shift.running,false)
  assert.equal(wallet().farm.cafe.dish,'')
})

test('auto cafe settles during farming and in other tabs, keeps quality choice and protects single extra stock',t=>{
  const game = garden(t)
  const {room,page,act,wallet} = game
  stockFarm(game,{bread:12,shake:4,cookie:8},{specials:['bread','shake'],grades:{bread:[0,1,1]},
    cafe:{served:0,income:0,dish:'',rug:false,builds:['bar','case'],rate:'cheap'}})
  room.goFarm(event({panel:'cafe'}))
  act('reserve','shake')
  room.typeAmount({detail:{value:'3'}})
  room.confirmDeal()
  room.toggleFarm(event({option:'best'}))
  act('startAuto')
  room.goFarm(event({panel:'land'}))
  t.mock.timers.tick(179999)
  assert.equal(wallet().farm.cafe.served,0)
  t.mock.timers.tick(1)
  assert.equal(wallet().farm.cafe.served,2)
  assert.equal(wallet().farm.bag.shake,3)
  assert.equal(wallet().farm.bag.bread,11)
  assert.deepEqual(wallet().farm.grades.bread,[0,1,0])
  page.switchTab('shop')
  t.mock.timers.tick(180000)
  assert.equal(wallet().farm.cafe.served,4)
  assert.equal(wallet().farm.bag.shake,3)
  assert.equal(wallet().farm.bag.bread,8) // bear added one bread
  assert.equal(wallet().farm.bag.cookie,8)
  assert.equal(wallet().farm.cafe.auto.sold.bread,4)
  page.visitFarm()
  room.goFarm(event({panel:'cafe'}))
  act('stopAuto')
  assert.equal(room.data.cafe.shift.running,false)
  const before = wallet().balance
  t.mock.timers.tick(180000)
  assert.equal(wallet().balance,before)
  act('serve',room.data.cafe.dish)
  assert.ok(wallet().balance > before)
})

test('auto cafe caps a long absence at eight hours and preserves a valid resumable backup',t=>{
  const game = garden(t)
  const {room,wallet,act} = game
  const {read} = require('../components/room/market')
  stockFarm(game,{shake:2000},{specials:['shake'],rep:90,
    cafe:{served:0,income:0,dish:'',rug:true,builds:['vip','garden','table','palace'],rate:'high'}})
  room.goFarm(event({panel:'cafe'}))
  act('startAuto')
  const initial = wallet()
  assert.deepEqual(read(initial),initial)
  component.pageLifetimes.hide.call(room)
  t.mock.timers.tick(12*3600000)
  const write = wx.setStorageSync
  wx.setStorageSync = ()=>{throw Error('full')}
  room.updateWallet()
  assert.equal(wallet(),initial)
  wx.setStorageSync = write
  component.pageLifetimes.show.call(room)
  const paid = wallet()
  assert.equal(paid.farm.cafe.served,5*96)
  assert.equal(paid.farm.cafe.auto.elapsed,8*3600000)
  assert.equal(paid.farm.cafe.auto.sold.shake,2000-paid.farm.bag.shake)
  assert.equal(paid.farm.cafe.income,paid.balance)
  assert.equal(paid.ledger.income,paid.balance)
  assert.deepEqual(read(paid),paid)
  room.refreshFarm()
  assert.equal(wallet(),paid)
  t.mock.timers.tick(300000)
  assert.equal(wallet().farm.cafe.served,485)
  for (const patch of [{due:[]},{due:[1,2,3,4,5]},{best:1},{sold:{wool:480}},{food:-1}]) {
    const invalid = structuredClone(paid)
    Object.assign(invalid.farm.cafe.auto,patch)
    assert.throws(()=>read(invalid))
  }
})

test('corrupt progress, impossible stock and invalid jobs never pass the wallet importer', t => {
  const { readFarm } = require('../components/room/farm')
  const { wallet } = garden(t)
  for (const patch of [
    { xp: { craft: 2221 } }, { grades: { egg: [1, 1, 1] } }, { grades: { egg: [0, -1, 1] } },
    { works: { mill: { output: 'cheese', grade: 0, end: 3000 } } }, { rep: -1 },
    { requests: { day: 12, done: [1,1], advanced: false } }, { specials: ['aurora'] },
    { herd: { pig: { started: null, extra: false } } }, { barn: 4 },
  ]) assert.throws(() => readFarm({ ...wallet().farm, ...patch }))
})

test('quick restock uses market prices, selects the purchased seed and keeps planting manual', t => {
  const { room, act, wallet } = garden(t, 45)
  room.changePace(event({ pace: 'slow' }))
  const before = wallet()
  for (const id of ['berryfruitSeed', 'snowBerrySeed', 'peachSeed', 'egg', 'corn']) {
    act('restock', id)
    assert.equal(room.data.deal.op, undefined)
  }
  act('restock', 'potatoSeed')
  assert.equal(room.data.deal.max, 15)
  room.cancelDeal()
  assert.equal(room.data.activeSeed.id, 'berryfruit')
  assert.equal(wallet(), before)
  act('restock', 'potatoSeed')
  room.changeAmount(event({ delta: 10 }))
  assert.equal(room.data.deal.total, 33)
  room.confirmDeal()
  room.confirmDeal()
  assert.equal(wallet().balance, 12)
  assert.equal(wallet().farm.bag.potatoSeed, 11)
  assert.equal(room.data.expense, 33)
  assert.equal(room.data.farmPanel, 'land')
  assert.equal(room.data.seed, 'potato')
  assert.equal(room.data.activeSeed.count, 11)
  assert.ok(wallet().farm.fields.every(plot => plot === null))
  act('plant')
  assert.equal(wallet().farm.fields[0].duration, 120 * 60)
  assert.equal(wallet().farm.fields[0].watered, false)
  assert.equal(room.data.activeSeed.count, 10)
  act('restock', 'potatoSeed')
  room.typeAmount({ detail: { value: '4' } })
  room.confirmDeal()
  assert.equal(room.data.activeSeed.count, 14)
  assert.equal(wallet().balance, 0)
  const empty = wallet()
  act('restock', 'tomatoSeed')
  room.confirmDeal()
  assert.equal(wallet(), empty)
  assert.equal(room.data.seed, 'potato')
})

test('seed picker and current seed count harvested crops across grades separately from seed bags', t => {
  const game = garden(t)
  const { room, act } = game
  const tile = id => room.data.seedGroups.flatMap(g => g.items).find(c => c.id === id)
  assert.equal(tile('tomato').cropStock, 0)
  stockFarm(game, { tomato: 6 }, { grades: { tomato: [1, 1, 2] } })
  room.chooseSeed(event({ seed: 'tomato' }))
  const check = (bags, stock) => {
    for (const row of [tile('tomato'), room.data.activeSeed]) {
      assert.equal(row.count, bags)
      assert.equal(row.cropStock, stock)
    }
  }
  check(2, 6)
  act('plant')
  check(1, 6)
  t.mock.timers.tick(105000)
  act('harvest')
  check(1, 8)
})

test('seed packets are distinct from produce in stock, trade sheets and the market', t => {
  const game = garden(t, 30)
  const { room, act, wallet, storage } = game
  stockFarm(game, { tomato: 2 })
  room.goFarm(event({ panel: 'bag' }))
  const row = id => room.data.farmRows.find(item => item.id === id)
  assert.equal(row('tomato').isSeed, false)
  assert.equal(row('tomatoSeed').isSeed, true)
  act('sell', 'tomato')
  assert.equal(room.data.deal.isSeed, false)
  room.cancelDeal()
  room.goFarm(event({ panel: 'fair', store: 'tools' }))
  assert.equal(row('tomatoSeed').isSeed, true)
  const price = row('tomatoSeed').price
  act('buy', 'tomatoSeed')
  assert.equal(room.data.deal.isSeed, true)
  room.cancelDeal()
  room.goFarm(event({ panel: 'bag' }))
  act('use', 'tomatoSeed')
  assert.equal(room.data.activeSeed.id, 'tomato')
  assert.equal(room.data.activeSeed.price, price)
  act('restock', 'wheatSeed')
  const newer = structuredClone(wallet())
  newer.farm.rev++
  storage.set(marketKey, newer)
  room.confirmDeal()
  assert.equal(wallet(), newer)
  assert.equal(room.data.activeSeed.id, 'tomato')
  assert.match(room.data.farmNote, /已刷新/)
})

test('bag separates harvests, seeds, animal products and workshop goods without changing stock', t => {
  const game = garden(t)
  const { room, wallet, act } = game
  stockFarm(game, { corn:2, cornSeed:3, blueberry:1, apple:1, cloth:1, flour:1, wool:1, goldEgg:1, feed:1 })
  const before = structuredClone(wallet())
  room.goFarm(event({ panel:'bag' }))
  const scroll = t.mock.method(wx, 'pageScrollTo')
  const ids = store => {
    room.goFarm(event({ store }))
    return room.data.farmRows.map(r => r.id)
  }
  assert.deepEqual(ids('grocer'), ['corn'])
  assert.deepEqual(ids('fruit'), ['blueberry','apple'])
  assert.deepEqual(ids('material'), ['flour','cloth'])
  assert.deepEqual(ids('animal').sort(), ['egg','goldEgg','milk','wool'])
  assert.deepEqual(ids('tools'), ['feed'])
  assert.ok(ids('seed').includes('cornSeed'))
  assert.equal(scroll.mock.callCount(), 0)
  act('use','cloth')
  assert.equal(room.data.farmPanel,'cafe')
  assert.ok(room.data.decorOpen)
  assert.deepEqual(wallet(),before)
})

test('cafe actions keep the player in place and show the actual receipt', t => {
  t.mock.method(Math, 'random', () => .99)
  const game = garden(t)
  const { room, act, wallet } = game
  stockFarm(game, { pudding:6, wool:3 })
  room.goFarm(event({ panel:'cafe' }))
  const scroll = t.mock.method(wx, 'pageScrollTo')
  room.toggleFarm(event({ option:'upgrades' }))
  act('weave')
  room.toggleFarm(event({ option:'menu' }))
  assert.ok(room.data.menuOpen && !room.data.decorOpen)
  act('feature','pudding')
  assert.equal(room.data.cafe.featured, 1)
  act('openCafe')
  act('swapDish','pudding')
  act('recommend','pudding')
  for (let i = 0; i < 5; i++) {
    const { pay, gain } = room.data.cafe
    const before = wallet().balance
    act('serve','pudding')
    assert.equal(wallet().balance - before, pay)
    assert.ok(room.data.farmToast.includes('+' + pay + ' 币 · 口碑 +' + gain))
    t.mock.timers.tick(8000)
  }
  act('closeCafe','pudding')
  t.mock.timers.tick(2100)
  assert.equal(room.data.farmToast,'')
  assert.equal(scroll.mock.callCount(),0)
})

test('flavoured workshop preserves grade, price, original stock and unfinished jobs', t => {
  const game = garden(t)
  const { room, wallet, act } = game
  const pairs = [
    ['presser','berryfruit','strawberryJam',14], ['presser','blueberry','blueberryJam',42],
    ['presser','peach','peachJam',40], ['presser','pineapple','pineappleJam',44],
    ['dairy','milk','milkCheese',16], ['dairy','goatMilk','goatCheese',32], ['dairy','richMilk','richCheese',70],
  ]
  stockFarm(game, { fruitJam:1, cheese:1, ...Object.fromEntries(pairs.map(([,key]) => [key,1])) }, {
    grades:{ blueberry:[0,1,0] }, works:{
      presser:{ output:'fruitJam', grade:1, end:0 }, dairy:{ output:'cheese', grade:3, end:0 },
    },
  })
  room.goFarm(event({ panel:'work' }))
  act('finish','presser')
  act('finish','dairy')
  assert.deepEqual(wallet().farm.grades.fruitJam,[1,0,0])
  assert.deepEqual(wallet().farm.grades.cheese,[0,0,1])
  for (const [id,input,output,price] of pairs) {
    const choice = room.data.machines.find(m => m.id === id).choices.find(c => c.input === input)
    assert.equal(choice.output,output)
    assert.equal(choice.price, input === 'blueberry' ? 105 : price)
    room.farmAction(event({ op:'process', id, input }))
    assert.equal(wallet().farm.bag[input],undefined)
    assert.equal(wallet().farm.works[id].output,output)
    t.mock.timers.tick(180000)
    act('finish',id)
    assert.equal(wallet().farm.bag[output],1)
  }
  assert.deepEqual(wallet().farm.grades.blueberryJam,[0,1,0])
  room.goFarm(event({ panel:'bag', store:'material' }))
  const sale = key => room.data.farmRows.find(row => row.id === key).sell
  assert.equal(sale('fruitJam'),28)
  assert.equal(sale('cheese'),24)
  assert.equal(sale('blueberryJam'),105)
})

test('flavoured batches mix jams by quality and price while the pie requires exact flavours', t => {
  const game = garden(t)
  const { room, act, wallet } = game
  stockFarm(game, { peach:4, milk:4, fruitJam:1, strawberryJam:1, blueberryJam:1, pineappleJam:1, milkCheese:1, flour:1 }, {
    made:{ shake:1, bread:1, pudding:1, cake:1 }, grades:{ blueberryJam:[0,1,0] }, xp:{ cook:92 },
  })
  room.goFarm(event({ panel:'cook' }))
  const row = id => room.data.farmRows.find(r => r.id === id)
  assert.equal(row('parfait').max,4)
  assert.match(row('parfait').info,/先用草莓酱/)
  act('cook','pie')
  assert.equal(wallet().farm.bag.pie,undefined)
  room.toggleFarm(event({ option:'best' }))
  assert.match(row('parfait').info,/先用蓝莓酱/)
  act('cook','parfait')
  assert.equal(wallet().farm.bag.blueberryJam,undefined)
  stockFarm(game,{ goatCheese:1 })
  act('cook','pie')
  assert.equal(wallet().farm.bag.pie,1)
  assert.equal(wallet().farm.bag.strawberryJam,undefined)
  assert.equal(wallet().farm.bag.milkCheese,1)
  assert.equal(row('pie').max,0)
  act('batch','parfait')
  room.changeAmount(event({ delta:1 }))
  assert.match(room.data.deal.info,/原味果酱.*菠萝酱/)
  room.confirmDeal()
  assert.equal(wallet().farm.bag.parfait,3)
  assert.equal(row('parfait').max,0)
  assert.equal(wallet().farm.bag.pineappleJam,undefined)
  assert.equal(wallet().farm.bag.fruitJam,undefined)
})

test('flavoured workshop orders pay for the exact mix of cheeses used', t => {
  const game = garden(t)
  const { room, wallet } = game
  t.mock.timers.setTime(new Date(1970,0,2,12).getTime())
  stockFarm(game, { milkCheese:1, goatCheese:1, richCheese:1 }, { xp:{trade:60} })
  room.goFarm(event({ panel:'order' }))
  const row = room.data.tickets[2]
  assert.equal(row.item,'cheese')
  assert.equal(row.have,3)
  assert.match(row.breakdown,/鲜奶酪.*羊奶酪/)
  room.farmAction(event({ op:'submit',id:'2',date:row.date }))
  assert.equal(wallet().balance,Math.round((16 + 32 + 90) * 1.1))
  assert.equal(wallet().farm.bag.richCheese,1)
  assert.equal(wallet().farm.bag.milkCheese,undefined)
  assert.equal(wallet().farm.bag.goatCheese,undefined)
})

test('fertilizer price and usage match the shop, confirmation and actual harvest', t => {
  const { room, act, deal, wallet } = garden(t, 100)
  const price = id => room.data.products.find(p => p.department === 'daily' && p.id === id).price
  assert.equal(price('feed'),28)
  assert.equal(price('enrich'),6)
  for (const c of room.data.seedChoices) {
    assert.equal(c.bags, c.rare ? 0 : Math.ceil(c.time * 2 / 3 / 180), c.id)
  }
  room.chooseSeed(event({ seed:'blueberry' }))
  act('plant')
  act('water')
  room.changePace(event({ pace:'slow' }))
  assert.match(room.data.plots[0].text,/催熟.*2 袋/)
  act('fertilize')
  assert.match(room.data.deal.label,/消耗 2 袋/)
  room.cancelDeal()
  assert.equal(wallet().farm.bag.feed,2)
  deal('fertilize')
  assert.equal(wallet().farm.bag.feed,undefined)
  t.mock.method(Math,'random',() => 0)
  act('harvest')
  const f = wallet().farm
  assert.equal(f.bag.blueberry,2)
  assert.equal(f.grades?.blueberry,undefined)
  assert.ok(!f.bag.snowBerrySeed)
  room.changePace(event({ pace:'quick' }))
  deal('buy','feed')
  assert.equal(wallet().balance,72)
  act('plant')
  act('water')
  act('fertilize')
  assert.equal(wallet().farm.bag.feed,1)
  assert.match(room.data.farmToast,/还差 1 袋/)
  assert.ok(!room.data.deal.op)
})

test('ripening follows remaining time on plots, in care and in the open confirmation', t => {
  const { room, act, wallet } = garden(t)
  room.chooseSeed(event({seed:'watermelon'}))
  assert.equal(room.data.activeSeed.price,20)
  act('plant')
  act('water')
  assert.equal(room.data.plots[0].countdown,'3:10')
  assert.equal(room.data.plots[0].text,'催熟 · 2 袋')
  t.mock.timers.tick(9000)
  act('care')
  assert.equal(room.data.deal.countdown,'3:01')
  assert.equal(room.data.deal.ripenBags,2)
  room.chooseCare(event({choice:'fertilize'}))
  assert.match(room.data.deal.label,/消耗 2 袋/)
  t.mock.timers.tick(1000)
  room.refreshPlots()
  assert.equal(room.data.plots[0].text,'催熟 · 1 袋')
  assert.equal(room.data.deal.countdown,'3:00')
  assert.match(room.data.deal.label,/消耗 1 袋/)
  room.confirmDeal()
  assert.equal(wallet().farm.bag.feed,1)
  assert.equal(room.data.plots[0].action,'harvest')
})

test('ripening rechecks the clock even when the timer is suspended, and enables affordable care', t => {
  const game = garden(t)
  const { room, act, wallet } = game
  stockFarm(game,{feed:1})
  room.chooseSeed(event({seed:'watermelon'}))
  act('plant')
  act('water')
  act('care')
  assert.match(room.data.deal.ripenHint,/还差 1 袋/)
  t.mock.timers.tick(10000)
  room.refreshPlots()
  assert.equal(room.data.deal.ripenBags,1)
  room.cancelDeal()
  stockFarm(game,{feed:2})
  t.mock.timers.setTime(9001)
  act('fertilize')
  assert.equal(room.data.deal.ripenBags,2)
  t.mock.timers.setTime(10000)
  room.confirmDeal()
  assert.equal(wallet().farm.bag.feed,1)
})

test('old watermelons keep their previous clocks and slow yield, with no extra bags', t => {
  const game = garden(t)
  const {room,act,wallet} = game
  const field = {id:'watermelon',planted:Date.now(),watered:true,fed:false}
  stockFarm(game,{}, {fields:[{...field,duration:270},{...field,duration:16200},field]})
  assert.deepEqual(room.data.plots.map(p=>p.countdown),['3:00','3小时','2:00'])
  assert.equal(room.data.plots[0].text,'催熟 · 1 袋')
  assert.equal(room.data.plots[1].action,'wait')
  t.mock.timers.setTime(10800000)
  act('harvest',null,1)
  assert.equal(wallet().farm.bag.watermelon,3)
})

test('fertilizer explains restricted plots and rejects an attempted bypass without charging', t => {
  const game = garden(t)
  const { room, act, wallet } = game
  for (const [id,duration,rich,why] of [
    ['berryfruit',5400,false,'慢养'], ['cucumber',11700,false,'慢养'],
    ['rainbowCorn',600,false,'稀有'], ['tomato',105,true,'品质肥'],
  ]) {
    stockFarm(game,{}, { fields:[{id, planted:Date.now(), duration, watered:true, fed:false, rich},null,null] })
    const plot = room.data.plots[0]
    assert.equal(plot.action,'wait')
    assert.ok(plot.text.includes(why))
    act('wait')
    assert.ok(room.data.farmToast.includes(why))
    const before = wallet()
    room.commitFarm({op:'fertilize',slot:0})
    assert.equal(wallet(),before)
  }
})

test('quality fertilizer can be applied up to the last second, and never after maturity', t => {
  const game = garden(t)
  const {room, act, wallet} = game
  stockFarm(game,{enrich:3})
  act('sowAll')
  act('care')
  room.chooseCare(event({choice:'enrich'}))
  assert.equal(wallet().farm.fields[0].watered,false)
  act('waterAll')
  t.mock.timers.tick(59000)
  act('care',null,1)
  room.chooseCare(event({choice:'enrich'}))
  assert.equal(room.data.plots[1].countdown,'0:01')
  assert.equal(wallet().farm.bag.enrich,1)
  const before = wallet()
  room.commitFarm({op:'enrich',slot:0})
  room.commitFarm({op:'fertilize',slot:1})
  act('care',null,2)
  t.mock.timers.tick(1000)
  room.chooseCare(event({choice:'enrich'}))
  assert.equal(wallet(),before)
  assert.equal(room.data.plots[2].action,'harvest')
})

test('batch ripening rounds each plot, excludes restricted plots and charges once at confirmation', t => {
  const game = garden(t)
  t.mock.timers.tick(60000)
  const {room, act, wallet} = game
  const field = {id:'berryfruit',duration:90,planted:Date.now(),watered:true,fed:false}
  stockFarm(game,{feed:3},{fields:[
    field,{...field,id:'watermelon',duration:285},{...field,planted:Date.now()-30000},
    {...field,watered:false},null,{...field,rich:true},{...field,fed:true},
    {...field,id:'snowBerry',duration:540},{...field,duration:5400},{...field,planted:Date.now()-60000}
  ]})
  const before = wallet()
  act('fertilizeAll')
  assert.deepEqual(room.data.deal.slots,[0,1,2])
  assert.equal(room.data.deal.bags,4)
  assert.equal(room.data.deal.after,-1)
  room.confirmDeal()
  assert.equal(wallet(),before)
  t.mock.timers.tick(1000)
  room.refreshPlots()
  assert.equal(room.data.deal.soon,1)
  assert.equal(room.data.deal.bags,3)
  assert.equal(room.data.deal.invalid,false)
  t.mock.timers.tick(9000)
  room.confirmDeal()
  room.confirmDeal()
  assert.equal(wallet().farm.rev,before.farm.rev+1)
  assert.equal(wallet().farm.bag.feed,1)
  assert.deepEqual(wallet().farm.fields.flatMap((p,i)=>p?.fed?[i]:[]),[0,1,6])
  assert.match(room.data.farmToast,/催熟 2 块地.*2 袋/)
})

test('batch ripening allows opting in to short timers, rejects stale quotes and skips ripe crops', t => {
  const game = garden(t)
  const {room, act, wallet, storage} = game
  act('plant')
  act('water')
  t.mock.timers.tick(51000)
  act('fertilizeAll')
  assert.ok(room.data.deal.invalid && room.data.deal.skipSoon)
  room.toggleSkipSoon()
  assert.equal(room.data.deal.bags,1)
  const w = structuredClone(wallet())
  w.farm.rev++
  storage.set(marketKey,w)
  room.confirmDeal()
  assert.equal(wallet(),w)
  act('fertilizeAll')
  room.toggleSkipSoon()
  room.confirmDeal()
  assert.equal(wallet().farm.bag.feed,1)
  act('fertilizeAll')
  assert.ok(!room.data.deal.op)
  act('plant',null,1)
  act('water',null,1)
  act('fertilizeAll')
  const before = wallet()
  t.mock.timers.tick(60000)
  room.confirmDeal()
  assert.equal(wallet(),before)
})

test('batch enrichment skips mature, forced, empty and enriched plots and charges only for those still growing', t => {
  const game = garden(t)
  const {room, act, wallet} = game
  const field = {id:'berryfruit',duration:90,planted:Date.now(),watered:true,fed:false}
  stockFarm(game,{enrich:2},{fields:[
    field,{...field,watered:false},null,{...field,rich:true},{...field,fed:true},{...field,id:'snowBerry',duration:32400}
  ]})
  act('enrichAll')
  assert.match(room.data.farmToast,/还差 1 袋/)
  assert.ok(!room.data.deal.op)
  assert.equal(wallet().farm.bag.enrich,2)
  stockFarm(game,{enrich:3})
  act('enrichAll')
  assert.equal(room.data.deal.bags,3)
  room.cancelDeal()
  assert.equal(wallet().farm.bag.enrich,3)
  act('enrichAll')
  t.mock.timers.tick(60000)
  room.confirmDeal()
  room.confirmDeal()
  assert.equal(wallet().farm.bag.enrich,1)
  assert.deepEqual(wallet().farm.fields.map(p=>!!p?.rich),[false,true,false,true,false,true])
  act('enrichAll')
  assert.ok(!room.data.deal.op)
  assert.equal(wallet().farm.bag.enrich,1)
  act('care',null,5)
  assert.equal(room.data.deal.rate,'6%')
})

test('later rounds accept quality fertilizer after ripening, preserve it across reload, then reset', t => {
  const game = garden(t)
  const {room, act, wallet, page} = game
  stockFarm(game,{grapeSeed:1,enrich:2},{xp:{grow:60}})
  room.chooseSeed(event({seed:'grape'}))
  act('plant')
  act('water')
  act('care')
  room.chooseCare(event({choice:'fertilize'}))
  room.confirmDeal()
  act('harvest')
  act('care')
  assert.match(room.data.deal.label,/第 2\/3 轮/)
  room.chooseCare(event({choice:'enrich'}))
  page.switchTab('home')
  page.visitFarm()
  assert.equal(room.farmSave.fields[0].rich,true)
  assert.match(room.data.plots[0].label,/✦/)
  t.mock.method(Math,'random',()=>.005)
  t.mock.timers.tick(wallet().farm.fields[0].duration*1000)
  act('harvest')
  assert.deepEqual(wallet().farm.grades.grape,[0,0,2])
  assert.ok(!wallet().farm.fields[0].rich)
  act('enrichAll')
  room.confirmDeal()
  assert.equal(wallet().farm.fields[0].rich,true)
  assert.equal(wallet().farm.bag.enrich,undefined)
})

test('quality fertilizer boosts legendary crops only for the treated round', t => {
  const game = garden(t)
  const { room, act, wallet } = game
  stockFarm(game,{ cucumberSeed:1, enrich:1 })
  room.chooseSeed(event({ seed:'cucumber' }))
  room.toggleFarm(event({ option:'rich' }))
  act('plant')
  t.mock.method(Math,'random',() => .005)
  t.mock.timers.tick(195000)
  act('harvest')
  assert.deepEqual(wallet().farm.grades.cucumber,[0,0,2])
  t.mock.timers.tick(195000)
  act('harvest')
  assert.equal(wallet().farm.bag.cucumber,4)
  assert.deepEqual(wallet().farm.grades.cucumber,[0,2,2])
  const { roll } = require('../components/room/progress')
  for (const slow of [false,true]) {
    for (const enriched of [false,true]) {
      const buckets = [0,0,0,0]
      for (let i = 0; i < 100; i++) {
        Math.random.mock.mockImplementation(() => (i + .5) / 100)
        buckets[roll(slow,0,enriched)]++
      }
      assert.deepEqual(buckets, slow ? (enriched ? [14,54,26,6] : [35,45,17,3])
        : (enriched ? [61,26,12,1] : [80,17,3,0]))
    }
  }
})

test('multi-round ripening charges per round, survives reload and resets growth and water', t => {
  const game = garden(t)
  const { room, act, wallet, page } = game
  stockFarm(game, { cucumberSeed:1, grapeSeed:1, peachSeed:1, feed:14 }, { xp:{grow:60} })
  t.mock.method(Math,'random',() => 0)
  let stock = 14
  for (const [seed, rounds, bags] of [['cucumber',2,1], ['grape',3,2], ['peach',3,2]]) {
    room.chooseSeed(event({ seed }))
    act('plant')
    for (let i = 1; i <= rounds; i++) {
      assert.equal(room.data.plots[0].action,'water')
      act('fertilize')
      assert.ok(!room.data.deal.op)
      act('water')
      act('fertilize')
      assert.ok(room.data.deal.label.includes('第 ' + i + '/' + rounds + ' 轮'))
      room.confirmDeal()
      stock -= bags
      page.switchTab('home')
      t.mock.timers.tick(1000)
      page.visitFarm()
      assert.equal(room.data.plots[0].action,'harvest')
      assert.equal(wallet().farm.bag.feed || 0,stock)
      act(i === 2 ? 'harvestAll' : 'harvest')
      const f = wallet().farm
      assert.equal(f.bag[seed],i * 2)
      assert.equal(f.grades?.[seed],undefined)
      assert.equal(f.bag.snowBerrySeed,undefined)
      if (i < rounds) {
        assert.equal(f.fields[0].round,i)
        assert.equal(f.fields[0].planted,Date.now())
        assert.equal(f.fields[0].fed,false)
        assert.equal(f.fields[0].watered,false)
      } else assert.equal(f.fields[0],null)
    }
  }
})

test('multi-round quality fertilizer blocks only the enriched round', t => {
  const game = garden(t)
  const { room, act, wallet } = game
  stockFarm(game,{ cucumberSeed:1, enrich:1 })
  room.chooseSeed(event({ seed:'cucumber' }))
  room.toggleFarm(event({ option:'rich' }))
  act('plant')
  act('water')
  assert.equal(room.data.plots[0].action,'wait')
  t.mock.timers.tick(130000)
  act('harvest')
  act('water')
  assert.equal(room.data.plots[0].action,'fertilize')
  act('fertilize')
  room.confirmDeal()
  assert.equal(wallet().farm.bag.feed,1)
})

test('shop and fair reject food purchases while old inventory keeps its recipes', t => {
  const game = garden(t,500)
  const {room, wallet, act} = game
  const ids = ['cake','pudding','cookie','apple','egg','boba','milk','cocoa','juice']
  stockFarm(game,Object.fromEntries(ids.map(id=>[id,1])))
  const before = wallet()
  for (const id of ids) {
    assert.ok(!room.data.products.some(p=>p.department === 'daily' && p.id === id))
    act('buy',id)
    assert.ok(!room.data.deal.op)
    room.commitFarm({op:'buy',id,qty:1})
    assert.equal(wallet(),before)
  }
  room.goFarm(event({panel:'bag',store:'drinks'}))
  for (const id of ['boba','cocoa','juice']) {
    assert.match(room.data.farmRows.find(r=>r.id === id).info,/厨房制作/)
  }
  act('cook','pudding')
  assert.equal(wallet().farm.bag.pudding,2)
  assert.equal(wallet().balance,500)
})

test('old apples stack with new harvests and only seeds can be purchased', t => {
  const game = garden(t,500)
  const { room, act, deal, wallet, page } = game
  stockFarm(game,{apple:1})
  assert.equal(new Set(room.data.seedGroups.flatMap(g => g.items.map(c => c.id))).size,22)
  deal('buy','apple')
  room.chooseSeed(event({seed:'apple'}))
  assert.equal(room.data.activeSeed.price,6)
  deal('restock','appleSeed')
  assert.equal(wallet().balance,494)
  assert.equal(room.data.activeSeed.price,6)
  act('plant')
  act('water')
  t.mock.timers.tick(120000)
  act('harvest')
  assert.equal(wallet().farm.bag.apple,3)
  assert.equal(wallet().farm.bag.appleSeed,undefined)
  act('cook','applemilk')
  page.switchTab('home')
  page.visitFarm()
  assert.equal(wallet().farm.bag.apple,2)
  assert.equal(wallet().farm.bag.applemilk,1)
})

test('drink crops can be grown, made into all three drinks and served from the original inventory', t => {
  const game = garden(t,500)
  const { room, act, deal, wallet, page } = game
  stockFarm(game,{milk:2,cocoa:1})
  for (const seed of ['orange','teaLeaf','cocoaBean','cassava']) {
    deal('restock',seed + 'Seed')
    act('plant')
    act('water')
    t.mock.timers.tick(120000)
    act('harvest')
    assert.equal(wallet().farm.bag[seed],2)
  }
  for (const id of ['juice','boba','cocoa']) act('cook',id)
  const {bag} = wallet().farm
  assert.equal(bag.cocoa,2)
  assert.equal(bag.juice,1)
  assert.equal(bag.boba,1)
  assert.equal(bag.milk,undefined)
  assert.equal(bag.orange,undefined)
  for (const id of ['teaLeaf','cocoaBean','cassava']) assert.equal(bag[id],1)
  act('feature','boba')
  act('openCafe')
  page.switchTab('home')
  page.visitFarm()
  assert.equal(room.data.cafe.dish,'boba')
  act('serve','boba')
  assert.equal(wallet().farm.bag.boba,undefined)
})

test('each animal has one special drop, sheep give fine wool and goats give cashmere', t => {
  const game = garden(t)
  const { act, wallet, room } = game
  t.mock.timers.setTime(500000)
  t.mock.method(Math, 'random', () => .01)
  const pen = { bond:24, daily:0, day:0, started:0, extra:false, duration:360 }
  stockFarm(game, {}, { barn:1, herd:{ sheep:{...pen}, goat:{...pen} } })
  act('collect','sheep')
  assert.equal(wallet().farm.bag.wool,1)
  assert.equal(wallet().farm.bag.fineWool,1)
  assert.equal(wallet().farm.bag.cashmere,undefined)
  act('collectAll')
  assert.equal(wallet().farm.bag.goatMilk,2)
  assert.equal(wallet().farm.bag.cashmere,1)
  assert.equal(wallet().farm.bag.alpineMilk,undefined)
  assert.deepEqual(room.data.animals.map(a=>a.special),['goldEgg','richMilk','jadeEgg','fineWool','wildHoney','cashmere','whiteTruffle'])
  room.goFarm(event({ panel:'bag', store:'animal' }))
  for (const key of ['cashmere','fineWool']) assert.equal(room.data.farmRows.find(x => x.id === key).use,'去织布')
  act('use','fineWool')
  assert.equal(room.data.farmPanel,'work')
})

test('ranch combines equal previews only when feeding makes no difference to the odds', t => {
  const game = garden(t)
  const {room} = game
  const hen = {started:null,extra:false,bond:20,day:0,daily:0,rounds:3}
  stockFarm(game,{wheat:1},{xp:{care:320},herd:{hen}})
  room.goFarm(event({panel:'ranch'}))
  const chicken = ()=>room.data.animals.find(a=>a.id==='hen')
  const [row] = chicken().oddsRows
  assert.equal(chicken().oddsRows.length,1)
  assert.equal(row.chance,12)
  assert.deepEqual(row.odds.map(o=>o.percent),[77,18.5,4.5,0])
  assert.equal(chicken().noLegend,true)
  room.changePace(event({pace:'slow'}))
  assert.equal(chicken().oddsRows[0].odds[3].percent,3)
  assert.equal(chicken().noLegend,false)
  stockFarm(game,{},{herd:{hen:{...hen,bond:10}}})
  assert.deepEqual(chicken().oddsRows.map(r=>r.chance),[0,8])
})

test('alpine cake uses plain goat cheese and retired dairy jobs can finish or refund but never restart',t=>{
  const game = garden(t)
  const {room,act,wallet} = game
  const P = require('../components/room/progress')
  stockFarm(game,{goatMilk:1,flour:1},{xp:{cook:60},works:{dairy:{
    output:'alpineCheese',grade:1,end:1000,queue:[{output:'alpineCheese',grade:2,end:181000}]
  }}})
  room.goFarm(event({panel:'work'}))
  assert.deepEqual(room.data.machines.find(m=>m.id==='dairy').choices.map(c=>c.input),['milk','goatMilk','richMilk'])
  act('cancelJob','dairy',1)
  assert.deepEqual(wallet().farm.grades.alpineMilk,[0,1,0])
  t.mock.timers.tick(1000)
  act('finish','dairy')
  assert.deepEqual(wallet().farm.grades.alpineCheese,[1,0,0])
  assert.equal(P.stock(wallet().farm.bag,'cheese'),1)
  room.farmAction(event({op:'process',id:'dairy',input:'alpineMilk'}))
  assert.equal(wallet().farm.works.dairy,null)
  room.goFarm(event({panel:'bag',store:'animal'}))
  assert.equal(room.data.farmRows.find(r=>r.id==='alpineMilk').use,undefined)
  act('use','goatMilk')
  assert.equal(room.data.farmPanel,'work')
  room.farmAction(event({op:'process',id:'dairy',input:'goatMilk'}))
  t.mock.timers.tick(180000)
  act('finish','dairy')
  room.goFarm(event({panel:'cook'}))
  const quote = room.data.farmRows.find(r=>r.id==='alpineCake').preview
  assert.deepEqual([quote.cost,quote.value,quote.profit],[50,84,34])
  act('cook','alpineCake')
  const {bag} = wallet().farm
  assert.equal(bag.alpineCake,1)
  for (const id of ['goatCheese','egg','flour']) assert.equal(bag[id],undefined)
  assert.equal(bag.alpineCheese,1)
  assert.equal(bag.alpineMilk,1)
})

test('workshop prices beat selling the same raw item at every grade', t => {
  const game = garden(t)
  const { room } = game
  room.goFarm(event({ panel:'work' }))
  const choices = () => room.data.machines.flatMap(m => m.choices)
  const inputs = choices().map(c => c.input)
  const bag = Object.fromEntries(inputs.map(id => [id,1]))
  for (const [grade, label] of ['普通','优良','精品','传说'].entries()) {
    const grades = grade ? Object.fromEntries(inputs.map(id => [id,[1,2,3].map(n => Number(n === grade))])) : {}
    stockFarm(game,bag,{grades})
    for (const row of choices()) {
      assert.equal(row.grade,label)
      assert.ok(row.price > row.raw, row.name + label)
      assert.equal(row.gain,row.price-row.raw)
    }
  }
})

test('loom preserves old jobs, separates fabrics and carries quality to the finished stock', t => {
  const game = garden(t)
  const { room, act, wallet } = game
  stockFarm(game,{ cloth:1, wool:1, fineWool:1, cashmere:1 }, {
    grades:{ fineWool:[1,0,0], cashmere:[0,0,1] },
    works:{ loom:{output:'cloth',grade:2,end:0} },
  })
  room.goFarm(event({panel:'work'}))
  act('finish','loom')
  assert.equal(wallet().farm.bag.cloth,2)
  assert.deepEqual(wallet().farm.grades.cloth,[0,1,0])
  const loom = () => room.data.machines.find(m => m.id === 'loom')
  for (const [input,output,price,grade] of [
    ['wool','cloth',32,0], ['fineWool','worsted',128,1], ['cashmere','cashmereCloth',550,3],
  ]) {
    const row = loom().choices.find(c => c.input === input)
    assert.equal(row.output,output)
    assert.equal(row.price,price)
    for (const icon of [input,row.icon]) assert.ok(existsSync(join(root,'assets/room',icon+'.png')))
    room.farmAction(event({ op:'process',id:'loom',input }))
    assert.equal(loom().icon,output)
    assert.equal(wallet().farm.works.loom.grade,grade)
    assert.equal(wallet().farm.bag[input],undefined)
    t.mock.timers.tick(240000)
    act('finish','loom')
    assert.equal(wallet().farm.bag[output],grade ? 1 : 3)
    if (grade) assert.equal(wallet().farm.grades[output][grade-1],1)
  }
  room.goFarm(event({panel:'journal'}))
  assert.equal(new Set(room.data.atlas.map(r=>r.id)).size,54)
  assert.equal(room.data.atlas.find(r=>r.id==='cashmereCloth').grade,'传说')
})

test('cloth workshop tickets count each piece once and pay for the actual fabrics', t => {
  const game = garden(t)
  const { room, wallet, act } = game
  t.mock.timers.setTime(new Date(1970,0,1,12).getTime())
  stockFarm(game,{ cloth:1, worsted:1, cashmereCloth:1 },{ xp:{trade:60} })
  act('use','worsted')
  const row = room.data.tickets[2]
  assert.equal(row.label,'任意布料')
  assert.equal(row.have,3)
  assert.match(row.breakdown,/普通羊毛布.*普通精纺羊毛布/)
  room.farmAction(event({op:'submit',id:'2',date:row.date}))
  assert.equal(wallet().balance,Math.round((32 + 85 + 90) * 1.1))
  assert.equal(wallet().farm.bag.cloth,undefined)
  assert.equal(wallet().farm.bag.worsted,undefined)
  assert.equal(wallet().farm.bag.cashmereCloth,1)
})

test('V2.29 mixed grades match the kitchen quote and cancelling protects all ingredients', t => {
  const game = garden(t)
  const {room,act,wallet} = game
  stockFarm(game,{berryfruit:2,milk:2},{grades:{milk:[0,0,1]}})
  room.goFarm(event({panel:'cook'}))
  const before = structuredClone(wallet())
  act('batch','shake')
  room.changeAmount(event({delta:1}))
  assert.match(room.data.deal.estimate,/普通 ×1、精品 ×1 · 卖 56 · 多卖 16/)
  const modal = t.mock.method(wx,'showModal',({success})=>success({confirm:false}))
  room.confirmDeal()
  assert.deepEqual(wallet(),before)
  modal.mock.restore()
  act('cook','shake')
  const quote = room.data.farmRows.find(r=>r.id === 'shake').preview
  assert.deepEqual([quote.value,quote.cost,quote.profit],[40,32,8])
  act('cook','shake')
  assert.equal(wallet().farm.bag.shake,2)
  assert.deepEqual(wallet().farm.grades.shake,[0,1,0])
})

test('V2.29 high quality feed is independent of cooking, survives reload and expires on collection', t => {
  const game = garden(t)
  const {room,act,wallet} = game
  stockFarm(game,{corn:2},{grades:{corn:[0,1,0]},herd:{cow:{started:null,extra:false}}})
  room.goFarm(event({panel:'ranch'}))
  room.toggleFarm(event({option:'feedBest'}))
  assert.equal(room.data.best,false)
  act('boost','cow')
  room.refreshFarm()
  assert.equal(room.farmSave.herd.cow.feedGrade,2)
  assert.equal(wallet().farm.bag.corn,1)
  t.mock.method(Math,'random',()=>.02)
  t.mock.timers.tick(180000)
  act('collect','cow')
  assert.deepEqual(wallet().farm.grades.milk,[0,0,5])
  assert.equal(wallet().farm.herd.cow.feedGrade,undefined)
  act('nurse','cow')
  t.mock.timers.tick(180000)
  act('collect','cow')
  assert.deepEqual(wallet().farm.grades.milk,[0,2,5])
})

test('V2.29 new tickets use eligible grades, require the whole bundle and survive reload', t => {
  const game = garden(t)
  const {room,wallet} = game
  t.mock.timers.setTime(new Date(1970,0,1,12).getTime())
  stockFarm(game,{milk:2,berryfruit:2,apple:1,flour:1},{grades:{milk:[0,1,0],berryfruit:[0,1,1]}})
  room.goFarm(event({panel:'order'}))
  const submit = id=>room.farmAction(event({op:'submit',id:String(id),date:0}))
  submit(5)
  assert.equal(wallet().farm.bag.apple,1)
  assert.equal(wallet().balance,0)
  submit(3)
  submit(4)
  assert.equal(wallet().balance,15+55+10+120)
  assert.equal(wallet().farm.bag.milk,1)
  assert.deepEqual(wallet().farm.grades.berryfruit,[0,1,0])
  stockFarm(game,{applePie:1})
  assert.equal(room.data.tickets[5].have,3)
  const price = room.data.tickets[5].pay
  submit(5)
  room.refreshFarm()
  submit(5)
  assert.equal(wallet().balance,200+price)
  assert.deepEqual(wallet().farm.requests.done,[3,4,5])
  for (const id of ['apple','flour','applePie']) assert.equal(wallet().farm.bag[id],undefined)
})

test('V2.29 tenth table rewards the requested legendary grade at four stars', t => {
  t.mock.method(Math, 'random', () => .99)
  const game = garden(t)
  const {room,act,wallet} = game
  stockFarm(game,{shake:1},{grades:{shake:[0,0,1]},rep:50,cafe:{served:9,income:0,dish:'shake',rug:false}})
  const row = room.data.cafe
  assert.equal(row.expert,true)
  assert.equal(row.likes,true)
  assert.equal(row.premium,14+18)
  act('serve','shake')
  assert.equal(wallet().balance,row.pay)
  assert.equal(wallet().farm.rep,50+row.gain)
})

test('V2.33.1 dairy previews account for affection, and slow feed odds include each special product',t=>{
  const game = garden(t)
  const {room,act,wallet} = game
  const pen = {started:null,extra:false,rounds:3,bond:10,day:0,daily:0}
  stockFarm(game,{carrot:1},{barn:1,xp:{care:320},grades:{carrot:[0,0,1]},
    herd:{cow:{...pen},goat:{...pen},hen:{...pen}}})
  room.goFarm(event({panel:'ranch'}))
  const row = id=>room.data.animals.find(a=>a.id === id)
  const amounts = id=>[row(id).freeAmount,row(id).cropAmount]
  for (const id of ['cow','goat']) assert.deepEqual(amounts(id),[3,6])
  assert.deepEqual(amounts('hen'),[2,4])
  room.changePace(event({pace:'slow'}))
  for (const id of ['cow','goat']) assert.deepEqual(amounts(id),[5,8])
  assert.deepEqual(amounts('hen'),[4,6])
  const odds = row('goat').oddsRows
  assert.deepEqual(odds.map(r=>r.chance),[0,8])
  assert.deepEqual(odds[1].odds.map(o=>o.percent),[7,56,28,9])
  act('boost','goat')
  room.changePace(event({pace:'quick'}))
  assert.equal(row('goat').chance,8)
  assert.equal(row('goat').amount,8)
  t.mock.method(Math,'random',()=>.07)
  t.mock.timers.setTime(3*hour)
  act('collect','goat')
  const {grades} = wallet().farm
  assert.deepEqual(grades.goatMilk,[0,0,8])
  assert.equal(grades.alpineMilk,undefined)
  assert.deepEqual(grades.cashmere,[0,0,1])
})

test('V2.33.1 former max skills resume, cap at 20 and workshop counts exact outputs across grades',t=>{
  const game = garden(t)
  const {room,wallet} = game
  const P = require('../components/room/progress')
  const {readFarm} = require('../components/room/farm')
  const f = readFarm({...wallet().farm,xp:{care:320}})
  assert.equal(P.skillRows(f).find(r=>r.id==='care').text,'320 / 420')
  for (const {id} of P.skillRows(f)) P.train(f,id,3000)
  assert.ok(P.skillRows(readFarm(f)).every(r=>r.lv===20 && r.text==='已满级'))
  stockFarm(game,{milkCheese:6,goatCheese:3},{xp:f.xp,grades:{milkCheese:[1,2,1]},
    works:{dairy:null},herd:{cow:{started:null,extra:false,rounds:3}}})
  room.goFarm(event({panel:'work'}))
  const dairy = ()=>room.data.machines.find(m=>m.id==='dairy')
  assert.deepEqual(dairy().choices.map(r=>r.productStock),[6,3,0])
  assert.equal(room.data.animals.find(a=>a.id==='cow').cropAmount,8)
  room.farmAction(event({op:'process',id:'dairy',input:'milk'}))
  assert.equal(wallet().farm.works.dairy.end,108000)
  t.mock.timers.tick(108000)
  game.act('finish','dairy')
  assert.equal(dairy().choices[0].productStock,7)
})

test('V2.33.1 counter receipts respect reserves and split an overnight shift by local day',t=>{
  const game = garden(t)
  const {room,act,wallet} = game
  const {readFarm} = require('../components/room/farm')
  t.mock.timers.setTime(new Date(2026,6,1,23,54).getTime())
  stockFarm(game,{bread:20,shake:15,pudding:5},{specials:['bread','shake'],
    cafe:{served:0,income:0,dish:'',rug:false,builds:['bar','case'],keep:{shake:3}}})
  room.goFarm(event({panel:'cafe'}))
  act('openCafe')
  for (const table of room.data.cafe.tables) act('recommend','bread',table.slot)
  act('startAuto')
  assert.deepEqual(room.data.cafe.stands.map(r=>r.autoCount),[12,0])
  component.pageLifetimes.hide.call(room)
  t.mock.timers.tick(480000)
  component.pageLifetimes.show.call(room)
  const {cafe} = room.data
  assert.equal(cafe.shift.served,4)
  assert.equal(cafe.shift.counterIncome,3*21)
  assert.equal(cafe.counterIncome,21)
  assert.equal(cafe.stands[0].sold,1)
  assert.equal(cafe.shift.total,wallet().balance)
  assert.deepEqual(readFarm(wallet().farm),wallet().farm)
})
