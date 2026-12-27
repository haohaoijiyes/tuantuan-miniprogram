// Both games use elapsed play time. No network, daily tasks or currency.
const key = 'tuantuan.games'
const length = 30000
const fish = [
  { icon: 'peachfin', label: '蜜桃鱼', points: 1 },
  { icon: 'bluefin', label: '蓝莓鱼', points: 2 },
  { icon: 'sunfin', label: '小金鱼', points: 3 },
]
function records(stored = wx.getStorageSync(key)) {
  if (stored === '') return { stars: 0, fishing: 0 }
  if (!stored || ![stored.stars, stored.fishing].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw Error('Invalid game scores')
  }
  return { stars: stored.stars, fishing: stored.fishing }
}
const emptyDrops = () => Array.from({ length: 4 }, () => ({ icon: 'wish', x: 50, y: -20 }))
const fresh = () => ({
  score: 0, seconds: length / 1000, mood: '', message: '', playerX: 50, drops: emptyDrops(),
  hook: 'idle', catchIcon: fish[0].icon, catches: [0, 0, 0], newBest: false,
})
const data = {
  game: '', roundState: 'ready', best: 0, gameWarning: '', slots: [0, 1, 2, 3], species: fish,
  gameHat: 'bow', gameCoat: 'plain', gameCollar: 'mint', ...fresh(),
}

// Resolve each drop once, at the height of the rabbit's ears. The first star is centred.
function fall(round, elapsed, state) {
  const drops = emptyDrops()
  let score = state.score
  while (round.next <= elapsed) {
    const i = round.index++
    const duration = 2050 - round.next / 45
    round.objects.push({
      slot: i % drops.length, born: round.next, duration, lion: i % 4 === 2,
      x: i === 0 ? 50 : 10 + Math.floor(Math.random() * 81),
    })
    round.next += 920 - round.next / 105
  }
  round.objects = round.objects.filter(obj => {
    const age = (elapsed - obj.born) / obj.duration
    if (age >= 1 && !obj.checked) {
      obj.checked = true
      if (Math.abs(obj.x - state.playerX) <= 14) {
        round.until = elapsed + 530
        round.mood = obj.lion ? 'oops' : 'yay'
        round.message = obj.lion ? (score ? '被小狮子撞到啦 −1' : '哎呀，小狮子！') : '接住啦！ +1'
        score = Math.max(0, score + (obj.lion ? -1 : 1))
        return false
      }
    }
    const y = -5 + 82 * (.55 * age + .45 * age * age)
    if (y > 108) return false
    drops[obj.slot] = { icon: obj.lion ? 'rascal' : 'wish', x: obj.x, y: Math.round(y * 10) / 10 }
    return true
  })
  return { drops, score, mood: elapsed < round.until ? round.mood : '',
    message: elapsed < round.until ? round.message : '' }
}

function hookState(round, elapsed) {
  if (round.cast === null) return { hook: 'idle', message: '', mood: '' }
  if (elapsed < round.bite) return { hook: 'waiting', message: '嘘，等鱼漂沉下去…', mood: '' }
  if (elapsed < round.deadline) return { hook: 'bite', message: '咬钩啦！快收竿！', mood: 'bite' }
  round.cast = null
  round.until = elapsed + 850
  return { hook: 'missed', message: '鱼溜走啦，再试一次！', mood: 'oops' }
}

const methods = {
  openGame(event) {
    const game = event.currentTarget.dataset.game
    if (!['stars', 'fishing'].includes(game) || this.data.tab !== 'home') return
    const room = this.selectComponent && this.selectComponent('#my-room')
    const look = room && room.data
    if (look && look.mode) {
      if (['closet', 'decor'].includes(look.mode)) wx.showModal({
        title: '放弃未保存的搭配？', content: '进入小游戏会取消这次编辑。', confirmText: '去玩',
        success: result => {
          if (result.confirm) {
            room.cancelDesign()
            this.openGame(event)
          }
        },
      })
      return
    }
    if (room) { room.rest(); room.startDay('arcade') }
    this.stopBreathing()
    this.setData({ tab: 'arcade', game, panel: '', roundState: 'ready', ...fresh(),
      gameHat: look ? look.accessory : 'bow', gameCoat: look ? look.outfit : 'plain',
      gameCollar: look ? look.cat.collar : 'mint' })
    this.loadBest()
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
    wx.nextTick(() => this.measureBoard())
  },

  measureBoard() {
    if (this.data.game && wx.createSelectorQuery) {
      wx.createSelectorQuery().select('.game-board').boundingClientRect(rect => {
        if (rect && rect.width) this.board = rect
      }).exec()
    }
  },

  loadBest() {
    try {
      this.setData({ best: records()[this.data.game], gameWarning: '' })
    } catch {
      this.setData({ best: '—', gameWarning: '读不到最高分，本局仍然能玩。' })
    }
  },

  startGame() {
    if (!this.data.game || !['ready', 'over'].includes(this.data.roundState)) return
    this.loadBest()
    this.match = { start: Date.now(), next: 0, index: 0, until: 0, objects: [], cast: null }
    this.setData({ ...fresh(), roundState: 'playing' })
    this.measureBoard()
    this.runClock()
  },

  runClock() {
    clearInterval(this.gameTimer)
    this.gameTimer = setInterval(() => this.tickGame(), this.data.game === 'stars' ? 40 : 80)
    this.tickGame()
  },

  tickGame() {
    if (this.data.roundState !== 'playing') return
    const r = this.match
    const elapsed = Math.min(length, Math.max(0, Date.now() - r.start))
    const seconds = Math.ceil((length - elapsed) / 1000)
    const change = seconds === this.data.seconds ? {} : { seconds }
    if (this.data.game === 'stars') Object.assign(change, fall(r, elapsed, this.data))
    else if (elapsed >= r.until) {
      const current = hookState(r, elapsed)
      if (current.hook !== this.data.hook) Object.assign(change, current)
    }
    if (Object.keys(change).length) this.setData(change)
    if (elapsed >= length) this.finishGame()
  },

  pauseGame() {
    if (this.data.roundState !== 'playing') return
    this.tickGame()
    if (this.data.roundState !== 'playing') return
    this.match.paused = Date.now()
    clearInterval(this.gameTimer)
    this.setData({ roundState: 'paused' })
  },

  resumeGame() {
    if (this.data.roundState !== 'paused') return
    this.match.start += Date.now() - this.match.paused
    this.setData({ roundState: 'playing' })
    this.measureBoard()
    this.runClock()
  },

  finishGame() {
    clearInterval(this.gameTimer)
    const { game, score } = this.data
    const result = { roundState: 'over', seconds: 0, drops: emptyDrops(), hook: 'idle',
      message: '', mood: score > 0 ? 'yay' : 'oops', gameWarning: '' }
    try {
      const saved = records()
      result.newBest = score > saved[game]
      if (result.newBest) wx.setStorageSync(key, { ...saved, [game]: score })
      result.best = Math.max(score, saved[game])
    } catch {
      result.newBest = false
      result.gameWarning = '最高分未能保存，本局分数仍可查看。'
    }
    this.setData(result)
  },

  leaveGame() {
    if (this.data.roundState === 'playing') {
      this.pauseGame()
      if (this.data.roundState === 'paused') return
    }
    clearInterval(this.gameTimer)
    this.match = null
    this.setData({ game: '', roundState: 'ready', tab: 'home' })
    const room = this.selectComponent && this.selectComponent('#my-room')
    if (room) room.startDay('home')
    wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },

  slideGame(event) {
    if (this.data.game !== 'stars' || this.data.roundState !== 'playing' || !event.touches.length) return
    const rect = event.board || this.board
    if (!rect || !rect.width) return
    const x = (event.touches[0].clientX - rect.left) * 100 / rect.width
    this.setData({ playerX: Math.max(10, Math.min(90, Math.round(x))) })
  },

  stepGame(event) {
    if (this.data.roundState !== 'playing' || this.data.game !== 'stars') return
    this.setData({ playerX: Math.max(10, Math.min(90, this.data.playerX + Number(event.currentTarget.dataset.step))) })
  },

  reel() {
    if (this.data.game !== 'fishing' || this.data.roundState !== 'playing') return
    this.tickGame()
    if (this.data.roundState !== 'playing') return
    const r = this.match
    const elapsed = Date.now() - r.start
    if (elapsed < r.until) return
    if (r.cast === null) {
      r.cast = elapsed
      r.bite = elapsed + 1250 + Math.floor(Math.random() * 1450)
      r.deadline = r.bite + 1250
      this.setData(hookState(r, elapsed))
      return
    }
    r.cast = null
    r.until = elapsed + 900
    if (elapsed < r.bite || elapsed >= r.deadline) {
      this.setData({ hook: 'missed', message: '太早啦！' + this.data.catName + '钓到了空气。', mood: 'oops' })
      return
    }
    const roll = Math.random()
    const index = roll < .5 ? 0 : roll < .85 ? 1 : 2
    const prize = fish[index]
    const catches = this.data.catches.slice()
    catches[index]++
    this.setData({ catches, score: this.data.score + prize.points, catchIcon: prize.icon, hook: 'caught',
      message: prize.label + '上钩！ +' + prize.points, mood: 'yay' })
  },
}

module.exports = { data, methods, records }
