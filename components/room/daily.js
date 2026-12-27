// Local sky and short-lived scenes never write to the diary, wallet or wardrobe.
const weather = [
  { id: '', label: '自动' }, { id: 'clear', label: '晴天' }, { id: 'rain', label: '小雨' },
  { id: 'petal', label: '花雨' }, { id: 'snow', label: '小雪' },
]
const moments = [
  { action: 'stretch', line: '小狮子伸了个大懒腰。' },
  { action: 'sway', line: '跟团团一起，左摇右摆～' },
  { action: 'rub', line: name => name + '蹭了蹭狮子的鬃毛。' },
  { action: 'peek', line: name => name + '在跟团团捉迷藏！' },
]
const activities = {
  sofa: '沙发好软，挤一挤吧！', cot: '嘘，团团在做甜甜的梦。', lamp: '暖灯亮啦，靠近一点～',
  pot: '小绿植喝饱水啦。', planter: '团团给小花浇了水。', nest: name => '猫窝准备好啦，去领养' + name + '吧！',
  books: '从前有一只爱吃布丁的兔子…', cloud: '碰一碰云朵，变个天气！',
  flowerCart: '满车的花，送给今天的团团。',
  teaStand: '团团给大家分点心啦！', chime: '叮铃～风从窗前跑过去了。', swing: '荡高一点，摸摸云！',
  luna: '月牙灯亮了，小狮子打了个哈欠。', tulip: '郁金香灯亮起来啦！', globe: '星愿球闪闪，许个愿吧。',
}
function sky(date, choice) {
  const hour = date.getHours()
  const phase = hour < 6 || hour >= 19 ? 'moon' : hour >= 17 ? 'sunset' : 'day'
  const phaseLabel = { moon: '夜晚', sunset: '黄昏', day: '白天' }[phase]
  const period = date.getDate() * 3 + date.getMonth() + Math.floor(hour / 3)
  const pick = weather.find(option => choice && option.id === choice) || weather[1 + period % 4]
  return { phase, phaseLabel, skyType: pick.id, skyLabel: pick.label }
}
const data = {
  ...sky(new Date(), ''), weatherOptions: weather, skyChoice: '', dailyPanel: '',
  flakes: Array.from({ length: 14 }, (_, i) => ({ id: i, left: (i * 37 + 6) % 100, delay: (i * 7 % 17) / 5 })),
}
const methods = {
  startDay(tab) {
    this.dayTab = tab
    clearTimeout(this.dayTimer)
    if (tab === 'shop') {
      const now = new Date()
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      this.dayTimer = setTimeout(() => {
        this.updateWallet()
        this.startDay('shop')
      }, midnight - now)
      return
    }
    if (tab !== 'home' && tab !== 'farm') return
    this.updateSky()
    const tick = () => {
      this.updateSky()
      if (tab === 'home' && !this.data.mode && !this.data.action && !this.data.line &&
          !this.data.dailyPanel && !this.gesture && !(wx.prefersReducedMotion && wx.prefersReducedMotion())) {
        const options = moments.slice(0, this.data.hasCat && !this.data.layout.nest ? 4 : 2).filter(m => m.action !== this.lastMoment)
        const moment = options[Math.floor(Math.random() * options.length)]
        this.lastMoment = moment.action
        this.react(moment.action, typeof moment.line === 'function' ? moment.line(this.data.catName) : moment.line)
      }
      this.dayTimer = setTimeout(tick, 22000)
    }
    this.dayTimer = setTimeout(tick, 22000)
  },
  updateSky() {
    const now = sky(new Date(), this.data.skyChoice)
    if (now.phase !== this.data.phase || now.skyType !== this.data.skyType) this.setData(now)
  },
  toggleDaily(event) {
    const panel = event.currentTarget.dataset.daily
    if (this.data.mode || !['weather', 'furniture'].includes(panel)) return
    const close = this.data.dailyPanel === panel
    this.rest()
    this.setData({ dailyPanel: close ? '' : panel })
  },
  setSky(event) {
    const choice = event.currentTarget.dataset.sky || ''
    if (!weather.some(option => option.id === choice)) return
    this.setData({ skyChoice: choice, ...sky(new Date(), choice), dailyPanel: '' })
  },
  playPiece(event) {
    const id = event.currentTarget.dataset.play
    if (this.data.mode || !this.data.layout[id] || !activities[id]) return
    if (id === 'cloud') {
      const i = weather.findIndex(w => w.id === this.data.skyType)
      this.setSky({ currentTarget: { dataset: { sky: weather[i % 4 + 1].id } } })
    }
    this.setData({ dailyPanel: '' })
    const line = id === 'nest' && this.data.hasCat ? this.data.catName + '窝好啦，呼噜噜～' : activities[id]
    this.react('using-' + id, typeof line === 'function' ? line(this.data.catName) : line)
  },
}
module.exports = { data, methods, sky }
