// Only the current kitten is persisted. Happiness and animations live in this session.
const { goods } = require('./market')
const key = 'tuantuan.kitten'
const defaultName = '小乖'
const validName = name => typeof name === 'string' && /^[\p{L}\p{N}]{1,4}$/u.test(name)
const hour = 3600000
const collars = ['mint', 'pink', 'sky']
const beds = ['peach', 'lemon', 'lavender']
const food = [
  { id: 'kibble', label: '猫粮' },
  { id: 'treat', label: '猫条' },
  { id: 'fish', label: '小鱼干' },
]
const activities = [
  { id: 'play', label: '逗猫', icon: 'kitty-toy' },
  { id: 'bath', label: '洗澡', icon: 'kitty-bath' },
  { id: 'sleep', label: '哄睡', icon: 'kitty-moon' },
  { id: 'collar', label: '换项圈', icon: 'kitty-collar' },
  { id: 'bed', label: '换猫垫', icon: 'nest' },
]
const lines = {
  adopt: '团团，我有家啦！',
  kibble: '咔嚓咔嚓，吃饱啦！',
  full: '肚子圆啦，等会儿吃～',
  treat: '喵～再舔一口！',
  fish: '给小狮子留一条！',
  stroke: '呼噜噜，好舒服呀！',
  knead: '左爪右爪，踩踩奶！',
  rub: '团团，让我蹭一蹭～',
  play: '团团传球，我来接！',
  bath: '洗成一朵小白云～',
  sleep: '狮子枕头，软乎乎～',
  visit: '小狮子，来贴贴！',
  watch: '团团，你的耳朵会动耶！',
  miss: name => '把食物拖到' + name + '身上哦',
}
const blank = { adoptedAt: null, mealAt: null, bond: 0, lastCareDay: 0, collar: 'mint', bed: 'peach' }
const validTime = value => Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000
function readCat(value) {
  if (!value || !validTime(value.adoptedAt)) return null
  return {
    // Keep the original shape for legacy backups without a custom name.
    ...(validName(value.name) ? {name:value.name} : {}),
    adoptedAt: value.adoptedAt,
    mealAt: validTime(value.mealAt) ? value.mealAt : null,
    bond: Number.isSafeInteger(value.bond) && value.bond > 0 ? value.bond : 0,
    lastCareDay: Number.isInteger(value.lastCareDay) ? value.lastCareDay : 0,
    collar: (collars.includes(value.collar) || goods.some(g => g.type === 'collar' && g.id === value.collar)) ? value.collar : blank.collar,
    bed: (beds.includes(value.bed) || goods.some(g => g.type === 'bed' && g.id === value.bed)) ? value.bed : blank.bed,
  }
}

function status(cat, happyUntil, now) {
  const sinceMeal = cat.mealAt === null ? Infinity : Math.max(0, now - cat.mealAt)
  const appetite = sinceMeal < 4 * hour ? '吃饱啦' : sinceMeal < 8 * hour ? '刚刚好' : '想吃饭'
  const stage = cat.bond >= 4 ? '大猫咪' : cat.bond >= 2 ? '小萌猫' : '小奶猫'
  return { appetite, stage, happy: now < happyUntil }
}

function dayStamp(now) {
  const date = new Date(now)
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
}

const data = {
  catName:defaultName, editingCatName:false, catNameDraft:'', catNameError:'',
  hasCat: false, cat: blank, food, activities, ...status(blank, 0, 0),
  catAction: '', catLine: '', catAgain: false, catWarning: '', offered: '', draggingFood: '', foodPose: '',
}

const methods = {
  loadCat() {
    this.happyUntil = 0
    try {
      const value = wx.getStorageSync(key)
      const cat = readCat(value)
      if (value && !cat) throw Error('Invalid kitten save')
      if (cat) this.setData({ cat, hasCat: true, ...status(cat, 0, Date.now()) })
    } catch (error) {
      this.setData({ catWarning: '未能读取小猫存档，请重新打开后再试。' })
    }
    this.syncCatName()
  },

  syncCatName() {
    const name = this.data.cat.name || defaultName
    this.setData({catName:name})
    this.triggerEvent('catname', {name})
  },

  editCatName() {
    if (this.data.mode !== 'kitten' || !this.data.hasCat) return
    this.setData({editingCatName:true, catNameDraft:this.data.catName, catNameError:''})
  },

  typeCatName(event) {
    this.setData({catNameDraft:event.detail.value, catNameError:''})
  },

  resetCatName() {
    this.setData({catNameDraft:defaultName, catNameError:''})
  },

  cancelCatName() {
    this.setData({editingCatName:false, catNameDraft:'', catNameError:''})
  },

  saveCatName() {
    if (!this.data.editingCatName || this.data.mode !== 'kitten' || !this.data.hasCat) return
    const name = this.data.catNameDraft.trim()
    if (!validName(name)) return this.setData({catNameError:'请输入 1～4 个汉字、字母或数字。'})
    if (name === this.data.catName) return this.cancelCatName()
    const cat = {...this.data.cat}
    if (name === defaultName) delete cat.name
    else cat.name = name
    try {
      wx.setStorageSync(key,cat)
    } catch {
      return this.setData({catNameError:'改名未保存，请重试。'})
    }
    this.setData({cat, catWarning:''})
    this.cancelCatName()
    this.syncCatName()
    this.updateWallet()
    this.catReact('adopt','喵～以后叫我' + name + '吧！')
  },

  keepCat(cat) {
    let catWarning = ''
    try {
      wx.setStorageSync(key, cat)
    } catch (error) {
      catWarning = '本机保存失败，进度暂留在本次打开中。'
    }
    this.setData({ cat, hasCat: true, catWarning, ...status(cat, this.happyUntil, Date.now()) })
  },

  visitKitten() { this.triggerEvent('visit') },
  leaveKitten() { this.triggerEvent('back') },

  openCat() {
    if (this.data.mode) return
    this.rest()
    this.setData({ mode: 'kitten' })
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
    this.resumeCat()
  },

  adopt() {
    if (this.data.mode !== 'kitten' || this.data.hasCat || this.data.catWarning) return
    this.keepCat({ ...blank, adoptedAt: Date.now() })
    this.catReact('adopt')
  },

  closeCat() {
    this.cancelCatName()
    this.pauseCat()
    this.setData({ mode: '' })
  },

  pauseCat() {
    clearTimeout(this.catTimer)
    this.cancelFood()
    clearTimeout(this.visitTimer)
    this.setData({ catAction: '', catLine: '', offered: '' })
  },

  resumeCat() {
    if (!this.data.hasCat) return
    this.setData(status(this.data.cat, this.happyUntil, Date.now()))
    this.scheduleVisit()
  },

  // An idle scene is also an opportunity to refresh the clock, without storage writes.
  scheduleVisit() {
    clearTimeout(this.visitTimer)
    if (this.data.mode !== 'kitten' || !this.data.hasCat || this.foodDrag) return
    this.visitTimer = setTimeout(() => {
      this.setData(status(this.data.cat, this.happyUntil, Date.now()))
      this.nextVisitor = !this.nextVisitor
      this.catReact(this.nextVisitor ? 'watch' : 'visit')
    }, 18000)
  },

  catReact(action, message) {
    clearTimeout(this.catTimer)
    clearTimeout(this.visitTimer)
    const offered = food.some(item => item.id === action) ? action : action === 'full' ? 'kibble' : ''
    const line = lines[action]
    this.setData({ catAction: action, catLine: message || (typeof line === 'function' ? line(this.data.catName) : line), offered, catAgain: !this.data.catAgain })
    this.catTimer = setTimeout(() => {
      this.setData({ catAction: '', catLine: '', offered: '' })
      this.resumeCat()
    }, action === 'sleep' ? 6500 : 2600)
  },

  care(event) {
    this.doCare(event.currentTarget.dataset.care)
  },

  doCare(action) {
    if (this.data.mode !== 'kitten' || !this.data.hasCat || this.foodDrag) return
    const cat = this.data.cat
    const now = Date.now()
    if (action === 'bed' || action === 'collar') {
      const extra = goods.filter(g => g.type === action && this.data.owned.includes(g.id))
      const choices = (action === 'bed' ? beds : collars).concat(extra.map(g => g.id))
      const labels = action === 'bed' ? ['蜜桃猫垫', '奶黄猫垫', '香芋猫垫'] : ['薄荷铃铛', '爱心项圈', '星星项圈']
      labels.push(...extra.map(g => g.label))
      const index = (choices.indexOf(cat[action]) + 1) % choices.length
      this.keepCat({ ...cat, [action]: choices[index] })
      this.catReact(action, '换上了' + labels[index] + '！')
      return
    }
    if (!['stroke', 'play', 'bath', 'sleep', 'kibble', 'treat', 'fish'].includes(action)) return
    if (action === 'kibble' && cat.mealAt !== null && now - cat.mealAt < 4 * hour) {
      this.catReact('full')
      return
    }
    const today = dayStamp(now)
    const gained = today > cat.lastCareDay
    const next = { ...cat }
    if (gained) {
      next.lastCareDay = today
      next.bond++
    }
    if (action === 'kibble') next.mealAt = now
    if (action !== 'sleep') this.happyUntil = now + 15 * 60000
    if (gained || next.mealAt !== cat.mealAt || this.data.catWarning) this.keepCat(next)
    else this.setData(status(next, this.happyUntil, now))

    let reaction = action
    if (action === 'stroke' && next.bond >= 2) {
      reaction = next.bond >= 4 && !this.lastRub ? 'rub' : 'knead'
      this.lastRub = reaction === 'rub'
    }
    this.catReact(reaction)
    this.earn('care')
    this.feedback()
  },

  startFood(event) {
    if (this.data.mode !== 'kitten' || this.foodDrag || !this.data.hasCat || event.touches.length !== 1) return
    const { clientX, clientY } = event.touches[0]
    const id = event.currentTarget.dataset.care
    this.foodDrag = { id, clientX, clientY, moved: false }
    this.skipFoodTap = false
    clearTimeout(this.visitTimer)
    clearTimeout(this.catTimer)
    this.setData({ catAction: '', offered: '', catLine: '' })
  },

  moveFood(event) {
    const drag = this.foodDrag
    if (!drag || !event.touches.length || event.currentTarget.dataset.care !== drag.id) return
    const { clientX, clientY } = event.touches[0]
    if (!drag.moved && Math.hypot(clientX - drag.clientX, clientY - drag.clientY) < 7) return
    drag.moved = true
    this.setData({ draggingFood: drag.id, foodPose: 'left:' + clientX + 'px;top:' + clientY + 'px' })
  },

  finishFood(event) {
    const drag = this.foodDrag
    if (!drag || event.currentTarget.dataset.care !== drag.id) return
    const finger = event.changedTouches && event.changedTouches[0]
    this.skipFoodTap = true
    if (!drag.moved) {
      this.foodDrag = null
      this.doCare(drag.id)
      return
    }
    const drop = box => {
      if (this.foodDrag !== drag) return
      this.cancelFood()
      if (box && finger && Math.abs(finger.clientX - box.left - box.width / 2) <= box.width * .6 &&
        Math.abs(finger.clientY - box.top - box.height / 2) <= box.height * .6) {
        this.doCare(drag.id)
      } else this.catReact('miss')
    }
    if (this.createSelectorQuery) this.createSelectorQuery().select('.cat-spot').boundingClientRect(drop).exec()
    else drop(event.catBox)
  },

  tapFood(event) {
    if (!this.skipFoodTap) this.care(event)
    this.skipFoodTap = false
  },

  cancelFood() {
    if (!this.foodDrag) return
    this.foodDrag = null
    this.setData({ draggingFood: '', foodPose: '' })
    this.scheduleVisit()
  },
}

module.exports = { data, methods, readCat }
