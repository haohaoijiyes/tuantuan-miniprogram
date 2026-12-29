// Local wall-clock dates keep a late-night entry on the day selected on the phone.
const storageKey = 'tuantuan.life'
const types = {
  meal: { label: '饮食', icon: 'room/rice' },
  water: { label: '喝水', icon: 'room/cup' },
  sleep: { label: '睡眠', icon: 'room/kitty-moon' },
  weight: { label: '体重', icon: 'room/scale' },
  mood: { label: '心情', icon: 'icons/happy' },
}
const meals = ['早餐', '午餐', '晚餐', '夜宵', '零食']
const pad = n => String(n).padStart(2, '0')
const dateOf = d => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
const timeOf = d => pad(d.getHours()) + ':' + pad(d.getMinutes())
const stamp = d => dateOf(d) + ' ' + timeOf(d)
const at = (date, time = '12:00') => new Date(date + 'T' + time + ':00')
const today = () => dateOf(new Date())
function shift(date, days) {
  const d = at(date)
  d.setDate(d.getDate() + days)
  return dateOf(d)
}
function valid(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(value) &&
    stamp(at(...value.split(' '))) === value
}
function minutes(start, end) {
  return (at(...end.split(' ')) - at(...start.split(' '))) / 60000
}
function duration(n) {
  return (n >= 60 ? Math.floor(n / 60) + '小时' : '') + (n % 60 ? n % 60 + '分' : '')
}

function readLife(value) {
  if (value === '') return { entries: [], sleepSince: '' }
  if (!value || !Array.isArray(value.entries) || (value.sleepSince !== '' && !valid(value.sleepSince))) {
    throw Error('Invalid diary')
  }
  const entries = value.entries.map(row => {
    const { id, kind, when, value, meal, start } = row
    if (typeof id !== 'string' || !id || !valid(when)) throw Error('Invalid record')
    if (kind === 'meal' && meals.includes(meal) && typeof value === 'string') return { id, kind, when, meal, value }
    if (kind === 'sleep' && valid(start) && start < when) return { id, kind, when, start }
    if (['weight', 'water'].includes(kind) && Number.isFinite(value) && value > 0) return { id, kind, when, value }
    throw Error('Unknown record')
  })
  return { entries, sleepSince: value.sleepSince }
}

// Only counts leave the diary. A sleep entry belongs to its wake date.
function achievementDays() {
  const days = { sleep:new Set(), promptSleep:new Set(), water:new Set(), mood:new Set(), meal:new Set() }
  const now = stamp(new Date())
  for (const { kind, when, id } of readLife(wx.getStorageSync(storageKey)).entries) {
    if (kind === 'weight' || when > now) continue
    const date = when.slice(0,10)
    days[kind].add(date)
    // Entry IDs are creation timestamps and stay unchanged through edits.
    if (kind === 'sleep' && /^\d+$/.test(id) && dateOf(new Date(Number(id))) === date) days.promptSleep.add(date)
  }
  const moods = wx.getStorageSync('tuantuan.moodRecords')
  if (moods !== '' && !Array.isArray(moods)) throw Error('Invalid moods')
  for (const entry of moods || []) {
    if (valid(entry.when) && entry.when <= now && entry.mood) days.mood.add(entry.when.slice(0,10))
  }
  return Object.fromEntries(Object.entries(days).map(([kind,dates]) => [kind,dates.size]))
}

function summary(rows) {
  let water = 0, sleep = 0, meals = 0, weight = null
  for (const r of rows) {
    if (r.kind === 'water') water += r.value
    if (r.kind === 'sleep') sleep += minutes(r.start, r.when)
    if (r.kind === 'meal') meals++
    if (r.kind === 'weight' && weight === null) weight = r.value
  }
  return { water, sleep, meals, weight, asleep: duration(sleep) || '—' }
}

// Keep the chart in the same proportions at any phone width. Gaps have no weight value.
function trend(days, date, metric) {
  const points = []
  for (let i = 0; i < 7; i++) {
    const key = shift(date, i - 6)
    const s = summary(days[key] || [])
    const value = metric === 'sleep' ? s.sleep / 60 : s[metric]
    points.push({ key, label: key.slice(5).replace('-', '/'), value })
  }
  const values = points.map(p => p.value).filter(v => v !== null)
  const min = metric === 'weight' && values.length ? Math.min(...values) - 1 : 0
  const max = Math.max(min + 1, ...values) + (metric === 'weight' ? 1 : 0)
  let previous
  points.forEach((point, i) => {
    point.display = point.value === null || point.value === 0 ? '·' : String(point.value)
    if (metric === 'sleep' && point.value) {
      point.display = point.value < 0.1 ? '<0.1' : String(Math.round(point.value * 10) / 10)
    }
    point.height = point.value ? 76 * (point.value - min) / (max - min) : 0
    if (metric === 'weight' && point.value !== null) {
      if (previous !== undefined) {
        const prior = points[previous]
        const dx = i - previous
        const dy = (prior.height - point.height) * 1.82 / 100
        prior.segment = 'width:' + Math.hypot(dx, dy) * 100 + '%;transform:rotate(' + Math.atan2(dy, dx) + 'rad)'
      }
      previous = i
    }
  })
  return points
}

function report(life, moods, choices, date, metric) {
  const days = {}
  const face = label => (choices.find(m => m.label === label) || { id: 'hug' }).id
  const rows = life.entries.concat(moods.map(m => ({ ...m, kind: 'mood' })))
  rows.sort((a, b) => b.when.localeCompare(a.when))
  for (const row of rows) {
    const day = row.when.slice(0, 10)
    if (!days[day]) days[day] = []
    days[day].push(row)
  }
  const first = date.slice(0, 7) + '-01'
  const month = at(first)
  const grid = []
  for (let i = 0; i < (month.getDay() + 6) % 7; i++) grid.push({ key: 'pad' + i })
  const now = today()
  for (let day = first; day.slice(0, 7) === first.slice(0, 7); day = shift(day, 1)) {
    const list = days[day] || []
    const mood = list.find(r => r.kind === 'mood')
    grid.push({ key: day, number: Number(day.slice(-2)), future: day > now, logged: !!list.length,
      face: mood ? face(mood.mood) : '', mood: mood ? mood.mood : '' })
  }
  const selected = days[date] || []
  const timeline = selected.map(r => {
    let title = types[r.kind].label, detail = '', icon = types[r.kind].icon
    if (r.kind === 'meal') { title = r.meal; detail = r.value }
    if (r.kind === 'water') title = '喝水 ' + r.value + ' ml'
    if (r.kind === 'weight') title = '体重 ' + r.value + ' kg'
    if (r.kind === 'sleep') {
      title = '睡了' + duration(minutes(r.start, r.when))
      detail = (r.start.slice(0, 10) === date ? '' : r.start.slice(5, 11)) + r.start.slice(11) + ' 至 ' + r.when.slice(11)
    }
    if (r.kind === 'mood') { title = r.mood; detail = r.text; icon = 'icons/' + face(r.mood) }
    return { key: r.kind + r.id, id: r.id, kind: r.kind, time: r.when.slice(11), title, detail, icon }
  })
  return { date, today: now, dayLabel: date === now ? '今天' : date === shift(now, -1) ? '昨天' : '补记',
    currentMonth: date.slice(0, 7) === now.slice(0, 7),
    monthLabel: month.getFullYear() + ' 年 ' + (month.getMonth() + 1) + ' 月',
    timeline, grid, totals: summary(selected), sleepSince: life.sleepSince, metric, points: trend(days, date, metric) }
}

const emptyForm = { id: '', kind: '', title: '', date: '', time: '', startDate: '', startTime: '', value: '', meal: '', mood: '' }
const data = {
  tab: 'home', catName:'小猫',
  tabs: [
    { id: 'home', label: '小屋', icon: 'room/cottage' },
    { id: 'kitten', label: '小猫', icon: 'room/kitty-icon' },
    { id: 'farm', label: '农场', icon: 'room/seedling' },
    { id: 'shop', label: '小铺', icon: 'room/luoluo' },
    { id: 'diary', label: '日记', icon: 'icons/book' },
    { id: 'review', label: '回顾', icon: 'room/calendar' },
  ],
  form: emptyForm, lifeReady: false, lifeError: '', hint: '', response: '', undoId: '',
  metrics: [{ id: 'water', label: '饮水 ml' }, { id: 'sleep', label: '睡眠 h' }, { id: 'weight', label: '体重 kg' }],
  weekdays: ['一','二','三','四','五','六','日'],
  meals, cups: [100, 200, 300, 500],
  shortcuts: ['meal', 'sleep', 'weight', 'mood'].map(id => ({ id, ...types[id] })),
  ...report({ entries: [], sleepSince: '' }, [], [], today(), 'water'),
}

function makeEntry(form, id) {
  const when = form.date + ' ' + form.time
  const kind = form.kind
  if (!valid(when) || when > stamp(new Date())) throw Error('请选择已经过去的日期和时间。')
  const value = form.value.trim()
  if (kind === 'meal') {
    if (!meals.includes(form.meal)) throw Error('请选择餐次。')
    if (!value) throw Error('写下团团吃了什么吧。')
    return { id, kind, when, meal: form.meal, value }
  }
  if (kind === 'sleep') {
    const start = form.startDate + ' ' + form.startTime
    if (!valid(start) || minutes(start, when) <= 0) throw Error('醒来时间要晚于入睡时间。')
    return { id, kind, when, start }
  }
  if (kind === 'water' && (!/^\d{1,5}$/.test(value) || Number(value) <= 0)) throw Error('请填写正整数毫升数。')
  if (kind === 'weight' && (!/^\d{1,3}(\.\d{1,2})?$/.test(value) || Number(value) <= 0)) throw Error('请填写有效体重，最多两位小数。')
  if (kind === 'mood') return { id, when, mood: form.mood, text: value }
  return { id, kind, when, value: Number(value) }
}

const methods = {
  onCatName(event) {
    const catName = event.detail.name
    this.setData({catName, tabs:this.data.tabs.map(t => t.id === 'kitten' ? {...t,label:catName} : t)})
  },
  navigate(event) { this.switchTab(event.currentTarget.dataset.tab) },
  visitCat() { this.switchTab('kitten') },
  visitHome() { this.switchTab('home') },

  shopTrip(event) {
    if (this.data.tab !== 'shop') return
    const { tab, design, product } = event.detail
    this.switchTab(tab)
    const room = this.selectComponent('#my-room')
    if (product) room.useProduct(product)
    if (design) room.openEditor('closet')
  },

  switchTab(tab) {
    if (tab === this.data.tab || !this.data.tabs.some(item => item.id === tab)) return
    const room = this.selectComponent && this.selectComponent('#my-room')
    const designing = room && ['closet', 'decor'].includes(room.data.mode)
    const proceed = () => {
      if (designing) room.cancelDesign()
      if (room && room.data.mode === 'kitten') room.closeCat()
      if (room && room.data.mode === 'farm') {
        room.stopFarm()
        room.setData({ mode: '' })
      }
      if (room && room.data.mode === 'shop') { room.cancelDeal(); room.setData({ mode: '' }) }
      if (room) { room.rest(); room.startDay(tab) }
      this.stopBreathing()
      this.setData({ tab, panel: '', form: emptyForm, hasKitten: !!(room && room.data.hasCat) })
      if (tab === 'farm' && room) room.openFarm()
      if (tab === 'shop' && room) room.openShop()
      if (tab === 'kitten' && room) room.openCat()
      if (tab === 'diary' || tab === 'review') {
        const date = this.data.lifeReady && this.data.date !== this.data.today ? this.data.date : today()
        this.openLife(date)
      }
      wx.pageScrollTo({ scrollTop: 0, duration: 0 })
    }
    if (designing || this.data.form.kind) {
      wx.showModal({ title: '放弃未保存的改动？', content: '切换页面会取消这次编辑。', confirmText: '放弃',
        success: r => { if (r.confirm) proceed() } })
    } else proceed()
  },

  openLife(date = today()) {
    this.loadRecords()
    try {
      if (!this.data.recordsReady) throw Error('Unreadable moods')
      this.life = readLife(wx.getStorageSync(storageKey))
      this.refreshDay(date, { lifeReady: true, hint: '', response: '', undoId: '' })
    } catch (error) {
      this.setData({ date, today: today(), lifeReady: false, lifeError: '读不到完整的本机记录，请保留原数据，稍后重试。' })
    }
  },

  retryLife() { this.openLife(this.data.date) },

  refreshDay(date, patch = {}) {
    const { records, choices, metric } = this.data
    this.setData({ ...report(this.life, records, choices, date, patch.metric || metric), lifeError: '', ...patch })
  },

  pickDay(event) {
    if (this.data.form.kind) return
    const { day, step, month } = event.currentTarget.dataset
    let date = day || (event.detail && event.detail.value)
    if (step) date = shift(this.data.date, Number(step))
    if (month) {
      const d = at(this.data.date.slice(0, 7) + '-01')
      d.setMonth(d.getMonth() + Number(month))
      date = dateOf(d)
    }
    if (!date || date > today() || date < '1900-01-01' || !valid(date + ' 12:00')) return
    this.refreshDay(date, { response: '', hint: '', undoId: '' })
  },

  changeMetric(event) {
    this.refreshDay(this.data.date, { metric: event.currentTarget.dataset.metric })
  },

  writeLife(next, date, hint, response = '', undoId = '') {
    if (!this.data.lifeReady) return
    try {
      // A second browser tab may have written a newer diary while this form was open.
      const stored = readLife(wx.getStorageSync(storageKey))
      if (JSON.stringify(stored) !== JSON.stringify(this.life)) {
        this.setData({ lifeError: '本机记录有更新，请重新打开日记后再修改。' })
        return
      }
      next = readLife(next)
      wx.setStorageSync(storageKey, next)
    } catch (error) {
      this.setData({ lifeError: '本机存储失败，改动未保存，请稍后重试。' })
      return
    }
    this.life = next
    this.refreshDay(date, { form: emptyForm, response, hint, undoId })
  },

  followToday() {
    if (this.data.date === this.data.today && this.data.date !== today()) {
      this.refreshDay(today(), { response: '', hint: '', undoId: '' })
    }
  },

  logWater(event) {
    this.followToday()
    const value = String(event.currentTarget.dataset.ml)
    this.saveLifeForm({ ...emptyForm, kind: 'water', value, date: this.data.date, time: timeOf(new Date()) })
  },

  toggleSleep() {
    const now = stamp(new Date())
    const start = this.life.sleepSince
    if (!start) {
      this.writeLife({ ...this.life, sleepSince: now }, today(), '晚安，团团。醒来后点「睡醒了」。', 'sleep')
      return
    }
    if (now <= start) {
      this.setData({ lifeError: '还不到一分钟，可以稍后再记或取消计时。' })
      return
    }
    this.saveLifeForm({ ...emptyForm, kind: 'sleep', startDate: start.slice(0, 10), startTime: start.slice(11),
      date: now.slice(0, 10), time: now.slice(11) }, true)
  },

  cancelSleep() {
    wx.showModal({ title: '取消这次睡眠计时？', content: '这段时间不会加入日记。', success: r => {
      if (r.confirm) this.writeLife({ ...this.life, sleepSince: '' }, this.data.date, '已取消计时。')
    } })
  },

  beginEntry(event) {
    const { kind, id } = event.currentTarget.dataset
    if (!types[kind] || !this.data.lifeReady) return
    if (!id) this.followToday()
    const row = id && (kind === 'mood' ? this.data.records : this.life.entries).find(r => r.id === id)
    if (id && !row) return
    const date = this.data.date
    const time = timeOf(new Date())
    const meal = meals[time < '10:00' ? 0 : time < '15:00' ? 1 : time < '21:00' ? 2 : 3]
    const form = { ...emptyForm, kind, title: types[kind].label, date, time, meal, mood: this.data.moodLabel,
      startDate: shift(date, -1), startTime: '23:00' }
    if (row) {
      form.id = row.id
      form.time = row.when.slice(11)
      if (kind === 'sleep') {
        form.startDate = row.start.slice(0, 10)
        form.startTime = row.start.slice(11)
      } else if (kind === 'mood') {
        form.mood = row.mood
        form.value = row.text || ''
      } else {
        form.value = String(row.value)
        if (kind === 'meal') form.meal = row.meal
      }
    }
    this.setData({ form, tab: 'diary', lifeError: '', hint: '', undoId: '', response: '', today: today() })
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },

  updateEntry(event) {
    const { field, option } = event.currentTarget.dataset
    const value = option || event.detail.value
    if (typeof value !== 'string' || !value && field !== 'value') return
    this.setData({ form: { ...this.data.form, [field]: value }, lifeError: '' })
  },

  cancelEntry() { this.setData({ form: emptyForm, lifeError: '' }) },
  submitEntry() { this.saveLifeForm(this.data.form) },

  saveLifeForm(form, waking = false) {
    if (!this.data.lifeReady || !types[form.kind]) return
    const { kind, date } = form
    const source = kind === 'mood' ? this.data.records : this.life.entries
    let id = Date.now()
    while (source.some(r => r.id === String(id))) id++
    let row
    try {
      row = makeEntry(form, form.id || String(id))
    } catch (error) {
      this.setData({ lifeError: error.message })
      return
    }
    const entries = [row, ...source.filter(r => r.id !== row.id)]
    if (kind === 'mood') {
      if (!this.writeRecords(entries, { recordMessage: '' })) {
        this.setData({ lifeError: this.data.recordMessage })
        return
      }
      this.refreshDay(date, { form: emptyForm, hint: '心情已记下。', response: 'mood' })
      return
    }
    if (kind === 'sleep' && !waking && this.life.sleepSince && row.when > this.life.sleepSince) {
      this.setData({ lifeError: '这段睡眠与计时重叠，请先结束或取消计时。' })
      return
    }
    if (kind === 'sleep' && entries.some(r => r !== row && r.kind === 'sleep' && row.start < r.when && r.start < row.when)) {
      this.setData({ lifeError: '这段睡眠与已有记录重叠，请检查时间。' })
      return
    }
    const hint = form.id ? '记录已更新。' : {
      meal: '小狮子也端起了饭碗！',
      water: (this.data.hasKitten ? this.data.catName + '陪你喝水啦！' : '团团喝水啦！') + ' +' + row.value + ' ml',
      sleep: '睡了' + (kind === 'sleep' ? duration(minutes(row.start, row.when)) : '') + '，记在醒来这天。',
      weight: '已记下体重。',
    }[kind]
    this.writeLife({ entries, sleepSince: waking ? '' : this.life.sleepSince }, date, hint,
      waking ? 'wake' : kind, !form.id && kind === 'water' ? row.id : '')
  },

  removeEntry(event) {
    const { kind, id } = event.currentTarget.dataset
    wx.showModal({ title: '删除这条记录？', content: '删除后会重新统计，当天的其他记录会保留。', confirmText: '删除',
      success: r => {
        if (!r.confirm) return
        if (kind === 'mood') {
          if (!this.writeRecords(this.data.records.filter(m => m.id !== id), { recordMessage: '' })) {
            return this.setData({ lifeError: this.data.recordMessage })
          }
          this.refreshDay(this.data.date, { hint: '已删除。', response: '', undoId: '' })
        } else this.eraseLife(id, '已删除。')
      } })
  },

  eraseLife(id, hint) {
    this.writeLife({ ...this.life, entries: this.life.entries.filter(row => row.id !== id) }, this.data.date, hint)
  },

  undoWater() {
    if (this.data.undoId) this.eraseLife(this.data.undoId, '已撤销这杯水。')
  },
}

module.exports = { data, methods, readLife, achievementDays, today, stamp, valid }
