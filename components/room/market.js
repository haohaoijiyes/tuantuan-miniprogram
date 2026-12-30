// The wallet, daily rewards and purchases are committed in a single local write.
const { readFarm, groceries, buyGrocery, settleAuto } = require('./farm')
const { achievementDays } = require('../../pages/home/diary')
const key = 'tuantuan.market'
const spaces = [
  { id: 'home', label: '小屋', price: 0, art: 'room', hint: '原有的三款背景都在这里。' },
  { id: 'balcony', label: '暖阳台', price: 2000, art: 'balcony', hint: name => '靠着花架，和' + name + '一起晒太阳。' },
  { id: 'bakery', label: '烘焙间', price: 3000, art: 'bakery', hint: '单独布置甜点屋，农场做菜仍免费。' },
  { id: 'orchard', label: '樱花庭院', price: 8000, art: 'orchard', hint: '在花树下给一家人留一片草地。' },
]
const goods = [
  { id: 'sprout', label: '萝卜发夹', price: 120, type: 'accessory', use: '去试戴' },
  { id: 'tulip', label: '郁金香灯', price: 180, type: 'piece', use: '去摆放', size: 19, x: 89, y: 48 },
  { id: 'sunset', label: '落日项圈', price: 140, type: 'collar', use: '去换上' },
  { id: 'tea', label: '薄荷裙', price: 320, type: 'outfit', use: '去试穿' },
  { id: 'globe', label: '星愿球', price: 1000, tier: '稀有', type: 'piece', use: '去摆放', size: 18, x: 12, y: 70 },
  { id: 'melon', label: '西瓜猫垫', price: 240, type: 'bed', use: '去换上' },
  { id: 'tiara', label: '星海冠', price: 1200, tier: '稀有', type: 'accessory', use: '去试戴' },
  { id: 'sakura', label: '樱花结', price: 880, tier: '限定', type: 'accessory', use: '去试戴' },
  { id: 'luna', label: '月牙灯', price: 960, tier: '限定', type: 'piece', use: '去摆放', size: 21, x: 85, y: 62 },
  { id: 'puff', label: '云朵猫垫', price: 280, type: 'bed', use: '去换上' },
  { id: 'teaStand', label: '点心架', price: 280, type: 'piece', use: '去摆放', size: 20, x: 88, y: 79 },
  { id: 'chime', label: '小风铃', price: 220, type: 'piece', use: '去摆放', size: 17, x: 88, y: 34 },
  { id: 'swing', label: '花秋千', price: 880, tier: '稀有', type: 'piece', use: '去摆放', size: 25, x: 13, y: 71 },
  { id: 'flowerCart', label: '繁花小车', prize: true, tier: '委托奖励', type: 'piece', use: '去摆放', size: 24, x: 14, y: 75 },
]
const departments = [
  { id: 'all', label: '推荐' }, { id: 'wear', label: '服装店' }, { id: 'room', label: '家具店' },
  { id: 'pet', label: '宠物店' }, { id: 'daily', label: '杂货店' },
]
const tabs = { outfit: 'wear', accessory: 'wear', piece: 'room', collar: 'pet', bed: 'pet' }
const starter = goods.slice(0, 6)
const permanent = goods.filter(item => !item.prize && item.tier !== '限定')
const limited = goods.filter(item => item.tier === '限定')
function selection(date) {
  // A local calendar day is the seed. Reloading and switching devices cannot reroll prices.
  const n = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  const seed = Math.imul(n ^ (n >>> 8), 2654435761) >>> 0
  return { special: permanent[(seed >>> 16) % permanent.length].id, limited: limited[Math.abs(n) % limited.length].id }
}
function shelves(w, date, catName) {
  const picks = selection(date)
  const products = goods.map(item => {
    const bought = w.owned.includes(item.id)
    const special = item.id === picks.special
    const available = !item.prize && (item.tier !== '限定' || item.id === picks.limited)
    const price = special ? Math.round(item.price * .8) : item.price
    return { ...item, department: tabs[item.type], tier: item.tier || '普通', original: item.price,
      icon: item.type === 'piece' ? item.id : 'mini-' + item.id, price, bought, special, available,
      hint: item.type === 'piece' ? '购买后可在小屋自由摆放、互动。' :
        tabs[item.type] === 'pet' ? '领养' + catName + '后可在小窝反复换用。' : '购买后可在团团的衣柜反复搭配。' }
  })
  const supplies = groceries.map(item => ({ ...item, department: 'daily', icon: item.id,
    tier: '普通', original: item.price, stock: w.farm?.bag[item.id] || 0, available: true,
    bought: item.type === 'decor' && !!w.farm?.bag[item.id] }))
  return products.concat(supplies)
}
const tasks = [
  { id: 'hop', label: '点团团，让她蹦一下', icon: 'mini-bow' },
  { id: 'hug', label: '抱抱团团', icon: 'mini-sprout' },
  { id: 'combo', label: '揍狮子打出 5 连击', icon: 'hammer' },
  { id: 'care', label: name => '摸摸、喂食或陪' + name + '玩', icon: 'kitty-icon' },
  { id: 'design', label: '保存一次造型或布置', icon: 'closet' },
]
const reward = 10
const sections = [{ id: 'goods', label: '逛小铺' }, { id: 'tasks', label: '赚萝萝币' }, { id: 'badges', label: '成就' }]
const fresh = () => ({ balance: 0, day: 0, done: [], owned: [], hugs: 0, cares: 0, streak20: false })
function day(d = new Date()) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
}
function read(value = wx.getStorageSync(key)) {
  if (value === '') return fresh()
  const allowed = (list, catalog) => Array.isArray(list) && new Set(list).size === list.length &&
    list.every(id => catalog.some(item => item.id === id))
  if (!value || ![value.balance, value.day, value.hugs, value.cares].every(n => Number.isSafeInteger(n) && n >= 0) ||
    !allowed(value.done, tasks) || !allowed(value.owned, goods) || typeof value.streak20 !== 'boolean') {
    throw Error('Invalid wallet')
  }
  const { balance, day, done, owned, hugs, cares, streak20 } = value
  const wallet = { balance, day, done: done.slice(), owned: owned.slice(), hugs, cares, streak20 }
  if (value.claimedStages !== undefined) {
    const claims = value.claimedStages
    if (!claims || typeof claims !== 'object' || Array.isArray(claims)) throw Error('Invalid milestone rewards')
    wallet.claimedStages = {}
    for (const [id, target] of Object.entries(claims)) {
      if (!tracks.some(t => t.id === id && t.targets.includes(target))) throw Error('Invalid milestone')
      wallet.claimedStages[id] = target
    }
  }
  if (value.lionGift !== undefined) {
    if (value.lionGift !== true) throw Error('Invalid gift')
    wallet.lionGift = true
  }
  if (value.expanded !== undefined) {
    if (!allowed(value.expanded, spaces.slice(1))) throw Error('Invalid expansion')
    wallet.expanded = value.expanded.slice()
  }
  if (value.wish !== undefined) {
    if (!spaces.some(s => s.price && s.id === value.wish) || wallet.expanded?.includes(value.wish)) throw Error('Invalid wish')
    wallet.wish = value.wish
  }
  if (value.ledger !== undefined) {
    const { date, income, expense } = value.ledger
    if (![date, income, expense].every(n => Number.isSafeInteger(n) && n >= 0)) throw Error('Invalid ledger')
    wallet.ledger = { date, income, expense }
  }
  if (value.farm !== undefined) wallet.farm = readFarm(value.farm)
  return wallet
}

function badges(w, catName) {
  return [
    ['第一根萝卜', '第一次获得萝萝币', 'luoluo', w.balance || w.owned.length || Number(!!(w.farm && w.farm.traded)), 1],
    ['鬃毛爆炸', '一次打出 20 连击', 'hammer', Number(w.streak20), 1],
    ['抱抱收藏家', '累计 3 天抱抱团团', 'mini-bow', w.hugs, 3],
    [catName + '的依靠', '累计 3 天照顾' + catName, 'kitty-icon', w.cares, 3],
    ['满载而归', '兑换 3 件好物', 'closet', w.owned.length, 3],
    ['小铺收藏家', '集齐首批 6 件好物', 'medal', starter.filter(g => w.owned.includes(g.id)).length, 6],
  ].map(([label, hint, icon, count, target]) => ({
    label, hint, icon, progress: Math.min(count, target) + '/' + target, earned: count >= target,
  }))
}

const dayTargets = [1, 7, 30, 100, 365]
const stagePrizes = [10, 30, 80, 180, 500]
const tracks = [
  { id:'sleep', title:'晚安好梦', metric:'记录睡眠', icon:'room/kitty-moon', targets:dayTargets },
  { id:'promptSleep', title:'早安团团', metric:'醒来当天记睡眠', icon:'room/mini-flower', targets:dayTargets },
  { id:'water', title:'一杯清水', metric:'记录喝水', icon:'room/cup', targets:dayTargets },
  { id:'mood', title:'心情手账', metric:'记录心情', icon:'icons/happy', targets:dayTargets },
  { id:'meal', title:'好好吃饭', metric:'记录饮食', icon:'room/rice', targets:dayTargets },
  { id:'cooked', title:'掌勺小能手', metric:'制作料理', icon:'room/pancakes', targets:[1, 10, 50, 200, 1000], unit:'份' },
  { id:'recipes', title:'百味食谱', metric:'做过的菜', icon:'room/books', targets:[1, 5, 12, 24, 36], unit:'种' },
  { id:'served', title:'宾客盈门', metric:'接待顾客', icon:'room/cafe', targets:[1, 10, 50, 200, 1000], unit:'位' },
]

// Recalculate from existing saves. Only the highest paid target per track is persisted.
function milestones(w) {
  const made = Object.values(w.farm?.made || {})
  const counts = { cooked:made.reduce((a,b)=>a+b,0), recipes:made.length, served:w.farm?.cafe?.served || 0 }
  let diaryError = false
  try { Object.assign(counts,achievementDays()) } catch { diaryError = true }
  const claims = { ...w.claimedStages }
  let pending = 0, lit = 0
  const rows = tracks.map(({id,title,metric,icon,targets,unit='天'}) => {
    const count = counts[id]
    const paid = claims[id] || 0
    let bonus = 0
    const steps = targets.map((target,i) => {
      const earned = target <= paid || count >= target
      if (earned) lit++
      if (earned && target > paid) {
        bonus += stagePrizes[i]
        claims[id] = target
      }
      return { target, earned }
    })
    pending += bonus
    const next = steps.findIndex(s=>!s.earned)
    return { id,title,icon,steps,bonus, progress:metric + ' ' + (count === undefined ? '—' : count + ' ' + unit),
      next:next < 0 ? '全部点亮' : '下档 ' + targets[next] + ' ' + unit + ' · +' + stagePrizes[next] + ' 币' }
  })
  return { claims, view:{ milestoneRows:rows, milestoneLit:lit, milestoneTotal:tracks.length * stagePrizes.length, pending, diaryError } }
}

function totals(w, date) {
  return w.ledger?.date === date ? w.ledger : { date, income: 0, expense: 0 }
}
function display(w, department = 'all', catName = '小猫') {
  const now = new Date()
  const date = day(now)
  const done = w.day === date ? w.done : []
  const awards = badges(w, catName)
  const { income, expense } = totals(w, date)
  const rooms = spaces.map(s => ({ ...s, hint:typeof s.hint === 'function' ? s.hint(catName) : s.hint,
    open: !s.price || !!w.expanded?.includes(s.id),
    gap: Math.max(0, s.price - w.balance), progress: s.price ? Math.min(100, 100 * w.balance / s.price) : 100 }))
  const products = shelves(w, now, catName)
  const featured = products.filter(g => g.special || (g.tier === '限定' && g.available))
  const picks = ['tea', 'tulip', 'sunset', 'mat', 'sprout'].map(id => products.find(g => g.id === id))
  const visible = department === 'all'
    ? featured.concat(picks.filter(g => !g.special)).slice(0, 6)
    : products.filter(g => g.department === department && (!g.prize || g.bought))
  visible.sort((a, b) => Number(!!b.special) - Number(!!a.special) || Number(b.tier === '限定') - Number(a.tier === '限定'))
  return {
    rooms, wish: rooms.find(s => s.id === w.wish) || {},
    giftClaimed: !!w.lionGift, rewardDay: w.day, balance: w.balance, owned: w.owned, awards, earnedCount: awards.filter(b => b.earned).length,
    daily: tasks.map(t => ({ ...t, label:typeof t.label === 'function' ? t.label(catName) : t.label, complete: done.includes(t.id) })), todayEarned: done.length * reward,
    income, expense, net: income - expense, shopDate: date, products, visible, collectionSize: goods.length,
  }
}

const data = { ...display(fresh()), milestoneRows:[], milestoneLit:0, milestoneTotal:0, pending:0, diaryError:false, sections, section: 'goods', departments, department: 'all',
  reward, dailyMax: tasks.length * reward, walletError: '', marketNote: '', coinToast: '' }

const methods = {
  // Always start from the latest stored balance, including after a purchase dialog.
  updateWallet(change) {
    try {
      const w = read()
      const now = Date.now()
      const opening = w.balance
      const served = w.farm?.cafe?.served || 0
      // Settle from the latest saved inventory before any purchase, cooking or other
      // mutation. A rejected/stale operation must not undo an already earned receipt.
      if (settleAuto(w,now)) {
        const ledger = totals(w,day())
        ledger.income += w.balance - opening
        w.ledger = ledger
        wx.setStorageSync(key,read(w))
        if (w.balance > opening && (!this.data.mode || this.data.mode === 'kitten')) {
          clearTimeout(this.coinTimer)
          this.setData({coinToast:'小狮子招待了 ' + (w.farm.cafe.served-served) + ' 位客人，+' + (w.balance-opening) + ' 币'})
          this.coinTimer = setTimeout(()=>this.setData({coinToast:''}),3000)
        }
      }
      const before = w.balance
      const result = change && change(w)
      // All successful transactions change the wallet once. Save today's totals atomically.
      if (result && w.balance !== before) {
        const ledger = totals(w, day())
        const delta = w.balance - before
        if (delta > 0) ledger.income += delta
        else ledger.expense -= delta
        w.ledger = ledger
      }
      // Validate newly added progress and keep the same field order as backup imports.
      if (result) wx.setStorageSync(key, read(w))
      clearTimeout(this.autoTimer)
      const due = w.farm?.cafe?.auto?.due
      if (due?.length) {
        const delay = Math.min(315000,Math.max(1,Math.min(...due)-Date.now()))
        this.autoTimer = setTimeout(()=>this.updateWallet(),delay)
      }
      const planter = !!(w.farm && w.farm.bag.planter)
      const changed = planter !== !!this.data.hasPlanter || this.data.owned.length !== w.owned.length || w.owned.some(id => !this.data.owned.includes(id))
      const inventory = changed ? this.inventory(w.owned, planter) : {}
      const garden = this.data.mode === 'farm' && w.farm ? this.farmView(w.farm) : {}
      const progress = this.data.mode === 'shop' ? milestones(w).view : {}
      this.setData({ ...display(w, this.data.department, this.data.catName), walletError: '', ...inventory, ...garden, ...progress })
      return result
    } catch (error) {
      this.setData({ walletError: '萝萝币存档读写失败，未更改余额。请重试。' })
    }
  },

  retryWallet() { this.updateWallet() },

  claimMilestones() {
    if (this.data.mode !== 'shop' || this.data.section !== 'badges' || !this.data.pending) return
    const bonus = this.updateWallet(w => {
      const { claims, view } = milestones(w)
      if (!view.pending) return false
      w.claimedStages = claims
      w.balance += view.pending
      return view.pending
    })
    if (bonus) {
      clearTimeout(this.coinTimer)
      this.setData({ marketNote:'成就奖励 +' + bonus + ' 萝萝币' })
      this.coinTimer = setTimeout(()=>this.setData({marketNote:''}),2200)
    }
  },

  visitDiary() { this.triggerEvent('trip',{tab:'diary'}) },

  claimLionGift() {
    this.updateWallet(w => {
      if (w.lionGift) return false
      w.lionGift = true
      w.balance += 10000
      return true
    })
  },

  earn(id) {
    const today = day()
    const alreadyEarned = this.data.daily.some(t => t.id === id && t.complete)
    if (this.data.rewardDay === today && alreadyEarned && !this.data.walletError) return
    let note = ''
    this.updateWallet(w => {
      if (today < w.day) return
      const first = !w.balance && !w.owned.length && !(w.farm && w.farm.traded)
      if (id === 'streak20') {
        if (w.streak20) return
        w.streak20 = true
        note = '解锁成就 · 鬃毛爆炸'
        return true
      }
      if (!tasks.some(t => t.id === id)) return
      if (today > w.day) { w.done = []; w.day = today }
      if (w.done.includes(id)) return
      w.done.push(id)
      w.balance += reward
      if (id === 'hug') w.hugs++
      if (id === 'care') w.cares++
      note = first ? '获得 ' + reward + ' 枚萝萝币，去小铺看看吧！' : '+' + reward + '　余额 ' + w.balance
      return true
    })
    if (this.data.walletError) note = '本机保存失败，请稍后再试。'
    if (!note) return
    clearTimeout(this.coinTimer)
    this.setData({ coinToast: note })
    this.coinTimer = setTimeout(() => this.setData({ coinToast: '' }), 2300)
  },

  openShop() {
    clearTimeout(this.coinTimer)
    this.setData({ mode: 'shop', section: 'goods', department: 'all', marketNote: '', coinToast: '' })
    this.updateWallet()
  },

  selectShelf(event) {
    const section = event.currentTarget.dataset.section
    if (!sections.some(s => s.id === section)) return
    this.setData({ section, marketNote: '' })
    this.updateWallet()
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },

  visitTask(event) {
    const id = event.currentTarget.dataset.task
    if (!tasks.some(t => t.id === id)) return
    this.triggerEvent('trip', { tab: id === 'care' ? 'kitten' : 'home', design: id === 'design' })
  },

  chooseDepartment(event) {
    const department = event.currentTarget.dataset.department
    if (!departments.some(d => d.id === department)) return
    this.setData({ department, marketNote: '' })
    this.updateWallet()
  },

  selectProduct(event) {
    if (this.data.mode !== 'shop' || this.data.deal.op) return
    this.updateWallet()
    const item = this.data.products.find(g => g.id === event.currentTarget.dataset.product)
    if (!item || (item.prize && !item.bought) || this.data.walletError) return
    if (item.bought) {
      if (item.department === 'daily') {
        this.visitFarm()
        this.goFarm({ currentTarget: { dataset: { panel: 'bag', store: 'decor' } } })
      } else this.triggerEvent('trip', { tab: item.department === 'pet' ? 'kitten' : 'home', product: item.id })
      return
    }
    const multiple = item.department === 'daily' && item.type !== 'decor'
    const max = multiple ? Math.max(1, Math.min(99, Math.floor(this.data.balance / item.price))) : 1
    const outfit = item.type === 'outfit' ? item.id : this.data.outfit
    const hat = item.type === 'accessory' ? item.id : this.data.accessory
    this.setData({ marketNote: '', deal: { ...item, op: 'shop', unit: item.price, total: item.price, max,
      qty: 1, date: this.data.shopDate, button: '购买', outfit, hat,
      bed: item.type === 'bed' ? item.id : this.data.cat.bed,
      collar: item.type === 'collar' ? item.id : this.data.cat.collar } })
  },

  purchase(d) {
    if (this.data.mode !== 'shop' || !d.available) return
    let error = ''
    const purchased = this.updateWallet(w => {
      const now = new Date()
      const item = shelves(w, now, this.data.catName).find(g => g.id === d.id)
      if (!item || !item.available || day(now) !== d.date || item.price !== d.unit) {
        error = '今日上新了，请重新确认商品和价格。'
        return false
      }
      if (item.bought || w.balance < item.price * d.qty) return false
      if (item.department === 'daily') {
        error = buyGrocery(w, item.id, d.qty)
        return !error
      }
      if (d.qty !== 1) return false
      w.balance -= item.price
      w.owned.push(item.id)
      return true
    })
    clearTimeout(this.coinTimer)
    this.coinTimer = setTimeout(() => this.setData({ marketNote: '' }), 2600)
    this.setData({ marketNote: purchased ? '「' + d.label + '」' + (d.department === 'daily'
      ? ' ×' + d.qty + ' 已放入农场背包。' : '已收藏，点商品就能使用。') : error || '没有扣币，请查看最新余额和库存。' })
  },

  useProduct(id) {
    const item = goods.find(g => g.id === id)
    if (!item || !this.data.owned.includes(id)) return
    const field = item.type
    if (field === 'bed' || field === 'collar') {
      if (this.data.hasCat && this.data.mode === 'kitten') {
        this.keepCat({ ...this.data.cat, [field]: id })
        this.catReact(field, '换上了' + item.label + '！')
      }
      return
    }
    const piece = field === 'piece'
    this.openEditor(piece ? 'decor' : 'closet')
    if (piece) {
      if (!this.data.layout[id]) this.toggleFurniture(id)
    } else this.setData({ [field]: id })
  },
}
module.exports = { data, methods, goods, read, spaces }
