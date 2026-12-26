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
    triggerEvent(name) {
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
  assert.equal(storage.get('tuantuan.accessory'), 'flower')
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
    for (const [, name] of markup.matchAll(/bind[\w:]+="(\w+)"/g)) {
      assert.equal(typeof methods[name], 'function', name)
    }
    for (const [, path] of markup.matchAll(/src="(\/assets\/[^"{]+)"/g)) {
      assert.ok(existsSync(join(root, path)), path)
    }
  }
})
