const daily = require('./daily')
const farm = require('./farm')
const market = require('./market')
const gestures = require('./gestures')
const studio = require('./studio')
const kitten = require('./kitten')
const props = [
  { id: 'hammer', label: '充气锤' },
  { id: 'slipper', label: '小拖鞋' },
  { id: 'pie', label: '奶油派' },
  { id: 'feather', label: '挠痒痒' },
  { id: 'water', label: '水枪' },
]
const milestones = { 5: 'stars', 10: 'burst', 20: 'shield', 30: 'dodge', 50: 'spin', 100: 'flag' }
const designKey = 'tuantuan.studio'
const moodReplies = {
  tired: '小狮子把靠垫拍松了。',
  hurt: '团团，靠过来一点吧。',
  stuck: '一起慢慢呼一口气吧。',
  hug: '两只爪爪都给你！',
  happy: '耶！今天一起蹦高高！',
  quiet: '嘘，我们一起晒太阳。',
}
const replies = {
  hammer: ['狮子饼，趁热吃！', '身高又少两厘米！', '我的头顶好软乎。'],
  slipper: ['这只拖鞋会拐弯！', '另一只也在路上吗？', '接住！是左脚的！'],
  pie: ['草莓归我，奶油归你！', '唔，还能再来一块吗？', '今天是我生日吗？'],
  feather: ['哈哈哈，别挠肚皮！', '我要笑出小猫叫啦！', '哈哈哈，认输认输！'],
  water: ['嗷！变成落汤狮了！', '洗澡也要预约呀！', '小心，我要甩毛了！'],
  stars: ['怎么有五个团团？'],
  burst: ['发型彻底炸开啦！'],
  shield: ['锅盖防御，成功！', '锅盖可是祖传的！'],
  dodge: ['嘿嘿，没打着！', '看我的猫步！'],
  spin: ['转成风火轮啦！'],
  flag: ['团团大王，我投降！'],
  hop: ['点点头饰，还能换造型哦！', '再蹦一下就能碰到云啦！', '兔兔落地，满分！'],
  pet: ['嗷呜～再摸一下嘛。', '团团，我的鬃毛软不软？', '尾巴藏不住开心啦！'],
  punch: ['哎哟，我的发型！', '团团，轻点儿嘛！', '我可是草原之王……', '等等，我先站稳！', '好啦好啦，我投降！'],
  hug: ['团团，抱紧啦！', '狮子牌暖手宝到啦！', '再多抱一小会儿。'],
}

Component({
  properties: {
    mood: {
      type: String,
      value: '',
      observer(value, previous) {
        if (!this.data.mode && previous && moodReplies[value]) {
          this.react(value === 'happy' ? 'hop' : 'pet', moodReplies[value])
        }
      },
    },
  },

  data: {
    ...studio.design(),
    space: 'home', otherRooms: null, tour: {}, decorTab: 'place',
    suites: studio.sets(studio.pieces), fitted: [],
    ...kitten.data,
    ...market.data,
    ...farm.data,
    ...daily.data,
    mode: '',
    moving: '',
    notice: '',
    outfits: studio.catalog.outfit,
    hats: studio.catalog.accessory,
    backgrounds: studio.catalog.background,
    pieces: studio.pieces,
    nestSize: studio.pieces.find(piece => piece.id === 'nest').size,
    action: '',
    alternate: false,
    line: '',
    hits: 0,
    eyes: 'eyes',
    props,
    sound: false,
    pose: '',
    squeeze: '',
    trick: '',
    effects: [],
  },

  lifetimes: {
    attached() {
      this.turns = {}
      this.sequence = 0
      this.saved = studio.design()
      try {
        const saved = wx.getStorageSync(designKey)
        this.saved = studio.design(saved || { accessory: wx.getStorageSync('tuantuan.accessory') })
      } catch (error) {
        // Storage may be disabled. Keep the default look available for play.
      }
      this.setData({ space: 'home', otherRooms: null, ...this.saved })
      this.loadCat()
      this.updateWallet()
      this.setData({ fitted: studio.fitted(this.saved.layout, this.data.pieces) })
      this.startDay('home')
    },
    ready() { this.measure() },
    detached() {
      clearTimeout(this.autoTimer)
      clearTimeout(this.dayTimer)
      clearInterval(this.plotTimer)
      clearTimeout(this.tasteTimer)
      clearTimeout(this.farmToastTimer)
      clearTimeout(this.picnicTimer)
      clearTimeout(this.coinTimer)
      clearTimeout(this.catTimer)
      clearTimeout(this.visitTimer)
      this.foodDrag = null
      this.stopMotion()
      if (this.player) this.player.destroy()
      this.player = null
    },
  },

  pageLifetimes: {
    show() {
      this.startDay(this.dayTab)
      this.resumeCat()
      if (this.data.mode === 'farm') this.resumeFarm()
      else this.updateWallet()
    },
    resize() { this.cancelFood(); this.endMove(); this.rest(); this.measure() },
    hide() {
      clearTimeout(this.autoTimer)
      clearTimeout(this.dayTimer)
      if (this.data.mode === 'kitten') this.pauseCat()
      if (this.data.mode === 'farm') this.stopFarm()
      this.endMove()
      if (this.player) this.player.stop()
      this.rest()
    },
  },

  methods: {
    ...kitten.methods,
    ...market.methods,
    ...farm.methods,
    ...daily.methods,
    visitFarm() { this.triggerEvent('farm') },

    inventory(owned, planter) {
      const unlocked = type => market.goods.filter(g => g.type === type && owned.includes(g.id))
      const pieces = studio.pieces.concat(unlocked('piece'), planter ? [studio.planter] : [])
      return {
        suites: studio.sets(pieces),
        outfits: studio.catalog.outfit.concat(unlocked('outfit')),
        hats: studio.catalog.accessory.concat(unlocked('accessory')),
        hasPlanter: planter,
        pieces,
      }
    },

    stopMotion() {
      clearTimeout(this.timer)
      clearTimeout(this.holdTimer)
      clearInterval(this.flightTimer)
      if (this.gesture) this.ignoreTap = true
      this.gesture = null
    },

    rest() {
      this.stopMotion()
      this.setData({ dailyPanel: '', action: '', eyes: 'eyes', line: '', hits: 0, pose: '', squeeze: '', effects: [], trick: '' })
    },

    react(action, message) {
      this.stopMotion()
      const isHit = action === 'punch' || props.some(prop => prop.id === action)
      const hits = isHit ? this.data.hits + 1 : 0
      let trick = milestones[hits] || ''
      if (!trick && hits >= 4 && !this.data.trick && Math.random() < .12) {
        trick = Math.random() < .5 ? 'shield' : 'dodge'
      }
      if (!message) {
        const key = trick || action
        const index = this.turns[key] || 0
        message = replies[key][index]
        this.turns[key] = (index + 1) % replies[key].length
      }
      // Replacing the effect node restarts a projectile even on rapid repeat taps.
      const effects = isHit ? [{ id: ++this.sequence, tool: action }] : []
      let eyes = 'eyes'
      if (action === 'land' || trick === 'spin' || trick === 'stars') eyes = 'dizzy'
      else if (['pet', 'hug', 'feather'].includes(action) || trick === 'dodge') eyes = 'smile'
      else if (isHit) eyes = 'squint'
      this.setData({ action, eyes, alternate: !this.data.alternate, line: message, hits,
        trick, effects, pose: '', squeeze: '' })
      if (hits === 5) this.earn('combo')
      if (hits === 20) this.earn('streak20')
      if (isHit || action === 'land') this.feedback()
      this.timer = setTimeout(() => this.rest(), isHit ? 1250 : ['using-sofa', 'using-cot'].includes(action) ? 6500 : 2200)
    },

    prank(event) {
      const tool = event.currentTarget.dataset.tool
      if (props.some(prop => prop.id === tool)) this.react(tool)
    },

    toggleSound() {
      const sound = !this.data.sound
      this.rest()
      this.setData({ sound, line: sound ? '音效和轻振动已开启' : '安静模式，嘘～' })
      if (sound) this.feedback()
      else if (this.player) this.player.stop()
      this.timer = setTimeout(() => this.rest(), 1400)
    },

    feedback() {
      if (!this.data.sound) return
      if (wx.createInnerAudioContext) {
        try {
          if (!this.player) {
            this.player = wx.createInnerAudioContext()
            this.player.src = '/assets/pop.wav'
          }
          this.player.stop()
          this.player.play()
        } catch (error) {
          // Some WebViews disable audio. Keep the interaction and its timer running.
          this.player = null
        }
      }
      if (wx.vibrateShort && (this.lastBuzz === undefined || Date.now() - this.lastBuzz > 200)) {
        this.lastBuzz = Date.now()
        wx.vibrateShort({ type: 'light', fail() {} })
      }
    },

    measure() {
      if (this.createSelectorQuery) {
        this.createSelectorQuery().select('.scene').boundingClientRect(box => {
          if (box && box.width) this.sceneWidth = box.width
        }).exec()
      }
    },

    grab(event) {
      if (this.data.action === 'fly' || !event.touches.length) return
      if (event.touches.length > 1 && this.gesture) {
        this.drag(event)
        return
      }
      this.stopMotion()
      this.ignoreTap = false
      this.gesture = gestures.start(event.touches[0], this.sceneWidth || 375, Date.now())
      if (event.touches.length > 1) return this.drag(event)
      this.holdTimer = setTimeout(() => {
        this.gesture.mode = 'drag'
        this.setData({ action: 'drag', eyes: 'eyes', pose: 'transform:translateY(-5%) rotate(6deg)',
          squeeze: '', hits: 0, trick: '', effects: [], line: '哎？怎么悬空了！' })
      }, 280)
    },

    drag(event) {
      if (!this.gesture) return
      const update = gestures.move(this.gesture, event.touches, Date.now())
      if (!update) return
      clearTimeout(this.holdTimer)
      const action = this.gesture.mode
      if (this.data.action !== action) {
        Object.assign(update, { action, eyes: 'eyes', hits: 0, trick: '', effects: [],
          line: action === 'pinch' ? '脸都要变成麻糬了！' : '轻放，轻放！' })
      }
      this.setData(update)
    },

    drop(event) {
      if (!this.gesture || event.touches.length) return
      const g = this.gesture
      this.stopMotion()
      if (g.mode === 'tap') {
        // A quick touch is followed by a native tap, unless the platform cancels it.
        this.react('pet')
        return
      }
      if (g.mode === 'pinch') {
        this.react('land', '呼，脸蛋弹回来啦！')
        return
      }
      const ball = gestures.release(g, Date.now())
      if (!ball || (wx.prefersReducedMotion && wx.prefersReducedMotion())) {
        this.react('land', '爪子终于着地了！')
        return
      }
      this.setData({ action: 'fly', line: '团团！我要上天啦！' })
      const started = Date.now()
      this.flightTimer = setInterval(() => {
        const elapsed = Date.now() - started
        if (elapsed >= gestures.duration) this.react('land', '安全着陆！给几分？')
        else this.setData({ pose: gestures.flight(ball, elapsed) })
      }, 24)
    },

    cancelGrab() {
      this.ignoreTap = true
      this.rest()
    },

    hop() { this.react('hop'); this.earn('hop') },
    pet() {
      if (!this.ignoreTap && this.data.action !== 'fly') this.react('pet')
      this.ignoreTap = false
    },
    punch() { this.react('punch') },

    hug() {
      this.react('hug')
      this.triggerEvent('hug')
      this.earn('hug')
    },

    edit(event) { this.openEditor(event.currentTarget.dataset.mode) },

    openEditor(mode) {
      if (this.data.mode || !['closet', 'decor'].includes(mode)) return
      this.rest()
      this.updateWallet()
      this.setData({ mode, notice: '', decorTab: 'place', tour: {} })
      wx.pageScrollTo({ scrollTop: 0, duration: 0 })
      this.measure()
    },

    decorPage(event) {
      const { panel } = event.currentTarget.dataset
      if (this.data.mode !== 'decor' || !['place', 'rooms', 'sets'].includes(panel)) return
      this.endMove()
      this.setData({ decorTab: panel, tour: {}, notice: '' })
    },

    viewRoom(event) {
      if (this.data.mode !== 'decor' || this.data.decorTab !== 'rooms') return
      const target = this.data.rooms.find(s => s.id === event.currentTarget.dataset.room)
      if (!target) return
      this.endMove()
      const next = target.open ? studio.switchRoom(this.data, target) : {}
      this.setData({ ...next, tour: target.open ? {} : target, notice: '' })
      wx.pageScrollTo({ scrollTop: 0, duration: 0 })
    },

    roomAction(event) {
      const op = event.currentTarget.dataset.project
      const target = market.spaces.find(s => s.id === this.data.tour.id && s.price)
      if (this.data.mode !== 'decor' || this.data.decorTab !== 'rooms' || !target || !['wish', 'build'].includes(op)) return
      const commit = () => {
        const changed = this.updateWallet(w => {
          if (w.expanded?.includes(target.id)) return false
          if (op === 'wish') {
            if (w.wish === target.id) delete w.wish
            else w.wish = target.id
          } else {
            if (w.balance < target.price) return false
            w.balance -= target.price
            w.expanded = [...(w.expanded || []), target.id]
            if (w.wish === target.id) delete w.wish
          }
          return true
        })
        if (this.data.walletError) return
        const room = this.data.rooms.find(s => s.id === target.id)
        if (room.open) {
          this.setData({ ...studio.switchRoom(this.data, room), tour: {}, decorTab: 'place',
            notice: changed ? '已扩建，摆好家具后记得保存。' : '这间已拥有，直接布置吧。' })
        } else this.setData({ tour: room, notice: changed ? '' : '余额不足，未扣币。' })
      }
      if (op === 'wish') return commit()
      if (this.data.balance < target.price) return
      wx.showModal({ title: '扩建' + target.label + '？',
        content: '花费 ' + target.price + ' 枚萝萝币立即解锁。之后取消布置也会保留房间，不退币。',
        success: res => { if (res.confirm) commit() } })
    },

    arrangeSet(event) {
      if (this.data.mode !== 'decor' || this.data.decorTab !== 'sets') return
      const suite = this.data.suites.find(s => s.id === event.currentTarget.dataset.suite)
      if (!suite?.ready) return
      const layout = {}
      for (const [id, [x, y]] of Object.entries(suite.placement)) {
        layout[id] = studio.position(this.data.pieces.find(p => p.id === id), x, y)
      }
      this.endMove()
      this.setData({ layout, decorTab: 'place', notice: '已试摆「' + suite.name + '」，保存后可在家具互动里玩。' })
      wx.pageScrollTo({ scrollTop: 0, duration: 0 })
    },

    playSet(event) {
      if (this.data.mode) return
      const suite = this.data.fitted.find(s => s.id === event.currentTarget.dataset.scene)
      if (!suite) return
      this.setData({ dailyPanel: '' })
      this.react('party-' + suite.id, suite.line)
    },

    choose(event) {
      const { field, id } = event.currentTarget.dataset
      const allowed = this.data.mode === 'closet' ? ['accessory', 'outfit'] : ['background']
      if (!this.data.mode || !allowed.includes(field) || (field === 'background' && this.data.space !== 'home')) return
      const options = { outfit: this.data.outfits, accessory: this.data.hats, background: this.data.backgrounds }
      if (options[field].some(item => item.id === id)) {
        this.setData({ [field]: id, notice: '' })
      }
    },

    shuffle() {
      if (this.data.mode !== 'closet') return
      this.setData({
        outfit: studio.different(this.data.outfits, this.data.outfit),
        accessory: studio.different(this.data.hats, this.data.accessory),
        notice: '',
      })
    },

    togglePiece(event) { this.toggleFurniture(event.currentTarget.dataset.piece) },

    toggleFurniture(id) {
      if (this.data.mode !== 'decor') return
      const piece = this.data.pieces.find(item => item.id === id)
      if (!piece) return
      this.endMove()
      const layout = { ...this.data.layout }
      if (layout[piece.id]) delete layout[piece.id]
      else layout[piece.id] = studio.position(piece, piece.x, piece.y)
      this.setData({ layout, notice: '' })
    },

    startMove(event) {
      const piece = this.data.pieces.find(item => item.id === event.currentTarget.dataset.piece)
      if (this.data.mode !== 'decor' || !piece || this.move || !event.touches.length) return
      const point = this.data.layout[piece.id]
      if (!point) return
      const finger = event.touches[0]
      this.move = { piece, point, x: finger.clientX, y: finger.clientY, width: this.sceneWidth || 375 }
      this.setData({ moving: piece.id, notice: '' })
    },

    movePiece(event) {
      if (!this.move || event.touches.length !== 1) return
      const { piece, point, x, y, width } = this.move
      const finger = event.touches[0]
      const next = studio.position(piece, point.x + (finger.clientX - x) * 100 / width,
        point.y + (finger.clientY - y) * 100 / (width * .72))
      this.setData({ layout: { ...this.data.layout, [piece.id]: next } })
    },

    endMove() {
      if (!this.move) return
      this.move = null
      this.setData({ moving: '' })
    },

    resetDesign() {
      this.endMove()
      if (this.data.mode === 'closet') this.setData({ outfit: 'plain', accessory: 'bow', notice: '' })
      if (this.data.mode === 'decor' && !this.data.tour.id) {
        this.setData({ layout: {}, background: this.data.space === 'home' ? 'room' : this.data.space, notice: '' })
      }
    },

    cancelDesign() {
      this.endMove()
      this.setData({ space: 'home', otherRooms: null, ...this.saved, tour: {}, mode: '', notice: '' })
    },

    saveDesign() {
      if (!['closet', 'decor'].includes(this.data.mode) || this.data.tour.id) return
      this.endMove()
      const next = studio.design(this.data)
      try {
        wx.setStorageSync(designKey, next)
      } catch (error) {
        this.setData({ notice: '保存失败，请检查本机存储后重试。' })
        return
      }
      this.saved = next
      const closet = this.data.mode === 'closet'
      this.setData({ mode: '', notice: '', fitted: studio.fitted(next.layout, this.data.pieces) })
      this.earn('design')
      this.react('hop', closet ? '新造型穿好啦！' : '小屋布置好啦！')
    },

    dress() {
      if (this.data.mode) return
      const accessory = this.data.accessory === 'bow' ? 'flower' : 'bow'
      this.setData({ accessory })
      this.react('hop', accessory === 'flower' ? '给团团戴上一朵小花！' : '粉色蝴蝶结，好看！')
      const next = studio.design(this.data)
      try {
        wx.setStorageSync(designKey, next)
        this.saved = next
      } catch (error) {
        this.setData({ line: '换好啦，这次只能暂时戴着。' })
      }
    },
  },
})
