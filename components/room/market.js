// The wallet, daily rewards and purchases are committed in a single local write.
const { readFarm } = require('./farm')
const key = 'tuantuan.market'
const goods = [
  { id: 'sprout', label: '萝卜发夹', price: 20, type: 'accessory', use: '去试戴' },
  { id: 'tulip', label: '郁金香灯', price: 30, type: 'piece', use: '去摆放', size: 19, x: 89, y: 48 },
  { id: 'sunset', label: '落日项圈', price: 25, type: 'collar', use: '去换上' },
  { id: 'tea', label: '薄荷裙', price: 45, type: 'outfit', use: '去试穿' },
  { id: 'globe', label: '星愿球', price: 50, type: 'piece', use: '去摆放', size: 18, x: 12, y: 70 },
  { id: 'melon', label: '西瓜猫垫', price: 40, type: 'bed', use: '去换上' },
]
const tasks = [
  { id: 'hop', label: '点团团，让她蹦一下', icon: 'mini-bow' },
  { id: 'hug', label: '抱抱团团', icon: 'mini-sprout' },
  { id: 'combo', label: '揍狮子打出 5 连击', icon: 'hammer' },
  { id: 'care', label: '摸摸、喂食或陪小乖玩', icon: 'kitty-icon' },
  { id: 'design', label: '保存一次造型或布置', icon: 'closet' },
]
const reward = 10
const sections = [{ id: 'goods', label: '换装扮' }, { id: 'tasks', label: '赚萝萝币' }, { id: 'badges', label: '成就' }]
const fresh = () => ({ balance: 0, day: 0, done: [], owned: [], hugs: 0, cares: 0, streak20: false })
function day() {
  const d = new Date()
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
  if (value.farm !== undefined) wallet.farm = readFarm(value.farm)
  return wallet
}

function badges(w) {
  return [
    ['第一根萝卜', '第一次获得萝萝币', 'luoluo', w.balance || w.owned.length || Number(!!(w.farm && w.farm.traded)), 1],
    ['鬃毛爆炸', '一次打出 20 连击', 'hammer', Number(w.streak20), 1],
    ['抱抱收藏家', '累计 3 天抱抱团团', 'mini-bow', w.hugs, 3],
    ['小乖的依靠', '累计 3 天照顾小乖', 'kitty-icon', w.cares, 3],
    ['满载而归', '兑换 3 件好物', 'closet', w.owned.length, 3],
    ['小铺收藏家', '集齐首批 6 件好物', 'medal', w.owned.length, 6],
  ].map(([label, hint, icon, count, target]) => ({
    label, hint, icon, progress: Math.min(count, target) + '/' + target, earned: count >= target,
  }))
}

function display(w) {
  const done = w.day === day() ? w.done : []
  const awards = badges(w)
  return {
    rewardDay: w.day, balance: w.balance, owned: w.owned, awards, earnedCount: awards.filter(b => b.earned).length,
    daily: tasks.map(t => ({ ...t, complete: done.includes(t.id) })), todayEarned: done.length * reward,
    products: goods.map(item => ({ ...item,
      shelf: item.type === 'piece' ? '家具' : ['bed', 'collar'].includes(item.type) ? '小乖' : '团团', icon: item.type === 'piece' ? item.id : 'mini-' + item.id,
      bought: w.owned.includes(item.id), missing: Math.max(0, item.price - w.balance) })),
  }
}

const data = { ...display(fresh()), sections, section: 'goods', reward, dailyMax: tasks.length * reward,
  walletError: '', marketNote: '', coinToast: '' }

const methods = {
  // Always start from the latest stored balance, including after a purchase dialog.
  updateWallet(change) {
    try {
      const w = read()
      const result = change && change(w)
      // Validate newly added progress and keep the same field order as backup imports.
      if (result) wx.setStorageSync(key, read(w))
      const planter = !!(w.farm && w.farm.bag.planter)
      const changed = planter !== !!this.data.hasPlanter || this.data.owned.length !== w.owned.length || w.owned.some(id => !this.data.owned.includes(id))
      const inventory = changed ? this.inventory(w.owned, planter) : {}
      const garden = this.data.mode === 'farm' && w.farm ? this.farmView(w.farm) : {}
      this.setData({ ...display(w), walletError: '', ...inventory, ...garden })
      return result
    } catch (error) {
      this.setData({ walletError: '萝萝币存档读写失败，未更改余额。请重试。' })
    }
  },

  retryWallet() { this.updateWallet() },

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
    this.setData({ mode: 'shop', section: 'goods', marketNote: '', coinToast: '' })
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

  selectProduct(event) {
    const item = goods.find(g => g.id === event.currentTarget.dataset.product)
    if (!item || this.data.mode !== 'shop') return
    this.updateWallet()
    if (this.data.walletError) return
    if (this.data.owned.includes(item.id)) {
      const forCat = item.type === 'bed' || item.type === 'collar'
      this.triggerEvent('trip', { tab: forCat ? 'kitten' : 'home', product: item.id })
      return
    }
    if (this.data.balance < item.price) {
      this.setData({ section: 'tasks', marketNote: '再攒 ' + (item.price - this.data.balance) + ' 枚就能换「' + item.label + '」啦。' })
      wx.pageScrollTo({ scrollTop: 0, duration: 0 })
      return
    }
    wx.showModal({ title: '兑换「' + item.label + '」？',
      content: '花费 ' + item.price + ' 枚萝萝币，兑换后可反复使用。', confirmText: '兑换',
      success: res => {
        if (!res.confirm || this.data.mode !== 'shop') return
        const purchased = this.updateWallet(w => {
          if (w.owned.includes(item.id) || w.balance < item.price) return
          w.balance -= item.price
          w.owned.push(item.id)
          return true
        })
        this.setData({ marketNote: purchased ? '「' + item.label + '」到手啦！已加入收藏。' : '没有扣币，请查看最新余额和收藏。' })
      } })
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
module.exports = { data, methods, goods, read }
