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
  },

  lifetimes: {
    attached() {
      this.turns = {}
      try {
        if (wx.getStorageSync(accessoryKey) === 'flower') this.setData({ accessory: 'flower' })
      } catch (error) {
        // 换装存储不可用时仍可在本次会话试玩。
      }
    },
    detached() {
      clearTimeout(this.timer)
    },
  },

  pageLifetimes: {
    hide() {
      this.rest()
    },
  },

  methods: {
    rest() {
      clearTimeout(this.timer)
      this.setData({ action: '', line: '', hits: 0 })
    },

    react(action, message) {
      clearTimeout(this.timer)
      const hits = action === 'punch' ? this.data.hits + 1 : 0
      if (!message) {
        const index = this.turns[action] || 0
        message = replies[action][index]
        this.turns[action] = (index + 1) % replies[action].length
      }
      // 交替使用两组动画名称，让连续点击也能从第一帧开始。
      this.setData({ action, alternate: !this.data.alternate, line: message, hits })
      this.timer = setTimeout(() => this.rest(), action === 'punch' ? 1250 : 2200)
    },

    hop() { this.react('hop') },
    pet() { this.react('pet') },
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
