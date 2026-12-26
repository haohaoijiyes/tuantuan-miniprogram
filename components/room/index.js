const gestures = require('./gestures')
const props = [
  { id: 'hammer', label: '充气锤' },
  { id: 'slipper', label: '小拖鞋' },
  { id: 'pie', label: '奶油派' },
  { id: 'feather', label: '挠痒痒' },
  { id: 'water', label: '水枪' },
]
const milestones = { 5: 'stars', 10: 'burst', 20: 'shield', 30: 'dodge', 50: 'spin', 100: 'flag' }
const accessoryKey = 'tuantuan.accessory'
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
        if (previous && moodReplies[value]) {
          this.react(value === 'happy' ? 'hop' : 'pet', moodReplies[value])
        }
      },
    },
  },

  data: {
    accessory: 'bow',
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
      try {
        if (wx.getStorageSync(accessoryKey) === 'flower') this.setData({ accessory: 'flower' })
      } catch (error) {
        // 换装存储不可用时仍可在本次会话试玩。
      }
    },
    ready() { this.measure() },
    detached() {
      this.stopMotion()
      if (this.player) this.player.destroy()
      this.player = null
    },
  },

  pageLifetimes: {
    resize() { this.rest(); this.measure() },
    hide() {
      if (this.player) this.player.stop()
      this.rest()
    },
  },

  methods: {
    stopMotion() {
      clearTimeout(this.timer)
      clearTimeout(this.holdTimer)
      clearInterval(this.flightTimer)
      if (this.gesture) this.ignoreTap = true
      this.gesture = null
    },

    rest() {
      this.stopMotion()
      this.setData({ action: '', eyes: 'eyes', line: '', hits: 0, pose: '', squeeze: '', effects: [], trick: '' })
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
      if (isHit || action === 'land') this.feedback()
      this.timer = setTimeout(() => this.rest(), isHit ? 1250 : 2200)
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

    hop() { this.react('hop') },
    pet() {
      if (!this.ignoreTap && this.data.action !== 'fly') this.react('pet')
      this.ignoreTap = false
    },
    punch() { this.react('punch') },

    hug() {
      this.react('hug')
      this.triggerEvent('hug')
    },

    dress() {
      const accessory = this.data.accessory === 'bow' ? 'flower' : 'bow'
      this.setData({ accessory })
      this.react('hop', accessory === 'flower' ? '给团团戴上一朵小花！' : '粉色蝴蝶结，好看！')
      try {
        wx.setStorageSync(accessoryKey, accessory)
      } catch (error) {
        this.setData({ line: '换好啦，这次只能暂时戴着。' })
      }
    },
  },
})
