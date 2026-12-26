// Farm inventory and coins live together in tuantuan.market. All times are local device timestamps.
const crops = [
  { id: 'berryfruit', label: '草莓', time: 30, price: 0, sell: 2 },
  { id: 'tomato', label: '番茄', time: 60, price: 2, sell: 4 },
  { id: 'wheat', label: '小麦', time: 90, price: 3, sell: 5 },
  { id: 'corn', label: '玉米', time: 120, price: 4, sell: 7 },
  { id: 'watermelon', label: '西瓜', time: 180, price: 6, sell: 10 },
]
const supplies = [
  { id: 'cake', need: { berryfruit: 1, wheat: 1, egg: 1 }, category: 'sweet', label: '草莓蛋糕', price: 8, type: 'food' },
  { id: 'pudding', need: { egg: 1, milk: 1 }, category: 'sweet', label: '焦糖布丁', price: 5, type: 'food' },
  { id: 'cookie', need: { wheat: 1, egg: 1 }, category: 'sweet', label: '曲奇饼干', price: 3, type: 'food' },
  { id: 'apple', label: '脆苹果', price: 4, type: 'food' },
  { id: 'egg', sell: 2, label: '鸡蛋', price: 2, type: 'ingredient' },
  { id: 'boba', label: '珍珠奶茶', price: 7, type: 'drink' },
  { id: 'milk', sell: 3, label: '鲜牛奶', price: 3, type: 'drink' },
  { id: 'cocoa', label: '热可可', price: 5, type: 'drink' },
  { id: 'juice', label: '橙汁', price: 5, type: 'drink' },
  { id: 'feed', label: '肥料', price: 2, type: 'tool' },
  { id: 'planter', label: '花盆', price: 18, type: 'decor' },
  { id: 'mat', label: '野餐垫', price: 25, type: 'decor' },
]
const recipes = [
  { id: 'shake', category: 'drink', label: '草莓牛奶', need: { berryfruit: 1, milk: 1 }, type: 'drink', pay: 10 },
  { id: 'bread', category: 'meal', label: '香烤面包', need: { wheat: 2 }, type: 'food', pay: 16 },
  { id: 'omelet', category: 'meal', label: '番茄炒蛋', need: { tomato: 1, egg: 1 }, type: 'food', pay: 12 },
  { id: 'popcorn', category: 'sweet', label: '爆米花', need: { corn: 1 }, type: 'food', pay: 11 },
  { id: 'melonjuice', category: 'drink', label: '冰西瓜汁', need: { watermelon: 1 }, type: 'drink', pay: 15 },
  { id: 'chowder', category: 'meal', label: '玉米浓汤', need: { corn: 1, milk: 1 }, type: 'food', pay: 15 },
  { id: 'pancakes', category: 'sweet', label: '鲜奶松饼', need: { wheat: 1, egg: 1, milk: 1 }, type: 'food', pay: 17 },
  { id: 'applemilk', category: 'drink', label: '苹果奶昔', need: { apple: 1, milk: 1 }, type: 'drink', pay: 12 },
]
const seeds = crops.map(c => ({ id: c.id + 'Seed', label: c.label + '种子', price: c.price, icon: c.id, type: 'seed' }))
const catalog = [...crops.map(c => ({ ...c, type: c.id === 'wheat' ? 'ingredient' : 'food' })), ...recipes.map(r => ({ ...r, sell: r.pay - 3 })), ...supplies, ...seeds]
const byId = id => catalog.find(item => item.id === id)
const expansion = [30, 50, 70]
const tabs = [
  { id: 'land', label: '菜园', icon: 'seedling', tip: '离开也会长，成熟后不会枯萎。' },
  { id: 'ranch', label: '牧场', icon: 'cow', tip: '免费领养，离线也会生产，不会饿坏。' },
  { id: 'cook', label: '厨房', icon: 'pancakes', tip: '食材显示已有 / 所需，点缺料按钮去补齐。' },
  { id: 'outing', label: '野餐', icon: 'basket' },
  { id: 'bag', label: '背包', icon: 'rucksack', tip: '收获和料理都在这里，卖出可赚萝萝币。' },
  { id: 'fair', label: '集市', icon: 'apple', tip: '按份购买，买好的东西自动放入背包。' },
  { id: 'order', label: '订单', icon: 'wish', tip: '交单比直接卖更划算，不限时间。' },
]
const groups = [
  { id: 'grocer', label: '食材' }, { id: 'food', label: '美食' }, { id: 'drinks', label: '饮品' },
  { id: 'tools', label: '农资' }, { id: 'decor', label: '布置' },
]
const all = { id: 'all', label: '全部' }
const filters = {
  bag: [all, ...groups],
  fair: groups,
  cook: [all, { id: 'ready', label: '可做' }, { id: 'meal', label: '主食' },
    { id: 'sweet', label: '甜点' }, { id: 'drink', label: '饮品' }],
}
function groupOf(item) {
  if (item.time || ['milk', 'egg', 'apple'].includes(item.id)) return 'grocer'
  return { drink: 'drinks', food: 'food', decor: 'decor' }[item.type] || 'tools'
}

const animals = [
  { id: 'hen', label: '小母鸡', output: 'egg', seconds: 60, staple: '谷粒', crop: 'wheat', collect: '捡蛋' },
  { id: 'cow', label: '小奶牛', output: 'milk', seconds: 120, staple: '牧草', crop: 'corn', collect: '挤奶' },
]
function animalState(animal, pen, now) {
  if (!pen) return { stage: 'empty' }
  if (pen.started === null) return { stage: 'idle' }
  const duration = animal.seconds / (pen.extra ? 2 : 1)
  const left = Math.max(0, duration - Math.floor(Math.max(0, now - pen.started) / 1000))
  return { stage: left ? 'waiting' : 'ready', left, amount: pen.extra ? 3 : 1,
    progress: Math.floor(100 * (duration - left) / duration) }
}
function livestock(f, now) {
  return animals.map(a => ({
    ...a, ...animalState(a, f.herd && f.herd[a.id], now),
    product: byId(a.output).label, stock: f.bag[a.output] || 0,
    cropLabel: byId(a.crop).label, available: f.bag[a.crop] || 0,
  }))
}
function readHerd(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid herd')
  const herd = {}
  for (const id of Object.keys(value)) {
    if (!animals.some(a => a.id === id)) throw Error('Invalid animal')
    const { started, extra } = value[id]
    if (typeof extra !== 'boolean' || (started === null ? extra : !Number.isSafeInteger(started) || started < 0)) {
      throw Error('Invalid feed time')
    }
    herd[id] = { started, extra }
  }
  return herd
}
const orders = [...crops.map(c => ({ id: c.id, qty: 2, pay: 2 * c.sell + 4 })),
  ...recipes.map(c => ({ id: c.id, qty: 1, pay: c.pay }))]
const draw = list => list[Math.floor(Math.random() * list.length)]
const positive = n => Number.isSafeInteger(n) && n > 0
function initial() {
  return {
    rev: 0, fields: [null, null, null], order: draw(crops).id, mat: false, planter: false, traded: false,
    bag: { berryfruitSeed: 3, tomatoSeed: 2, wheatSeed: 2, cornSeed: 1, watermelonSeed: 1, feed: 2, milk: 1, egg: 1 },
  }
}
function readFarm(f) {
  if (!f || !Number.isSafeInteger(f.rev) || f.rev < 0 || !Array.isArray(f.fields) ||
      f.fields.length < 3 || f.fields.length > 6 || !orders.some(o => o.id === f.order) ||
      !f.bag || typeof f.bag !== 'object' || Array.isArray(f.bag) ||
      ![f.mat, f.planter, f.traded].every(v => typeof v === 'boolean')) throw Error('Invalid farm')
  const bag = {}
  for (const id of Object.keys(f.bag)) {
    const item = byId(id)
    if (!item || !positive(f.bag[id]) || (item.type === 'decor' && f.bag[id] !== 1)) throw Error('Invalid inventory')
    bag[id] = f.bag[id]
  }
  if ((f.mat && !bag.mat) || (f.planter && !bag.planter)) throw Error('Missing decor')
  const fields = f.fields.map(field => {
    if (field === null) return null
    const { id, planted, watered, fed } = field
    if (!crops.some(c => c.id === id) || !Number.isSafeInteger(planted) || planted < 0 ||
        typeof watered !== 'boolean' || typeof fed !== 'boolean' || (fed && !watered)) throw Error('Invalid field')
    return { id, planted, watered, fed }
  })
  const farm = { rev: f.rev, bag, fields, order: f.order, mat: f.mat, planter: f.planter, traded: f.traded }
  // Keep older backups byte-for-field compatible until the first adoption.
  if (f.herd !== undefined) farm.herd = readHerd(f.herd)
  return farm
}

function remaining(field, now) {
  if (field.fed) return 0
  const duration = byId(field.id).time * (field.watered ? 2 / 3 : 1)
  return Math.max(0, Math.ceil(duration - Math.max(0, now - field.planted) / 1000))
}
function plots(f, now) {
  return f.fields.map((field, slot) => {
    if (!field) return { slot, action: 'plant', icon: 'seedling', label: '空地', text: '＋ 播种' }
    const seconds = remaining(field, now)
    const action = seconds === 0 ? 'harvest' : field.watered ? 'fertilize' : 'water'
    return { slot, action, icon: field.id, label: byId(field.id).label,
      text: seconds ? seconds + '秒 · ' + (field.watered ? '施肥' : '浇水') : '收获 ×2' }
  })
}
function ingredients(item, bag) {
  return Object.keys(item.need).map(id => byId(id).label + ' ' + (bag[id] || 0) + '/' + item.need[id]).join('  ·  ')
}
const notes = { feed: '浇水后使用，立刻成熟', planter: '装点菜园，也可放进小屋', mat: '解锁野餐，还能摆在菜园', egg: '牧场产出 · 可做甜点', milk: '牧场产出 · 可做饮品', wheat: '可喂鸡或做面包', corn: '可喂牛或做浓汤', apple: '可做苹果奶昔' }
function source(id) {
  if (byId(id).time) return { target: 'land', seed: id, link: '去种' + byId(id).label }
  if (id === 'apple') return { target: 'fair', link: '去买苹果' }
  return { target: 'ranch', link: id === 'milk' ? '去挤奶' : '去捡蛋' }
}
function rows(f, panel, filter, previous) {
  if (!filters[panel]) return []
  const result = []
  for (const item of catalog) {
    const { id, type, label, sell, price } = item
    const count = f.bag[id] || 0
    const row = { id, label, icon: item.icon || id, count }
    if (panel === 'bag' && count) {
      if (filter !== 'all' && groupOf(item) !== filter) continue
      if (sell) row.sell = sell
      row.info = notes[id] || (item.need ? '手作料理' : type === 'seed' ? '可在菜园播种' : item.time ? '自家收成' : '集市好物')
      if (type === 'drink' || type === 'food') row.use = type === 'drink' ? '喝掉' : '吃掉'
      if (type === 'decor') row.use = f[id] ? '收起' : '摆上'
      if (type === 'seed') row.use = '去种'
      if (type === 'tool') row.use = '去施肥'
      if (type === 'ingredient') row.use = '去做饭'
    } else if (panel === 'fair' && (seeds.includes(item) || supplies.includes(item))) {
      if (filter !== groupOf(item)) continue
      row.info = notes[id] || (type === 'seed' ? byId(item.icon).time + ' 秒成熟' : '买好后去背包享用')
      row.price = price
      row.owned = type === 'decor' && count > 0
    } else if (panel === 'cook' && item.need) {
      const missing = Object.keys(item.need).find(key => (f.bag[key] || 0) < item.need[key])
      if (filter === 'ready' ? missing : filter !== 'all' && filter !== item.category) continue
      row.info = ingredients(item, f.bag)
      row.canCook = !missing
      if (missing) Object.assign(row, source(missing))
    } else continue
    result.push(row)
  }
  if (panel === 'cook' && filter !== 'ready') {
    // Rank once when opening a category. Using up ingredients should not move the tapped recipe.
    if (previous.length) {
      const order = previous.map(row => row.id)
      result.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    } else result.sort((a, b) => Number(b.canCook) - Number(a.canCook))
  }
  return result
}

const data = {
  farmTabs: tabs, stores: [], farmPanel: 'land', store: 'all', animals: [], ranchReady: false, farmTip: '', seed: 'berryfruit', seedChoices: [],
  plots: [], farmRows: [], cookToast: '', expansion: 0, fertilizer: 0, farmNote: '', picnic: false, flowers: false,
  matPrice: byId('mat').price, hasMat: false, provisions: [], plates: ['', '', ''], selectedPlate: -1, diner: '', biteIcon: 'treat',
  picnicLine: '', picnicTrick: '', plateSlots: [0, 1, 2],
  order: { icon: 'berryfruit' }, deal: { icon: 'feed' }, tasting: '', serving: 'milk',
}
function view(f, panel, shop, previous) {
  const request = orders.find(o => o.id === f.order)
  const now = Date.now()
  const herd = livestock(f, now)
  const requested = byId(request.id)
  const ready = herd.some(a => a.stage === 'ready')
  const tip = tabs.find(t => t.id === panel).tip || ''
  return {
    farmTip: panel === 'ranch' && ready ? '有新鲜的收获啦，点金色按钮收进背包。' : tip,
    stores: filters[panel] || [],
    animals: herd, ranchReady: ready,
    plots: plots(f, now), expansion: expansion[f.fields.length - 3] || 0, fertilizer: f.bag.feed || 0,
    seedChoices: crops.map(c => ({ ...c, count: f.bag[c.id + 'Seed'] || 0 })),
    order: { ...request, recipe: !!requested.need, category: requested.category || '', icon: request.id, label: requested.label, count: f.bag[f.order] || 0 },
    hasMat: !!f.bag.mat,
    provisions: panel === 'outing' ? catalog.filter(item => ['drink', 'food'].includes(item.type) && f.bag[item.id])
      .map(item => ({ id: item.id, label: item.label, count: f.bag[item.id] })) : [],
    farmRows: rows(f, panel, shop, previous), picnic: f.mat, flowers: f.planter,
  }
}

function add(bag, id, n) {
  const next = (bag[id] || 0) + n
  if (next < 0 || !Number.isSafeInteger(next)) throw Error('Invalid amount')
  if (next) bag[id] = next
  else delete bag[id]
}

// Returns a short reason for a rejected action. Only successful changes are persisted.
function apply(w, action, now) {
  const f = w.farm
  const { id, op, slot, qty } = action
  const item = byId(id)
  const bag = f.bag
  const field = f.fields[slot]
  if (['adopt', 'nurse', 'boost', 'collect'].includes(op)) {
    const animal = animals.find(a => a.id === id)
    if (!animal) return '请先选一只小动物。'
    const pen = f.herd && f.herd[id]
    const { stage, amount } = animalState(animal, pen, now)
    if (op === 'adopt') {
      if (pen) return '已经住进牧场啦。'
      if (!f.herd) f.herd = {}
      f.herd[id] = { started: null, extra: false }
    } else if (op === 'collect') {
      if (stage !== 'ready') return '还没有可以收取的产物。'
      add(bag, animal.output, amount)
      pen.started = null
      pen.extra = false
    } else {
      if (stage !== 'idle') return '请先领养，或等这一轮收获。'
      if (op === 'boost') {
        if (!bag[animal.crop]) return '作物不够，也可以免费喂食。'
        add(bag, animal.crop, -1)
      }
      pen.started = now
      pen.extra = op === 'boost'
    }
  } else if (op === 'plant') {
    if (field !== null || !item || !item.time) return '请选择空地和种子。'
    if (bag[id + 'Seed']) add(bag, id + 'Seed', -1)
    else if (item.price) return '种子用完啦，到集市的「农资」补货吧。'
    f.fields[slot] = { id, planted: now, watered: false, fed: false }
  } else if (['harvest', 'water', 'fertilize'].includes(op)) {
    if (!field) return '这块地还没播种。'
    const ready = remaining(field, now) === 0
    if (op === 'harvest') {
      if (!ready) return '还在长，再等等。'
      add(bag, field.id, 2)
      f.fields[slot] = null
    } else if (ready) return '成熟啦，直接收获吧！'
    else if (op === 'water' && !field.watered) field.watered = true
    else if (op === 'fertilize' && field.watered) {
      if (!bag.feed) return '没有肥料了。可以等它长大，或去集市买。'
      add(bag, 'feed', -1)
      field.fed = true
    } else return '这块地已经变了，请再看一眼。'
  } else if (op === 'expand') {
    const price = expansion[f.fields.length - 3]
    if (!price || w.balance < price) return '萝萝币不够，先卖些收成吧。'
    w.balance -= price
    f.fields.push(null)
  } else if (op === 'buy' || op === 'sell') {
    if (!item || !positive(qty) || qty > 99) return '请检查数量。'
    if (op === 'buy') {
      if (!seeds.includes(item) && !supplies.includes(item)) return '这里没有这件商品。'
      if (item.type === 'decor' && (bag[id] || qty !== 1)) return '日用品只需一件。'
      if (w.balance < item.price * qty) return '萝萝币不够，先卖些收成吧。'
      add(bag, id, qty)
      w.balance -= item.price * qty
    } else {
      if (!item.sell || !(bag[id] >= qty)) return '背包里的数量不够。'
      add(bag, id, -qty)
      w.balance += item.sell * qty
    }
  } else if (op === 'cook') {
    if (!item || !item.need) return '找不到这份食谱。'
    const keys = Object.keys(item.need)
    if (keys.some(k => !(bag[k] >= item.need[k]))) return '材料还不够，去种点菜或逛逛集市吧。'
    for (const k of keys) add(bag, k, -item.need[k])
    add(bag, id, 1)
  } else if (op === 'share') {
    if (!bag.mat || !item || !bag[id] || !['food', 'drink'].includes(item.type)) return '背包已变化，请重新摆盘。'
    add(bag, id, -1)
  } else if (op === 'use') {
    if (!item || !bag[id]) return '背包里没有这件物品。'
    if (item.type === 'decor') f[id] = !f[id]
    else if (['food', 'drink'].includes(item.type)) add(bag, id, -1)
    else return '请选择能直接使用的物品。'
  } else if (op === 'deliver' || op === 'skip') {
    const request = orders.find(o => o.id === id)
    if (!request || id !== f.order) return '订单已更新。'
    if (op === 'deliver') {
      if (!(bag[id] >= request.qty)) return '还没凑齐，等准备好再来吧。'
      add(bag, id, -request.qty)
      w.balance += request.pay
    }
    f.order = draw(orders.filter(o => o.id !== id)).id
  } else return '请重新选择。'
  if (!Number.isSafeInteger(w.balance)) throw Error('Invalid balance')
  if (['sell', 'deliver', 'expand'].includes(op) || (op === 'buy' && item.price > 0)) f.traded = true
  f.rev++
  return ''
}

const methods = {
  clearOuting() {
    clearTimeout(this.picnicTimer)
    this.setData({ plates: ['', '', ''], selectedPlate: -1, diner: '', picnicLine: '', picnicTrick: '' })
  },
  canPicnic() {
    return this.data.mode === 'farm' && this.data.farmPanel === 'outing' && !this.data.walletError &&
      this.data.hasMat && !this.data.deal.op && !this.data.diner
  },
  packDish(event) {
    if (!this.canPicnic()) return
    const item = byId(event.currentTarget.dataset.dish)
    if (!item || !['food', 'drink'].includes(item.type)) return
    const plates = this.data.plates.slice()
    const i = plates.indexOf('')
    if (i === -1) return this.setData({ picnicLine: '盘子满啦，点选中的食物可以收回。' })
    if (plates.filter(id => id === item.id).length >= (this.farmSave.bag[item.id] || 0)) {
      return this.setData({ picnicLine: '这份已经装盘啦，点伙伴开吃吧。' })
    }
    plates[i] = item.id
    this.setData({ plates, selectedPlate: i, picnicLine: item.label + '摆好啦，点团团或小狮子。' })
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },
  chooseDish(event) {
    if (!this.canPicnic()) return
    const i = Number(event.currentTarget.dataset.plate)
    const plates = this.data.plates.slice()
    if (!plates[i]) return this.setData({ picnicLine: '点下方的食物，放进空盘子里。' })
    if (i === this.data.selectedPlate) {
      plates[i] = ''
      this.setData({ plates, selectedPlate: plates.findIndex(Boolean), picnicLine: '收好啦，食物还在背包里。' })
    } else {
      this.setData({ selectedPlate: i, picnicLine: byId(plates[i]).label + '给谁吃呢？' })
    }
  },
  shareDish(event) {
    if (!this.canPicnic()) return
    const who = event.currentTarget.dataset.diner
    if (!['bunny', 'lion', 'kitty'].includes(who) || (who === 'kitty' && !this.data.hasCat)) return
    const plates = this.data.plates.slice()
    const i = this.data.selectedPlate
    const id = plates[i]
    let line, trick = '', icon = 'treat'
    if (who === 'kitty') {
      trick = Math.random() < .5 ? 'hide' : 'purr'
      line = trick === 'hide' ? '小乖叼着猫条钻进篮子啦！' : '小乖吃着猫条，呼噜噜～'
    } else {
      if (!id) return this.setData({ picnicLine: '先从下方挑一样好吃的吧。' })
      if (!this.commitFarm({ op: 'share', id })) return
      const item = byId(id)
      icon = id
      plates[i] = ''
      trick = item.type === 'drink' ? 'gulp' : Math.random() < .4 ? 'sneaky' : 'yum'
      line = who === 'bunny' ? '团团最喜欢' + item.label + '啦！' : '小狮子把' + item.label + '一扫而光！'
      if (trick === 'sneaky') line = who === 'bunny' ? '小狮子凑过来，偷偷蹭了一口！' : '小狮子一口吞掉，假装没吃过～'
    }
    this.setData({ diner: who, picnicTrick: trick, picnicLine: line, biteIcon: icon, plates, selectedPlate: plates.findIndex(Boolean) })
    this.picnicTimer = setTimeout(() => this.setData({ diner: '', picnicTrick: '' }), 1900)
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },
  openFarm() {
    this.setData({ mode: 'farm', farmPanel: 'land', store: 'all', farmNote: '选好种子，点空地播种吧。', seed: 'berryfruit' })
    this.resumeFarm()
  },
  resumeFarm() {
    clearInterval(this.plotTimer)
    this.refreshFarm()
    if (this.data.farmPanel === 'land' && this.data.plots.some(p => p.action === 'harvest')) {
      this.setData({ farmNote: '有作物成熟啦，点金色地块收获。' })
    }
    this.plotTimer = setInterval(() => this.refreshPlots(), 1000)
  },
  refreshFarm() {
    this.updateWallet(w => {
      if (w.farm) return false
      w.farm = initial()
      return true
    })
  },
  refreshPlots() {
    if (this.data.deal.op || this.data.walletError || !this.farmSave) return
    const now = Date.now()
    if (this.farmSave.herd) {
      const herd = livestock(this.farmSave, now)
      const ranchReady = herd.some(a => a.stage === 'ready')
      const showing = this.data.farmPanel === 'ranch'
      if (ranchReady !== this.data.ranchReady || (showing && herd.some((a, i) => a.left !== this.data.animals[i].left))) {
        const update = { animals: herd, ranchReady }
        if (showing && ranchReady && !this.data.ranchReady) update.farmNote = '有新鲜的收获啦，点金色按钮收进背包。'
        this.setData(update)
      }
    }
    if (this.data.farmPanel !== 'land') return
    const next = plots(this.farmSave, now)
    const previous = this.data.plots
    if (next.some((p, i) => p.action === 'harvest' && previous[i].action !== 'harvest')) {
      this.setData({ plots: next, farmNote: '有作物成熟啦，点金色地块收获。' })
    } else if (next.some((p, i) => p.text !== previous[i].text)) this.setData({ plots: next })
  },
  stopFarm() {
    this.clearOuting()
    clearInterval(this.plotTimer)
    clearTimeout(this.tasteTimer)
    clearTimeout(this.cookTimer)
    this.setData({ tasting: '', cookToast: '', deal: data.deal })
  },
  farmView(f) {
    this.farmSave = f
    return view(f, this.data.farmPanel, this.data.store, this.data.farmRows)
  },
  goFarm(event) {
    const { panel, store, sow: seed } = event.currentTarget.dataset
    const target = panel || this.data.farmPanel
    if (!tabs.some(t => t.id === target)) return
    const choices = filters[target] || []
    if (store && !choices.some(t => t.id === store)) return
    if (this.data.farmPanel === 'outing' && target !== 'outing') this.clearOuting()
    const patch = { farmPanel: target, store: store || (choices.length ? choices[0].id : 'all'),
      farmNote: '', cookToast: '', farmRows: [], deal: data.deal, tasting: '' }
    if (target === 'land' && crops.some(c => c.id === seed)) {
      patch.seed = seed
      patch.farmNote = '已选' + byId(seed).label + '种子，点空地播种。'
    }
    this.setData(patch)
    this.refreshFarm()
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },
  petAnimal(event) {
    const id = event.currentTarget.dataset.animal
    const animal = this.data.animals.find(a => a.id === id)
    if (!animal) return
    const line = animal.stage === 'empty' ? '领养后就可以喂食啦。' :
      id === 'hen' ? '咯咯哒，小母鸡歪着头看团团。' : '哞～奶牛把鼻尖凑到团团手心。'
    this.setData({ farmNote: line })
  },
  chooseSeed(event) {
    const id = event.currentTarget.dataset.seed
    if (!crops.some(c => c.id === id)) return
    const crop = byId(id)
    this.setData({ seed: id, farmNote: crop.label + ' · ' + crop.time + ' 秒成熟，每块地收 2 个。' })
  },
  farmAction(event) {
    if (!this.farmSave || this.data.mode !== 'farm' || this.data.walletError || this.data.deal.op) return
    const { op, id, slot } = event.currentTarget.dataset
    const item = byId(id)
    if (op === 'use' && item && ['seed', 'ingredient', 'tool'].includes(item.type)) {
      this.goFarm({ currentTarget: { dataset: { panel: item.type === 'ingredient' ? 'cook' : 'land' } } })
      if (item.type === 'seed') this.setData({ seed: item.icon })
      if (item.type === 'tool') this.setData({ farmNote: '点已浇水的地块施肥，可以立刻成熟。' })
      return
    }
    if (op === 'plant') return this.commitFarm({ op, id: this.data.seed, slot: Number(slot) })
    if (op === 'fertilize' && !this.farmSave.bag.feed) return this.commitFarm({ op, slot: Number(slot) })
    if (['buy', 'sell', 'expand', 'fertilize'].includes(op)) {
      const sell = op === 'sell', expand = op === 'expand', feed = op === 'fertilize'
      if (sell && (!item || !item.sell || !this.farmSave.bag[id])) return
      if (op === 'buy' && !seeds.includes(item) && !supplies.includes(item)) return
      if (expand && !this.data.expansion) return
      const unit = expand ? this.data.expansion : feed ? 0 : sell ? item.sell : item.price
      const max = expand || feed || item.type === 'decor' ? 1 : sell ? Math.min(99, this.farmSave.bag[id]) : 99
      this.setData({ deal: { op, id: id || '', slot: Number(slot || 0), unit, max, total: unit, qty: 1,
        rev: this.farmSave.rev, icon: expand ? 'seedling' : feed ? 'feed' : item.icon || id,
        label: expand ? '扩建一块地' : feed ? '用 1 袋肥料立刻催熟？' : (sell ? '卖给小狮子 · ' : '购买 · ') + item.label,
        button: expand ? '扩建' : feed ? '施肥' : sell ? '出售' : '购买' } })
      return
    }
    this.commitFarm({ op, id, slot: Number(slot) })
  },
  changeAmount(event) {
    const d = this.data.deal
    const qty = Math.max(1, Math.min(d.max, d.qty + Number(event.currentTarget.dataset.delta)))
    this.setData({ deal: { ...d, qty, total: d.unit * qty } })
  },
  cancelDeal() { this.setData({ deal: data.deal }) },
  confirmDeal() {
    const d = this.data.deal
    if (!d.op) return
    this.cancelDeal()
    this.commitFarm(d)
  },
  commitFarm(action) {
    const { op, id, slot, qty } = action
    const prev = this.farmSave
    const item = byId(id)
    let error = ''
    const saved = this.updateWallet(w => {
      if (!w.farm || w.farm.rev !== (action.rev === undefined ? prev.rev : action.rev)) {
        error = '农场刚刚有变化，已刷新，请再试一次。'
        return false
      }
      error = apply(w, action, Date.now())
      return !error
    })
    if (op === 'share') {
      if (error) {
        this.clearOuting()
        this.setData({ picnicLine: error })
      }
      return saved
    }
    let note = error
    if (saved) {
      if (op === 'adopt') note = animals.find(a => a.id === id).label + '住下啦，来喂第一餐吧！'
      if (op === 'nurse' || op === 'boost') note = id === 'hen' ? '咯咯哒！小母鸡埋头啄起了谷物。' : '哞～小奶牛吃饱了，甩了甩尾巴。'
      if (op === 'collect') {
        const animal = animals.find(a => a.id === id)
        note = byId(animal.output).label + ' ×' + (prev.herd[id].extra ? 3 : 1) + ' 已放入背包。'
      }
      if (op === 'plant') note = '种下' + item.label + '啦，点地块浇水能更快长大。'
      if (op === 'water') note = '浇好水啦！生长时间缩短了三分之一。'
      if (op === 'fertilize') note = '肥料见效啦，点地块收获吧！'
      if (op === 'expand') note = '新土地开好啦！'
      if (op === 'harvest') note = byId(prev.fields[slot].id).label + ' ×2 已放入背包。'
      if (op === 'buy' || op === 'cook') note = item.label + ' ×' + (qty || 1) + ' 已放入背包。'
      if (op === 'buy' && id === 'mat') {
        note = this.data.farmPanel === 'outing' ? '野餐垫铺好啦，挑一样好吃的吧！' : '野餐垫到手啦，点「野餐」去林间摆一桌！'
      }
      if (op === 'sell') note = '小狮子收下啦！萝萝币 +' + item.sell * qty
      if (op === 'deliver') note = '谢谢团团！萝萝币 +' + orders.find(o => o.id === id).pay
      if (op === 'skip') note = '小狮子换了个愿望。'
      if (op === 'use' && item.type === 'decor') note = item.label + (this.farmSave[id] ? '摆好了！' : '收好啦。')
      if (op === 'use' && item.type !== 'decor') {
        const drink = item.type === 'drink'
        note = drink ? '咕嘟咕嘟，' + item.label + '真好喝！' : '啊呜一口，' + item.label + '真香！'
        if (this.data.hasCat && this.data.picnic) note += '小乖也有猫条！'
        clearTimeout(this.tasteTimer)
        this.setData({ serving: id, tasting: drink ? 'sip' : 'bite' })
        this.tasteTimer = setTimeout(() => this.setData({ tasting: '' }), 2500)
      }
    }
    if (op === 'cook' && !this.data.walletError) {
      clearTimeout(this.cookTimer)
      this.setData({ cookToast: note })
      this.cookTimer = setTimeout(() => this.setData({ cookToast: '' }), 2000)
      return
    }
    this.setData({ farmNote: note })
    if (this.data.farmPanel !== 'land' || this.data.walletError) wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },
}
module.exports = { data, methods, readFarm }
