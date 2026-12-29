// Farm inventory and coins live together in tuantuan.market. All times are local device timestamps.
const P = require('./progress')
const crops = [
  { id: 'berryfruit', label: '草莓', time: 90, legacy: 90, price: 0, sell: 2 },
  { id: 'tomato', label: '番茄', time: 105, legacy: 60, price: 2, sell: 4 },
  { id: 'wheat', label: '小麦', time: 135, legacy: 90, price: 4, sell: 6 },
  { id: 'corn', label: '玉米', time: 180, legacy: 120, price: 6, sell: 9 },
  { id: 'watermelon', label: '西瓜', time: 285, priorTimes: [270], legacy: 180, price: 20, sell: 20 },
  { id: 'pumpkin', label: '南瓜', time: 360, legacy: 150, price: 18, sell: 20 },
  { id: 'blueberry', label: '蓝莓', time: 450, legacy: 100, price: 21, sell: 23 },
  { id: 'potato', label: '土豆', time: 120, price: 3, sell: 5 },
  { id: 'carrot', label: '胡萝卜', time: 150, price: 5, sell: 7 },
  { id: 'cucumber', label: '黄瓜', time: 195, price: 14, sell: 8, repeat: 2 },
  { id: 'lettuce', label: '生菜', time: 105, price: 2, sell: 4 },
  { id: 'grape', label: '葡萄', time: 330, price: 32, sell: 17, repeat: 3, lv: 2 },
  { id: 'pineapple', label: '菠萝', time: 390, price: 24, sell: 24, lv: 3 },
  { id: 'peach', label: '蜜桃', time: 480, price: 45, sell: 22, repeat: 3, lv: 5 },
  { id: 'apple', label: '脆苹果', time: 180, price: 6, sell: 7 },
  { id: 'orange', label: '甜橙', time: 180, price: 5, sell: 6 },
  { id: 'teaLeaf', label: '茶叶', time: 150, price: 4, sell: 5, type: 'ingredient' },
  { id: 'cocoaBean', label: '可可豆', time: 165, price: 6, sell: 7, type: 'ingredient' },
  { id: 'cassava', label: '木薯', time: 120, price: 3, sell: 4, type: 'ingredient' },
  { id: 'snowBerry', label: '白草莓', time: 540, sell: 32, rare: true },
  { id: 'goldPumpkin', label: '黄金南瓜', time: 660, sell: 38, rare: true },
  { id: 'rainbowCorn', label: '彩虹玉米', time: 600, sell: 35, rare: true },
]
const crafted = [
  ['fruitJam','原味果酱',28], ['cheese','原味奶酪',24],
  ['strawberryJam','草莓酱',14,'fruitJam'], ['blueberryJam','蓝莓酱',42,'fruitJam'],
  ['peachJam','蜜桃酱',40,'fruitJam'], ['pineappleJam','菠萝酱',44,'fruitJam'],
  ['milkCheese','鲜奶酪',16,'cheese'], ['goatCheese','羊奶酪',32,'cheese'], ['richCheese','浓醇奶酪',70,'cheese'],
  ['orangeJam','香橙果酱',19,'fruitJam'], ['appleJam','苹果酱',21,'fruitJam'],
  ['alpineCheese','高山奶酪',96,'cheese'], ['whiteOil','白松露油',118],
  ['flour','面粉',14], ['cloth','羊毛布',32], ['worsted','精纺羊毛布',85], ['cashmereCloth','羊绒布',110],
  ['oil','玉米油',22], ['truffleOil','松露油',55], ['brew','葡萄果酿',40], ['vinegar','苹果醋',30],
].map(([id,label,sell,icon]) => ({ id, label, sell, icon, type: 'material' }))
const produce = [
  ['honey','蜂蜜',12], ['goatMilk','羊奶',14], ['truffle','松露',24], ['goldEgg','金蛋',45],
  ['richMilk','特浓牛奶',48], ['jadeEgg','翡翠鸭蛋',52], ['fineWool','细羊毛',55], ['cashmere','山羊绒',55],
  ['wildHoney','百花蜜',60], ['alpineMilk','高山羊奶',65], ['whiteTruffle','白松露',80],
].map(([id,label,sell]) => ({ id, label, sell, type: 'ingredient' }))
const products = [
  ...crafted, ...produce,
  { id: 'duckegg', label: '鸭蛋', type: 'ingredient', sell: 11 },
  { id: 'wool', label: '羊毛', type: 'fiber', sell: 12 },
]
const provisions = [
  { id: 'cake', sell: 30, need: { berryfruit: 1, wheat: 1, egg: 1 }, category: 'sweet', label: '草莓蛋糕', type: 'food' },
  { id: 'pudding', sell: 15, need: { egg: 1, milk: 1 }, category: 'sweet', label: '焦糖布丁', type: 'food' },
  { id: 'cookie', sell: 18, need: { wheat: 1, egg: 1 }, category: 'sweet', label: '曲奇饼干', type: 'food' },
  { ...crops.find(c => c.id === 'apple'), type: 'food' },
  { id: 'egg', sell: 4, label: '鸡蛋', type: 'ingredient' },
  { id: 'boba', label: '珍珠奶茶', sell: 24, need: { teaLeaf: 1, cassava: 1, milk: 1 }, category: 'drink', type: 'drink' },
  { id: 'milk', sell: 6, label: '鲜牛奶', type: 'drink' },
  { id: 'cocoa', label: '热可可', sell: 18, need: { cocoaBean: 1, milk: 1 }, category: 'drink', type: 'drink' },
  { id: 'juice', label: '橙汁', sell: 16, need: { orange: 2 }, category: 'drink', type: 'drink' },
]
const supplies = [
  { id: 'enrich', label: '品质肥', price: 6, type: 'tool' },
  { id: 'feed', label: '催熟肥', price: 28, type: 'tool' },
  { id: 'planter', label: '花盆', price: 100, type: 'decor' },
  { id: 'mat', label: '野餐垫', price: 120, type: 'decor' },
]
const recipes = [
  { id: 'shake', category: 'drink', label: '草莓牛奶', need: { berryfruit: 1, milk: 1 }, type: 'drink', sell: 16 },
  { id: 'bread', category: 'meal', label: '香烤面包', need: { wheat: 2 }, type: 'food', sell: 20 },
  { id: 'omelet', category: 'meal', label: '番茄炒蛋', need: { tomato: 1, egg: 1 }, type: 'food', sell: 17 },
  { id: 'popcorn', category: 'sweet', label: '爆米花', need: { corn: 1 }, type: 'food', sell: 15 },
  { id: 'melonjuice', category: 'drink', label: '冰西瓜汁', need: { watermelon: 1 }, type: 'drink', sell: 21 },
  { id: 'chowder', category: 'meal', label: '玉米浓汤', need: { corn: 1, milk: 1 }, type: 'food', sell: 24 },
  { id: 'pancakes', category: 'sweet', label: '鲜奶松饼', need: { wheat: 1, egg: 1, milk: 1 }, type: 'food', sell: 30 },
  { id: 'applemilk', category: 'drink', label: '苹果奶昔', need: { apple: 1, milk: 1 }, type: 'drink', sell: 19 },
  { id: 'pumpkinsoup', category: 'meal', label: '奶香南瓜汤', need: { pumpkin: 2, milk: 1 }, type: 'food', sell: 60, unlock: 1 },
  { id: 'berryice', category: 'drink', label: '蓝莓冰沙', need: { blueberry: 2 }, type: 'drink', sell: 60, unlock: 3 },
  { id: 'berrytart', category: 'sweet', label: '蓝莓蛋挞', need: { blueberry: 2, duckegg: 1, wheat: 1 }, type: 'food', sell: 85, unlock: 5 },
  { id: 'salad', category: 'meal', label: '田园沙拉', need: { cucumber: 1, lettuce: 1, carrot: 1 }, type: 'food', sell: 31 },
  { id: 'fries', category: 'meal', label: '香脆薯角', need: { potato: 1, oil: 1 }, type: 'food', sell: 44 },
  { id: 'parfait', category: 'sweet', label: '蜜桃芭菲', need: { peach: 1, fruitJam: 1, milk: 1 }, type: 'food', sell: 78, unlock: 4 },
  { id: 'fizz', category: 'drink', label: '菠萝气泡饮', need: { pineapple: 1, vinegar: 1 }, type: 'drink', sell: 71, unlock: 3 },
  { id: 'waffle', category: 'sweet', label: '蜂蜜松饼', need: { flour: 1, honey: 1, goatMilk: 1 }, type: 'food', sell: 73, skill: 5 },
  { id: 'pie', category: 'sweet', label: '草莓乳酪派', need: { strawberryJam: 1, goatCheese: 1, flour: 1 }, type: 'food', sell: 88, skill: 6 },
  { id:'goldRice', label:'黄金蛋包饭', category:'meal', type:'food', need:{goldEgg:1,tomato:1,corn:1}, sell:85, unlock:3 },
  { id:'jadeCustard', label:'翡翠蛋羹', category:'meal', type:'food', need:{jadeEgg:1,milk:1}, sell:83, unlock:3 },
  { id:'whiteSoup', label:'白松露浓汤', category:'meal', type:'food', need:{whiteOil:1,potato:1,milk:1}, sell:166, skill:5 },
  { id:'alpineCake', label:'高山芝士蛋糕', category:'sweet', type:'food', need:{alpineCheese:1,flour:1,egg:1}, sell:148, skill:5 },
  { id:'jamBread', label:'蓝莓果酱面包', category:'meal', type:'food', need:{blueberryJam:1,flour:1,egg:1}, sell:82, unlock:2 },
  { id:'peachJelly', label:'蜜桃奶冻', category:'sweet', type:'food', need:{peachJam:1,milk:1}, sell:65, unlock:2 },
  { id:'pinePie', label:'菠萝派', category:'sweet', type:'food', need:{pineappleJam:1,flour:1,egg:1}, sell:84, unlock:2 },
  { id:'applePie', label:'苹果派', category:'sweet', type:'food', need:{appleJam:1,flour:1,egg:1}, sell:61, unlock:1 },
  { id:'orangeCake', label:'香橙蛋糕', category:'sweet', type:'food', need:{orangeJam:1,flour:1,egg:1}, sell:60, unlock:1 },
  { id:'vegSoup', label:'田园蔬菜汤', category:'meal', type:'food', need:{cucumber:1,lettuce:1,tomato:1,potato:1}, sell:38 },
  { id: 'snowCake', category: 'sweet', label: '白雪蛋糕', need: { snowBerry: 1, flour: 1, cheese: 1 }, type: 'food', sell: 165, skill: 10, hidden: true, grade: 2 },
  { id: 'risotto', category: 'meal', label: '金穗焗饭', need: { goldPumpkin: 1, truffleOil: 1, cheese: 1 }, type: 'food', sell: 215, stars: 3, hidden: true },
  { id: 'aurora', category: 'drink', label: '极光果露', need: { rainbowCorn: 1, brew: 1, wildHoney: 1 }, type: 'drink', sell: 150, stars: 4, hidden: true },
]
const seeds = crops.map(c => ({ id: c.id + 'Seed', label: c.label + '种子', price: c.price, icon: c.id, type: 'seed' }))
// Preserve the original catalog order for existing orders and inventories.
const harvests = crops.filter(c => !provisions.some(s => s.id === c.id))
  .map(c => ({ type: c.id === 'wheat' ? 'ingredient' : 'food', ...c }))
const catalog = [...harvests, ...recipes, ...provisions, ...supplies, ...products, ...seeds]
const byId = id => catalog.find(item => item.id === id)
const expansion = [150, 350, 750, 1200, 1800, 2600, 3600, 4800, 6500]
const tabs = [
  { id: 'land', label: '菜园', icon: 'seedling', tip: '离开也会长，成熟后不会枯萎。' },
  { id: 'ranch', label: '牧场', icon: 'cow', tip: '前四只免费。点头像摸摸，喂喜欢的作物加倍亲近。' },
  { id: 'work', label: '工坊', icon: 'mill', tip: '每台起步 2 格，按顺序自动制作，离线也继续。' },
  { id: 'cook', label: '厨房', icon: 'pancakes', tip: '食材显示已有 / 所需，点缺料按钮去补齐。' },
  { id: 'cafe', label: '餐厅', icon: 'cafe', tip: '每桌上一份菜，客人会耐心等你。' },
  { id: 'bag', label: '背包', icon: 'rucksack', tip: '收获和料理都在这里，卖出可赚萝萝币。' },
  { id: 'fair', label: '集市', icon: 'apple', tip: '这里卖种子、肥料和布置。食材去菜园和牧场收，料理去厨房做。' },
  { id: 'order', label: '订单', icon: 'wish', tip: '心愿单不限时。每日委托零点换新，优先交低品质。' },
  { id: 'journal', label: '成长', icon: 'medal', tip: '每项技能满级 10 级，图鉴保留最高品质。' },
  { id: 'outing', label: '野餐', icon: 'basket' },
]
const groups = [
  { id: 'tools', label: '农资' }, { id: 'decor', label: '布置' },
]
const all = { id: 'all', label: '全部' }
const filters = {
  bag: [all, { id: 'grocer', label: '粮蔬' }, { id: 'fruit', label: '水果' },
    { id: 'animal', label: '牧产' }, { id: 'material', label: '加工品' },
    { id: 'food', label: '美食' }, { id: 'drinks', label: '饮品' }, { id: 'seed', label: '种子' },
    { id: 'tools', label: '农资' }, { id: 'decor', label: '布置' }],
  fair: groups,
  cook: [all, { id: 'ready', label: '可做' }, { id: 'meal', label: '主食' },
    { id: 'sweet', label: '甜点' }, { id: 'drink', label: '饮品' }],
}
function groupOf(item) {
  if (item.time || (item.type === 'material' && item.id !== 'cloth') || item.type === 'ingredient' || ['milk', 'egg', 'apple', 'duckegg'].includes(item.id)) return 'grocer'
  return { drink: 'drinks', food: 'food', decor: 'decor' }[item.type] || 'tools'
}

const animals = [
  { id: 'hen', rare: ['goldEgg'], label: '小母鸡', output: 'egg', seconds: 120, legacy: 60, staple: '谷粒', crop: 'wheat', collect: '捡蛋' },
  { id: 'cow', rare: ['richMilk'], label: '小奶牛', output: 'milk', seconds: 180, legacy: 120, staple: '牧草', crop: 'corn', collect: '挤奶' },
  { id: 'duck', rare: ['jadeEgg'], label: '小黄鸭', output: 'duckegg', seconds: 240, legacy: 90, staple: '稻谷', crop: 'blueberry', collect: '捡鸭蛋' },
  { id: 'sheep', rare: ['fineWool'], label: '小绵羊', output: 'wool', seconds: 360, legacy: 150, staple: '青草', crop: 'pumpkin', collect: '剪羊毛' },
  { id: 'bee', label: '小蜜蜂', output: 'honey', rare: ['wildHoney'], price: 300, seconds: 300, staple: '花粉', crop: 'berryfruit', collect: '采蜜' },
  { id: 'goat', label: '小山羊', output: 'goatMilk', rare: ['alpineMilk','cashmere'], price: 540, seconds: 360, staple: '青草', crop: 'carrot', collect: '挤羊奶' },
  { id: 'pig', label: '小花猪', output: 'truffle', rare: ['whiteTruffle'], price: 900, seconds: 600, staple: '麦麸', crop: 'potato', collect: '找松露' },
]
const ranchProducts = animals.flatMap(a => [a.output, ...a.rare])
function bagGroup(item) {
  if (['apple','orange','berryfruit','watermelon','blueberry','grape','pineapple','peach','snowBerry'].includes(item.id)) return 'fruit'
  if (item.time) return 'grocer'
  if (ranchProducts.includes(item.id)) return 'animal'
  if (item.type === 'material' || item.type === 'seed') return item.type
  return groupOf(item)
}
const textileLinks = {
  fineWool: { panel:'work', label:'去织布' }, cashmere: { panel:'work', label:'去织布' },
  worsted: { panel:'order', label:'去订单' }, cashmereCloth: { panel:'order', label:'去订单' },
}
const barnPrices = [350, 800, 1500]
const animalLines = { bee: '嗡嗡，采蜜去啦！', goat: '小山羊低头蹭蹭你。', pig: '小花猪拱了拱泥土。', hen: '咯咯哒，小母鸡歪着头看团团。', cow: '哞～奶牛摇摇尾巴。', duck: '嘎嘎，小黄鸭拍了拍翅膀！', sheep: '咩～小绵羊蹭了蹭团团。' }
// Keep a running cycle on the schedule in effect when it began. Old saves have no duration.
const cycleTime = (seconds, slow) => seconds * (slow ? 60 : 1)
const cropTimes = crop => [crop.time, ...(crop.priorTimes || [])]
const slowPlot = plot => cropTimes(byId(plot.id)).some(time => plot.duration === cycleTime(time, true))
const yieldOf = plot => slowPlot(plot) ? 3 : 2
function sow(id, planted, slow) {
  return { id, planted, watered: false, fed: false, duration: cycleTime(byId(id).time, slow) }
}
function timing(cycle, ...times) {
  if (cycle.duration === undefined) return {}
  if (!times.some(time => cycle.duration === time || (!cycle.fed && cycle.duration === cycleTime(time, true)))) throw Error('Invalid production time')
  return { duration: cycle.duration }
}
function span(seconds) {
  if (seconds >= 3600) return Math.floor(seconds / 3600) + '小时' + span(seconds % 3600)
  const mins = Math.floor(seconds / 60)
  return (mins ? mins + '分' : '') + (seconds % 60 ? seconds % 60 + '秒' : '')
}
function clock(seconds) {
  if (seconds >= 3600) {
    const minutes = Math.ceil(seconds / 60)
    return minutes % 60 ? span(minutes * 60).replace('小时', '时') : span(minutes * 60)
  }
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
function animalState(animal, pen, now) {
  if (!pen) return { stage: 'empty' }
  if (pen.started === null) return { stage: 'idle' }
  const extraYield = pen.duration === cycleTime(animal.seconds, true)
  const duration = (pen.duration ?? animal.legacy) / (pen.extra ? 2 : 1)
  const left = Math.max(0, duration - Math.floor(Math.max(0, now - pen.started) / 1000))
  return { stage: left ? 'waiting' : 'ready', left, countdown: clock(left), slow: extraYield,
    amount: (pen.extra ? 3 : 1) + Number(pen.rounds >= 3) + Number(extraYield),
    progress: Math.floor(100 * (duration - left) / duration) }
}
function slots(f) {
  return (f.barn || 0) - animals.filter(a => a.price && f.herd?.[a.id]).length
}
function livestock(f, now, slow, feedBest) {
  return animals.map(a => ({
    ...a, nickname: f.herd?.[a.id]?.name || a.label, specialName: a.rare.map(id => byId(id).label).join('、'),
    hearts: P.hearts(f.herd?.[a.id]),
    love: [1,2,3,4,5].map(n => ({ n, filled: n <= P.hearts(f.herd?.[a.id]) })),
    bond: f.herd?.[a.id]?.bond || 0, wait: span(cycleTime(a.seconds, slow)), fast: span(cycleTime(a.seconds, slow) / 2), ...animalState(a, f.herd && f.herd[a.id], now),
    rounds: f.herd?.[a.id]?.rounds || 0,
    product: byId(a.output).label, stock: f.bag[a.output] || 0,
    feedQuality: P.ranks[P.pick(f,a.crop,feedBest)], fedQuality:P.ranks[f.herd?.[a.id]?.feedGrade],
    cropLabel: byId(a.crop).label, available: f.bag[a.crop] || 0,
  }))
}
function readHerd(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid herd')
  const herd = {}
  for (const id of Object.keys(value)) {
    const animal = animals.find(a => a.id === id)
    if (!animal) throw Error('Invalid animal')
    const { started, extra } = value[id]
    if (typeof extra !== 'boolean' || (started === null ? extra : !Number.isSafeInteger(started) || started < 0)) {
      throw Error('Invalid feed time')
    }
    if (started !== null && !animal.legacy && value[id].duration === undefined) throw Error('Missing cycle')
    herd[id] = { started, extra, ...timing(value[id], animal.seconds) }
    const { name, bond, day, daily, feedGrade } = value[id]
    if (feedGrade !== undefined) {
      if (!extra || !Number.isInteger(feedGrade) || feedGrade < 1 || feedGrade > 3) throw Error('Invalid feed grade')
      herd[id].feedGrade = feedGrade
    }
    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim() || [...name].length > 8) throw Error('Invalid animal name')
      herd[id].name = name
    }
    if (bond !== undefined) {
      if (![bond,day,daily].every(n => Number.isSafeInteger(n) && n >= 0) || bond > 24 || daily > 4) throw Error('Invalid affection')
      Object.assign(herd[id], { bond, day, daily })
    }
    const rounds = value[id].rounds
    if (rounds !== undefined) {
      if (!Number.isInteger(rounds) || rounds < 0 || rounds > 3) throw Error('Invalid growth')
      herd[id].rounds = rounds
    }
  }
  return herd
}
const cafeBase = r => r.sell + 5
const orders = [...crops.filter(c => !c.rare && !c.lv && !c.repeat && c.legacy).map(c => ({ id: c.id, qty: 2, pay: 2 * c.sell + 4 })),
  ...catalog.filter(c => c.need && !c.unlock && !c.skill && !c.hidden && !c.need.oil).map(c => ({ id: c.id, qty: 1, pay: c.sell + 3 }))]
function lionOrder(f) {
  const order = orders.find(o => o.id === f.order)
  if (!(f.bag[f.order] >= order.qty)) return order
  const item = byId(f.order)
  const sale = P.quote(f,item,order.qty)
  return { ...order, pay:order.pay + sale.total - item.sell * order.qty, highest:sale.highest, breakdown:sale.breakdown }
}
const draw = list => list[Math.floor(Math.random() * list.length)]
const positive = n => Number.isSafeInteger(n) && n > 0
function initial() {
  return {
    rev: 0, fields: [null, null, null], order: draw(crops.filter(c => c.legacy)).id, mat: false, planter: false, traded: false,
    bag: { berryfruitSeed: 3, tomatoSeed: 2, wheatSeed: 2, cornSeed: 1, watermelonSeed: 1, pumpkinSeed: 1, blueberrySeed: 2, feed: 2, milk: 1, egg: 1 },
  }
}
function readFarm(f) {
  if (!f || !Number.isSafeInteger(f.rev) || f.rev < 0 || !Array.isArray(f.fields) ||
      f.fields.length < 3 || f.fields.length > 12 || !orders.some(o => o.id === f.order) ||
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
    const crop = byId(id)
    if ((field.duration === undefined && !crop.legacy) || (fed && (crop.rare || field.rich))) throw Error('Invalid crop cycle')
    const plot = { id, planted, watered, fed, ...timing(field, ...cropTimes(crop)) }
    if (field.rich === true) plot.rich = true
    if (field.round !== undefined) {
      if (!positive(field.round) || field.round >= (byId(id).repeat || 1)) throw Error('Invalid regrowth')
      plot.round = field.round
    }
    return plot
  })
  const farm = { rev: f.rev, bag, fields, order: f.order, mat: f.mat, planter: f.planter, traded: f.traded }
  // Keep older backups byte-for-field compatible until the first adoption.
  if (f.herd !== undefined) farm.herd = readHerd(f.herd)
  if (f.made !== undefined) {
    if (!f.made || typeof f.made !== 'object' || Array.isArray(f.made)) throw Error('Invalid cookbook')
    farm.made = {}
    for (const [id, count] of Object.entries(f.made)) {
      if (!byId(id)?.need || !positive(count)) throw Error('Invalid recipe count')
      farm.made[id] = count
    }
  }
  P.restore(f, farm, byId)
  if (f.specials !== undefined) {
    if (!Array.isArray(f.specials) || new Set(f.specials).size !== f.specials.length || f.specials.length > 3 ||
      f.specials.some(id => !menu(farm).some(r => r.id === id))) throw Error('Invalid menu')
    farm.specials = f.specials.slice()
  }
  if (f.cafe !== undefined) {
    const { served, income, dish, rug } = f.cafe
    if (![served, income].every(n => Number.isSafeInteger(n) && n >= 0) || typeof rug !== 'boolean' ||
        (dish !== '' && !menu(farm).some(r => r.id === dish))) throw Error('Invalid cafe')
    farm.cafe = { served, income, dish, rug }
  }
  return farm
}

const wateredDuration = seconds => seconds * 2 / 3
const minutesPerBag = 3
const ripeningRule = '每剩 ' + minutesPerBag + ' 分钟用 1 袋，不足 ' + minutesPerBag + ' 分钟按 1 袋算。'
const landReady = (f, now) => f.fields.some(field => field && remaining(field, now) === 0)
function remaining(field, now) {
  if (field.fed) return 0
  const base = field.duration ?? byId(field.id).legacy
  const duration = field.watered ? wateredDuration(base) : base
  return Math.max(0, Math.ceil(duration - Math.max(0, now - field.planted) / 1000))
}
// Preview and commit use the pace stored when this plot was planted.
function ripening(crop, slow, rich, seconds) {
  const reason = slow ? '慢养' : crop.rare ? '稀有' : rich ? '品质肥' : ''
  const bags = reason ? 0 : Math.ceil(seconds / (minutesPerBag * 60))
  return { reason, bags }
}
function ripeningCost(field, stock, now) {
  const { reason, bags } = ripening(byId(field.id), slowPlot(field), field.rich, remaining(field,now))
  if (reason === '品质肥') return { error:'这块地已用品质肥，需自然成熟才能保留品质加成。' }
  if (reason) return { error:reason + '作物不能催熟，离开后也会继续生长。' }
  if (!field.watered) return { error:'先给作物浇水，再点地块催熟。' }
  if (stock < bags) return { error:'催熟需要 ' + bags + ' 袋，还差 ' + (bags - stock) + ' 袋。可到集市「农资」补货。' }
  return { bags }
}
function ripenBatch(f, now, skipSoon = true) {
  const slots = []
  let bags = 0, soon = 0
  f.fields.forEach((field, slot) => {
    if (!field?.watered) return
    const seconds = remaining(field,now)
    const cost = ripening(byId(field.id),slowPlot(field),field.rich,seconds).bags
    if (!cost) return
    if (seconds < 30) {
      soon++
      if (skipSoon) return
    }
    slots.push(slot)
    bags += cost
  })
  const stock = f.bag.feed || 0
  return { op:'fertilizeAll', rev:f.rev, label:'一键催熟', button:'催熟', icon:'feed', qty:1, max:1,
    slots, count:slots.length, bags, stock, after:stock-bags, soon, skipSoon, invalid:!bags || bags > stock }
}
function plotDialog(f, op, slot, now) {
  const field = f.fields[slot]
  const seconds = field && remaining(field,now)
  if (!seconds) return {}
  const crop = byId(field.id)
  const round = crop.repeat ? ' · 第 ' + ((field.round || 0) + 1) + '/' + crop.repeat + ' 轮' : ''
  const {error,bags} = ripeningCost(field, f.bag.feed || 0, now)
  const base = {op, slot, rev:f.rev, ripenBags:bags, countdown:clock(seconds)}
  if (op === 'care') {
    const slow = slowPlot(field)
    return {deal:{...base, icon:field.id, label:crop.label + round, watered:field.watered,
      rich:!!field.rich, rate:slow ? '6%' : '1%', pace:slow ? '慢养' : '日常', ripenHint:error}}
  }
  if (error) return {error}
  return {deal:{...base, icon:'feed', button:'催熟', qty:1, max:1,
    label:'立即催熟' + crop.label + round + '？消耗 ' + bags + ' 袋催熟肥，只收普通品质，不掉落稀有种子。'}}
}
// Eligibility uses the current round, including unwatered, rare and slow crops.
function enrichable(field, now) {
  return field && !field.rich && remaining(field, now) > 0
}
function qualityPlots(f, now) {
  return f.fields.filter(field => enrichable(field, now))
}
function enrich(f, fields) {
  if (!fields.length) return '没有可施肥的地块。请选择还没成熟、未施肥的作物。'
  const missing = fields.length - (f.bag.enrich || 0)
  if (missing > 0) return '还差 ' + missing + ' 袋品质肥，可点作物单独施肥或去集市补货。'
  add(f.bag,'enrich',-fields.length)
  for (const field of fields) field.rich = true
}
function plots(f, now) {
  return f.fields.map((field, slot) => {
    if (!field) return { slot, action: 'plant', icon: 'seedling', label: '空地', text: '＋ 播种' }
    const seconds = remaining(field, now)
    const crop = byId(field.id), slow = slowPlot(field)
    const { reason, bags } = ripening(crop, slow, field.rich, seconds)
    const action = seconds === 0 ? 'harvest' : !field.watered ? 'water' : reason ? 'wait' : 'fertilize'
    const hint = reason === '品质肥' ? '已用品质肥' : reason + '不可催熟'
    const text = action === 'harvest' ? '收获 ×' + yieldOf(field) :
      action === 'water' ? '浇水' : action === 'wait' ? hint : '催熟 · ' + bags + ' 袋'
    return { slot, action, growing:seconds > 0, icon: field.id, label: crop.label + (crop.repeat ? ' ' + ((field.round || 0) + 1) + '/' + crop.repeat : '') + (field.rich ? ' ✦' : ''),
      slow, text, countdown: seconds ? clock(seconds) : '已成熟' }
  })
}
const ingredientName = id => ({ fruitJam:'任意果酱', cheese:'任意奶酪' }[id] || byId(id).label)
// Run the same per-portion selection on a scratch inventory for previews. Training
// during a batch can change the next portion, so quoting just the first is unsafe.
function cookBatch(f, item, qty, best, preview = false) {
  if (preview) f = { bag:{...f.bag}, grades:Object.fromEntries(Object.entries(f.grades || {}).map(([k,v])=>[k,v.slice()])), xp:{...f.xp} }
  const used = new Map(), made = [0,0,0,0]
  let value = 0, cost = 0, high = 0, top = 0
  for (let i=0; i<qty; i++) {
    let weight = 0, score = 0, subtotal = 0
    for (const [key,n] of Object.entries(item.need)) {
      const parts = P.materialPlan(f,key,n,best,byId,key === 'snowBerry' ? item.grade : 0)
      for (const part of parts) {
        const base = byId(part.id).sell * part.amount
        weight += base
        score += base * part.grade
        subtotal += part.unit * part.amount
        high = Math.max(high,part.grade)
        const label = P.ranks[part.grade] + part.label
        used.set(label,(used.get(label)||0) + part.amount)
      }
      P.consumePlan(f,parts)
    }
    // A mixed dish must sell for more than the ingredients actually selected.
    let grade = Math.min(3,Math.floor(score / weight + Math.floor(P.level(f,'cook') / 5) * .25))
    while (grade < 3 && P.value(item,grade) <= subtotal) grade++
    cost += subtotal
    value += P.value(item,grade)
    made[grade]++
    top = Math.max(top,grade)
    P.give(f,item.id,grade)
    P.train(f,'cook',2)
  }
  const info = [...used].map(([label,n]) => label + ' ×' + n).join(' · ')
  const result = made.map((n,g) => n ? P.ranks[g] + (qty > 1 ? ' ×' + n : '') : '').filter(Boolean).join('、')
  return { value, cost, profit:value-cost, high, top, info, result }
}
function batchPreview(f,item,qty,best) {
  const plan = cookBatch(f,item,qty,best,true)
  return { info:plan.info, estimate:plan.result + ' · 卖 ' + plan.value + ' · 多卖 ' + plan.profit + ' 币' }
}
function ingredients(item, f, best) {
  return Object.entries(item.need).map(([id, n]) => {
    const have = P.stock(f.bag,id)
    const next = P.families[id] && have ? P.materialPlan(f,id,1,best,byId)[0].label : ''
    return ingredientName(id) + ' ' + have + '/' + n + (next ? '（先用' + next + '）' : '')
  }).join('  ·  ')
}
const notes = {
  enrich: '每轮成熟前可施 1 袋，本轮品质提升，不能催熟',
  feed: '浇水后' + ripeningRule + '只收普通品质。',
  duckegg: '小黄鸭产出 · 可做蛋挞', wool: '织羊毛布，或攒 3 份给餐厅织桌布',
  fineWool: '满心绵羊产出 · 织精纺羊毛布', cashmere: '满心山羊产出 · 织羊绒布',
  cloth: '餐厅布置或工坊急单', worsted: '可出售或交布料委托', cashmereCloth: '可出售或交布料委托',
  planter: '装点菜园，也可放进小屋', mat: '解锁野餐，还能摆在菜园',
  egg: '牧场捡蛋', milk: '牧场挤奶',
  wheat: '可喂鸡或做面包', corn: '可喂牛或做浓汤',
  apple: '菜园种植 · 做奶昔、苹果醋',
  orange: '两颗甜橙榨一杯橙汁', teaLeaf: '冲泡珍珠奶茶', cassava: '煮奶茶时做成珍珠', cocoaBean: '加鲜牛奶做热可可',
}
function itemHint(item) {
  if (notes[item.id]) return notes[item.id]
  if (item.need) return '厨房制作'
}
function source(id) {
  if (byId(id).time) return { target: 'land', seed: id, link: '去种' + byId(id).label }
  if (byId(id).type === 'material') {
    const maker = P.machines.find(m=>m.family === id || m.recipes.some(pair=>pair[1] === id))
    return { target:'work', focus:maker?.id, link:'去加工' }
  }
  if (produce.some(p => p.id === id)) return { target:'ranch', link:'去牧场', focus:animals.find(a=>a.output === id || a.rare.includes(id))?.id }
  if (id === 'duckegg') return { target: 'ranch', focus:'duck', link: '去捡鸭蛋' }
  return { target: 'ranch', focus:id === 'milk' ? 'cow' : 'hen', link: id === 'milk' ? '去挤奶' : '去捡蛋' }
}
function ticketRows(f, now) {
  return P.tickets(f,now,byId).map(row => {
    if (row.done || row.have >= row.qty) return row
    const id = row.items ? row.items.find(key => !row.parts.some(part => part.id === key)) : row.item
    const next = byId(id).need ? {target:'cook',focus:id,link:'去做' + byId(id).label} : source(id)
    return {...row,target:next.target,focus:next.focus,link:next.link,sow:next.seed}
  })
}
// Recipe mastery is per dish. A save only needs totals, never a cooking history.
const cookbook = catalog.filter(item => item.need)
const learned = f => Object.keys(f.made || {}).length
function locked(f, r) {
  if (r.skill > P.level(f,'cook')) return '料理达到 ' + r.skill + ' 级'
  if (r.stars > rating(f)) return '餐厅达到 ' + r.stars + ' 星'
  if (r.unlock > learned(f)) return '做过 ' + r.unlock + ' 种菜解锁'
  return ''
}
const menu = f => cookbook.filter(r => !locked(f, r))
const portions = (r, f) => Math.min(99, ...Object.entries(r.need).map(([id, n]) => Math.floor(P.stock(f.bag,id) / n)),
  r.grade ? P.counts(f,'snowBerry').slice(r.grade).reduce((a,b) => a+b,0) : 99)
const quality = n => n >= 8 ? 3 : n >= 3 ? 2 : 1
const guests = [
  { name: '小鸭阿黄', icon: 'duck', review: '嘎！下次还要坐窗边！' },
  { name: '绵羊卷卷', icon: 'sheep', review: '吃完心里暖乎乎的～' },
  { name: '奶牛花花', icon: 'cow', review: '哞～团团的手艺真好！' },
  { name: '小鸡豆豆', icon: 'hen', review: '光盘啦，给主厨点个赞！' },
]
const newCafe = () => ({ served: 0, income: 0, dish: '', rug: false })
const starGoals = [0, 8, 24, 50, 90]
const rating = f => starGoals.filter(n => (f.rep || 0) >= n).length
const decorations = [
  { name: '花园窗台', price: 800, stars: 2, cloth: 1 },
  { name: '星光露台', price: 2400, stars: 4, cloth: 3 },
]
const tastes = { duck: 'drink', sheep: 'sweet', cow: 'meal', hen: 'sweet' }
const categories = { drink: '饮品', meal: '主食', sweet: '甜点' }
function visitor(f) {
  const n = f.cafe?.served || 0
  if (n % 10 === 9) return { name:'品鉴师团栗', icon:'pig', review:'这份品质，值得专程来吃！', critic:true, expert:true }
  if (n % 5 === 4) return { name: '美食家栗栗', icon: 'pig', review: '值得写进旅行手记！', critic: true }
  return guests[(n - Math.floor(n / 5)) % guests.length]
}
function nextDish(f) {
  const list = menu(f)
  const options = f.specials?.length ? list.filter(r => f.specials.includes(r.id)) : list.filter(r => r.id !== f.cafe.dish)
  const ready = options.filter(r => f.bag[r.id])
  const possible = options.filter(r => portions(r, f))
  const choices = ready.length ? ready : possible.length ? possible : options
  return choices[f.cafe.served % choices.length].id
}
function cafeView(f, best) {
  const cafe = f.cafe || newCafe()
  const guest = visitor(f), key = guest.critic ? 'critic' : guest.icon
  const r = byId(cafe.dish)
  const level = quality(f.made?.[cafe.dish] || 0)
  const bonus = cafe.served % 3 === 2 ? 5 : 0
  const grade = P.pick(f,cafe.dish,best) || 0
  const stars = rating(f), decor = f.decorLevel || 0
  const min = guest.expert ? (stars >= 4 ? 3 : 2) : stars >= 3 ? 2 : 1
  const likes = guest.critic ? grade >= min : r?.category === tastes[key]
  const visits = f.fans?.[key] || 0
  const gain = 1 + decor + (likes ? (guest.critic ? 4 : 1) + Number(visits >= 3) : 0) + [0,0,1,2][grade] + (guest.expert && likes ? 2 : 0)
  // Only dishes that require a natural harvest or a workshop can earn the new premium.
  const extra = r && Object.keys(r.need).some(id => byId(id).type === 'material' || byId(id).repeat || byId(id).rare)
    ? (stars - 1) * 2 + (likes ? 4 : 0) : 0
  const premium = [0,2,6,14][grade] + (guest.expert && likes ? 18 : 0)
  const chef = r && (r.unlock || r.skill || r.stars) ? Math.ceil(r.sell * .06) : 0
  return { ...cafe, ...guest, premium, chef, key, visits, stars, starText: '★'.repeat(stars) + '☆'.repeat(5-stars), rep: f.rep || 0,
    goal: starGoals[stars] || 0, likes, gain, decor, next: decorations[decor] || {}, cloth: f.bag.cloth || 0,
    theme: decorations[decor-1]?.name || '木屋小馆', grade: P.ranks[grade],
    taste: guest.critic ? '想尝' + P.ranks[min] + (min === 3 ? '料理' : '以上的菜') : '偏爱' + categories[tastes[key]],
    featured: f.specials?.length || 0, wool: f.bag.wool || 0, level, bonus, label: r?.label || '',
    count: f.bag[cafe.dish] || 0, category: r?.category || '', ingredients: r ? ingredients(r, f, best) : '',
    pay: r ? P.value(r,grade) + 5 + (level - 1) * 2 + bonus + (cafe.rug ? 2 : 0) + extra + premium + chef : 0 }
}
function runCafe(f, w, action) {
  const { op, id, best } = action
  const cafe = f.cafe || newCafe()
  if (op === 'feature' || op === 'recommend') {
    if (!menu(f).some(r => r.id === id)) return '请先解锁这道菜。'
    if (op === 'recommend') {
      if (!cafe.dish) return '请先营业。'
      cafe.dish = id
      action.note = '向本桌推荐了' + byId(id).label + '。'
    } else {
      const list = f.specials || []
      if (!list.includes(id) && list.length >= 3) return '已经选满三道，先取消一道吧。'
      f.specials = list.includes(id) ? list.filter(d => d !== id) : [...list,id]
      action.note = '招牌菜单已更新，下桌生效。'
    }
  } else if (op === 'decorate') {
    const next = decorations[f.decorLevel || 0]
    if (!next || next.stars > rating(f) || !(f.bag.cloth >= next.cloth) || w.balance < next.price) return '请检查餐厅星级、羊毛布和余额。'
    w.balance -= next.price
    P.take(f, 'cloth', next.cloth)
    f.decorLevel = (f.decorLevel || 0) + 1
    action.note = next.name + '布置好了，每桌额外 +1 口碑。'
  } else   if (op === 'weave') {
    if (cafe.rug || !(f.bag.wool >= 3)) return '需要 3 份羊毛，只织一次。'
    P.take(f, 'wool', 3)
    cafe.rug = true
  } else if (op === 'openCafe') {
    if (cafe.dish) return '已经开门啦。'
    f.cafe = cafe
    cafe.dish = nextDish(f)
  } else {
    if (!id || cafe.dish !== id) return '这桌客人已经换菜啦。'
    if (op === 'serve') {
      if (!f.bag[id]) return '背包里还没有这道菜。'
      const { pay, gain, key, likes, name, review } = cafeView(f,best)
      P.take(f,id,1,best)
      if (!f.fans) f.fans = {}
      add(f.fans,key,1)
      f.rep = Math.min(1000,(f.rep || 0) + gain)
      P.train(f,'trade',2)
      action.note = name + '「' + (likes ? review : '谢谢招待～') + '」 +' + pay + ' 币 · 口碑 +' + gain
      cafe.income += pay
      cafe.served++
      if (!positive(cafe.income) || !positive(cafe.served)) throw Error('Invalid cafe totals')
      w.balance += pay
      cafe.dish = nextDish(f)
    } else if (op === 'swapDish') {
      const choices = menu(f)
      cafe.dish = choices[(choices.findIndex(r => r.id === id) + 1) % choices.length].id
    } else cafe.dish = ''
  }
  f.cafe = cafe
  return ''
}
// Use the live recipe tables for bag links, including generic jam and cheese.
function guideFor(item,f) {
  const id = item.id, links = []
  const link = (panel,label,focus='',sow='') => links.push({panel,label,focus,sow})
  const animal = animals.find(a => a.output === id || a.rare.includes(id))
  const maker = P.machines.find(m => m.recipes.some(pair => pair[1] === id))
  let origin = '集市 · ' + (item.type === 'decor' ? '布置' : '农资')
  if (item.time) {
    origin = '菜园收获'
    link('land','去种' + item.label,'',id)
  } else if (animal) {
    origin = '牧场 · ' + animal.label + (animal.rare.includes(id) ? '满心后有机会产出' : '')
    link('ranch','去看' + animal.label,animal.id)
  } else if (maker) {
    const raw = maker.recipes.find(pair=>pair[1] === id)[0]
    origin = byId(raw).label + ' → ' + maker.name
    link('work','去' + maker.name,maker.id)
  } else if (item.need) {
    origin = '厨房 · ' + Object.entries(item.need).map(([key,n])=>ingredientName(key) + (n>1 ? ' ×'+n : '')).join('、')
    link('cook','查看食谱',id)
    link('cafe','去餐厅')
  } else if (item.type === 'seed') {
    const crop = byId(item.icon)
    origin = crop.rare ? '育种、自然收获或每日委托' : '菜园或集市补种'
    link('land','去播种','',crop.id)
  } else if (item.type === 'tool') link('land','去菜园')
  else if (item.type === 'material') origin = '旧版保留的加工品'
  for (const a of animals) if (a.crop === id) link('ranch','喂' + a.label,a.id)
  for (const m of P.machines) for (const [input,output] of m.recipes) {
    if (input === id) link('work','加工' + byId(output).label,m.id)
  }
  if (id === 'cloth' || id === 'wool') link('cafe','餐厅布置','decor')
  if (P.families.cloth.includes(id)) link('order','布料委托')
  if (breeds.includes(id)) link('land','育种' + byId(P.rareSeeds[breeds.indexOf(id)]).label,'breed')
  for (const recipe of cookbook) {
    if (Object.keys(recipe.need).some(key=>key === id || P.families[key]?.includes(id))) {
      link('cook',recipe.hidden && locked(f,recipe) ? '隐藏料理' : recipe.label,recipe.id)
    }
  }
  if (id === f.order || P.tickets(f,Date.now(),byId).some(t=>!t.done && (t.item === id || P.families[t.item]?.includes(id) || t.items?.includes(id)))) {
    link('order','今日订单')
  }
  if (['food','drink'].includes(item.type) || id === 'mat') link('outing','去野餐')
  return { id, label:item.label, icon:item.icon || id, origin, links,
    hint:itemHint(item) || '', stacks:item.sell ? tiers(f,item).map(t=>t.label+' · '+t.unit+' 币/份') : [] }
}
function qualityWarning(f, action, data) {
  const {op,id,input,qty=1} = action
  if (op === 'breed' && breeds.includes(id) && P.pick(f,id,false,2) === 3) {
    const seed = byId(P.rareSeeds[breeds.indexOf(id)]).label
    return '将消耗传说' + byId(id).label + ' ×1，确定培育' + seed + '种子？'
  }
  if (op === 'cook') {
    const dish = byId(id)
    if (!dish?.need || locked(f,dish) || !positive(qty) || qty > portions(dish,f)) return
    const plan = cookBatch(f,dish,qty,data.best,true)
    if (plan.high >= 2) return plan.info + '，确定制作' + dish.label + ' ×' + qty + '？'
  }
  if (op === 'weave' || op === 'decorate') {
    const key = op === 'weave' ? 'wool' : 'cloth'
    const n = op === 'weave' ? 3 : data.cafe.next.cloth
    if (n && f.bag[key] >= n && P.quote(f,byId(key),n).highest >= 2) return '会使用精品或传说' + byId(key).label + '，确定布置？'
  }
  const key = op === 'process' ? input : op === 'boost' ? animals.find(a=>a.id === id)?.crop :
    op === 'use' && ['food','drink'].includes(byId(id)?.type) ? id : ''
  if (!key || !byId(key)) return
  const grade = P.pick(f,key,op === 'boost' ? data.feedBest : op === 'process' && data.best)
  if (grade >= 2) return '将消耗一份' + P.ranks[grade] + byId(key).label + '，确定继续？'
}

function prioritized(rows, focus) {
  const i = focus ? rows.findIndex(row => row.id === focus) : -1
  if (i > 0) rows.unshift(...rows.splice(i,1))
  return rows
}
function rows(f, panel, filter, previous, best) {
  if (!filters[panel]) return []
  const result = []
  for (const item of catalog) {
    const { id, type, label, sell, price } = item
    const count = f.bag[id] || 0
    const row = { id, label, icon: item.icon || id, count, isSeed: type === 'seed' }
    if (panel === 'bag' && count) {
      const group = bagGroup(item)
      if (filter !== 'all' && group !== filter) continue
      row.groupIndex = filters.bag.findIndex(g => g.id === group)
      if (sell) {
        row.sell = P.value(item,P.pick(f,id))
      }
      row.info = itemHint(item) || (type === 'seed' ? '可在菜园播种' : filters.bag[row.groupIndex].label)
      if (type === 'drink' || type === 'food') row.use = type === 'drink' ? '喝掉' : '吃掉'
      if (type === 'decor') row.use = f[id] ? '收起' : '摆上'
      if (type === 'seed') row.use = '去种'
      if (type === 'tool') row.use = id === 'enrich' ? '去施肥' : '去催熟'
      if (type === 'fiber' || id === 'cloth') row.use = '去餐厅'
      if (textileLinks[id]) row.use = textileLinks[id].label
      else if (['alpineMilk','whiteTruffle','richMilk','truffle'].includes(id)) row.use = '去加工'
      else if ((type === 'material' && id !== 'cloth') || type === 'ingredient') row.use = '去做饭'
    } else if (panel === 'fair' && (seeds.includes(item) || supplies.includes(item))) {
      if (filter !== groupOf(item) || price === undefined) continue
      if (item.icon && byId(item.icon).lv > P.level(f,'grow')) row.gate = '种植 ' + byId(item.icon).lv + ' 级'
      row.info = itemHint(item) || (type === 'seed' ? '日常 ' + span(byId(item.icon).time) + ' · 收成 2 × ' + byId(item.icon).sell + ' 币' : '')
      row.price = price
      row.owned = type === 'decor' && count > 0
    } else if (panel === 'cook' && item.need) {
      row.locked = !!locked(f,item)
      row.made = f.made?.[id] || 0
      row.stars = row.made ? '★'.repeat(quality(row.made)) : '未制作'
      row.max = row.locked ? 0 : portions(item, f)
      const missing = Object.keys(item.need).find(key => P.stock(f.bag,key) < item.need[key])
      if (filter === 'ready' ? !row.max : filter !== 'all' && filter !== item.category) continue
      row.info = (item.grade ? '需精品以上白草莓 · ' : '') + ingredients(item, f, best)
      row.value = item.sell
      row.cafeBase = cafeBase(item)
      row.canCook = row.max > 0
      if (row.canCook) row.preview = cookBatch(f,item,1,best,true)
      if (row.locked) {
        row.unlock = locked(f,item)
        if (item.hidden) { row.label = '隐藏料理'; row.icon = 'wish'; row.info = '线索 · ' + byId(Object.keys(item.need)[0]).label }
      } else if (item.grade && P.pick(f,'snowBerry',false,2) === undefined) Object.assign(row,source('snowBerry'))
      else if (missing) Object.assign(row, source(missing))
    } else continue
    result.push(row)
  }
  if (panel === 'bag' && filter === 'all') result.sort((a,b) => a.groupIndex - b.groupIndex)
  if (panel === 'cook' && filter !== 'ready') {
    // Rank once when opening a category. Using up ingredients should not move the tapped recipe.
    if (previous.length) {
      const order = previous.map(row => row.id)
      result.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    } else {
      const rank = row => row.id === f.cafe?.dish ? 3 : row.canCook ? 2 : row.locked ? 0 : 1
      result.sort((a, b) => rank(b) - rank(a))
    }
  }
  return result
}

function tiers(f,item) {
  return P.counts(f,item.id).map((qty,g) => ({ g, qty, unit:P.value(item,g), label:P.ranks[g] + ' ×' + qty })).filter(t => t.qty)
}
const breeds = ['berryfruit','pumpkin','corn']
function seedInfo(f, crop, slow) {
  const seedId = crop.id + 'Seed'
  const locked = crop.lv > P.level(f, 'grow')
  const price = byId(seedId).price
  return { ...crop, seedId, price, locked, bags: ripening(crop, slow, false, wateredDuration(crop.time)).bags, canBuy: !locked && price > 0,
    wait: span(cycleTime(crop.time, slow)), count: f.bag[seedId] || 0, cropStock: f.bag[crop.id] || 0 }
}

function groupSeeds(choices) {
  const groups = { fruit:[], grocer:[], drinks:[], rare:[] }
  for (const crop of choices) {
    const key = crop.rare ? 'rare' : ['apple','orange','teaLeaf','cocoaBean','cassava'].includes(crop.id) ? 'drinks' : bagGroup(crop)
    groups[key].push(crop)
  }
  return [
    { label:'水果', items:groups.fruit }, { label:'粮蔬', items:groups.grocer },
    { label:'果树与饮品原料', items:groups.drinks }, { label:'稀有育种', items:groups.rare },
  ]
}

const data = {
  ripeningRule, best: false, richNext: false, richStock: 0, skills: [], machines: [], tickets: [], atlas: [], menuRows: [], breeds: [],
  guide:{}, focus:'', nameId: '', petName: '', cuddle: '', barnCost: 0, freePens: 0, menuOpen: false, decorOpen: false,
  feedBest:false, slow: false, farmTabs: tabs, stores: [], farmPanel: 'land', store: 'all', animals: [], landReady: false, ranchReady: false, farmTip: '', seed: 'berryfruit', activeSeed: { id: 'berryfruit' }, seedChoices: [], seedGroups: [],
  cafe: cafeView({ bag: {} }), learned: 0, recipeCount: cookbook.length,
  plots: [], farmRows: [], farmToast: '', expansion: 0, fertilizer: 0, farmNote: '', picnic: false, flowers: false,
  matPrice: byId('mat').price, hasMat: false, provisions: [], plates: ['', '', ''], selectedPlate: -1, diner: '', biteIcon: 'treat',
  picnicLine: '', picnicTrick: '', plateSlots: [0, 1, 2],
  order: { icon: 'berryfruit' }, deal: { icon: 'feed', tiers: [] }, tasting: '', serving: 'milk',
}
function view(f, panel, shop, previous, slow, best, seed, feedBest, focus) {
  const request = lionOrder(f)
  const now = Date.now()
  const herd = prioritized(livestock(f, now, slow, feedBest),focus)
  const requested = byId(request.id)
  const ready = herd.some(a => a.stage === 'ready')
  const tip = tabs.find(t => t.id === panel).tip || ''
  const seedChoices = crops.map(c => seedInfo(f,c,slow))
  return {
    skills: panel === 'journal' ? P.skillRows(f) : [],
    atlas: panel === 'journal' ? [...crops, ...ranchProducts.map(byId), ...crafted]
      .filter(c => !['fruitJam','cheese'].includes(c.id) || f.bag[c.id] || f.found?.[c.id] !== undefined).map(c => ({
      id:c.id, icon:c.icon || c.id, label:c.label, grade:P.ranks[f.found?.[c.id]] || (f.bag[c.id] ? '普通' : '未收集') })) : [],
    breeds: panel === 'land' ? breeds.map((id,i) => {
      const grade = P.pick(f,id,false,2)
      return { id, rare:P.rareSeeds[i], product:byId(P.rareSeeds[i]).label, ready:grade !== undefined,
        cost:(grade === undefined ? '缺精品' : '消耗' + P.ranks[grade]) + byId(id).label + ' ×1' }
    }) : [],
    machines: panel === 'work' ? prioritized(P.machineRows(f,now,byId,clock,best),focus) : [],
    tickets: panel === 'order' ? ticketRows(f,now) : [],
    menuRows: panel === 'cafe' ? menu(f).map(r => ({ id:r.id, label:r.label, category:categories[r.category],
      selected:!!f.specials?.includes(r.id), count:f.bag[r.id] || 0 })).sort((a,b)=>b.count-a.count) : [],
    barnCost:barnPrices[f.barn || 0] || 0, freePens:slots(f), richStock:f.bag.enrich || 0,
    cafe: cafeView(f,best), learned: learned(f),
    farmTip: panel === 'ranch' && ready ? '有新鲜的收获啦，点金色按钮收进背包。' : tip,
    stores: filters[panel] || [],
    animals: herd, landReady: landReady(f,now), ranchReady: ready,
    plots: plots(f, now), expansion: expansion[f.fields.length - 3] || 0, fertilizer: f.bag.feed || 0,
    seedChoices, seedGroups: panel === 'land' ? groupSeeds(seedChoices) : [],
    activeSeed: seedInfo(f, byId(seed), slow),
    order: { ...request, recipe: !!requested.need, category: requested.category || '', icon: request.id, label: requested.label, count: f.bag[f.order] || 0 },
    hasMat: !!f.bag.mat,
    provisions: panel === 'outing' ? catalog.filter(item => ['drink', 'food'].includes(item.type) && f.bag[item.id])
      .map(item => ({ id: item.id, label: item.label, count: f.bag[item.id] })) : [],
    farmRows: prioritized(rows(f, panel, shop, previous, best),focus), picnic: f.mat, flowers: f.planter,
  }
}

function add(bag, id, n) {
  const next = (bag[id] || 0) + n
  if (next < 0 || !Number.isSafeInteger(next)) throw Error('Invalid amount')
  if (next) bag[id] = next
  else delete bag[id]
}

function missingSeed(crop) {
  return crop.rare ? '通过育种或每日委托获得种子。' : '种子用完啦，点田地上方的「补种子」就能买。'
}
function plant(f, i, a, now) {
  if (f.bag[a.id + 'Seed']) add(f.bag,a.id + 'Seed',-1)
  const plot = sow(a.id, now, a.slow)
  if (a.rich && f.bag.enrich) enrich(f,[plot])
  f.fields[i] = plot
}
function harvest(f,i,a,now) {
  const plot = f.fields[i], item = byId(plot.id), slow = slowPlot(plot)
  const lv = P.level(f,'grow')
  const boost = lv >= 5 ? 5 : 0
  for (let n = 0; n < yieldOf(plot); n++) {
    const grade = plot.fed ? 0 : P.roll(slow, boost, plot.rich)
    P.give(f,plot.id,grade)
    a.top = Math.max(a.top || 0,grade)
  }
  if (!plot.fed && Math.random() < (lv >= 10 ? .08 : .04)) {
    const rare = draw(P.rareSeeds)
    add(f.bag,rare + 'Seed',1)
    a.drop = (a.drop || '') + ' +' + byId(rare).label + '种子'
  }
  P.train(f,'grow',plot.fed ? 1 : 2)
  const round = (plot.round || 0) + 1
  f.fields[i] = round < item.repeat ? { ...sow(plot.id,now,slow),round } : null
}
function tend(w,a,now) {
  const f = w.farm, { op,id } = a
  const animal = animals.find(row => row.id === id)
  if (!animal) return '请先选一只小动物。'
  const pen = f.herd?.[id]
  const { stage, amount, slow } = animalState(animal, pen, now)
  if (op === 'adopt') {
    if (pen) return '已经住进牧场啦。'
    if (animal.price && (!slots(f) || w.balance < animal.price)) return '需要空栏位和足够的萝萝币。'
    w.balance -= animal.price || 0
    if (!f.herd) f.herd = {}
    f.herd[id] = { started: null, extra: false }
  } else if (!pen) return '先领养吧。'
  else if (op === 'rename') {
    if (!a.name || [...a.name].length > 8) return '请取一个 1～8 字的名字。'
    pen.name = a.name
    a.note = '以后就叫' + a.name + '啦！'
  } else if (['pet','brush','cuddle'].includes(op)) {
    if (op === 'cuddle' && P.hearts(pen) < 3) return '三颗心后可以抱抱。'
    const gain = P.bond(f,pen,now,1)
    a.note = (op === 'cuddle' ? '轻轻抱住' + (pen.name || animal.label) : animalLines[id]) +
      (gain ? ' 好感 +1' : pen.bond === 24 ? ' 已满心' : ' 今日好感已满')
  } else if (op === 'collect') {
    if (stage !== 'ready') return '还没有可以收取的产物。'
    for (let n=0; n<amount; n++) {
      const grade = P.roll(slow,P.hearts(pen)-1,false,pen.feedGrade)
      P.give(f,animal.output,grade)
      a.top = Math.max(a.top || 0,grade)
    }
    if (P.hearts(pen) === 5) {
      // Roll separately so cashmere never replaces the goat's milk bonus.
      const chance = P.level(f,'care') >= 10 ? .24 : .12
      for (const product of animal.rare) {
        if (Math.random() >= chance) continue
        P.give(f,product,P.roll(slow))
        a.drop = (a.drop || '') + ' +' + byId(product).label
      }
    }
    P.train(f,'care',1)
    pen.rounds = Math.min(3, (pen.rounds || 0) + 1)
    pen.started = null
    delete pen.duration
    delete pen.feedGrade
    pen.extra = false
  } else {
    if (stage !== 'idle') return '请先领养，或等这一轮收获。'
    if (op === 'boost') {
      if (!f.bag[animal.crop]) return '作物不够，也可以免费喂食。'
      const grade = P.take(f,animal.crop,1,a.feedBest)
      if (grade) pen.feedGrade = grade
    }
    P.bond(f,pen,now,op === 'boost' ? 2 : 1)
    pen.started = now
    pen.duration = cycleTime(animal.seconds, a.slow)
    pen.extra = op === 'boost'
  }
  return ''
}

// Returns a short reason for a rejected action. Only successful changes are persisted.
function apply(w, action, now) {
  const f = w.farm
  const { id, op, slot, qty } = action
  const item = byId(id)
  const bag = f.bag
  const field = f.fields[slot]
  if (['install','process','finish','expandQueue','cancelJob'].includes(op)) {
    const error = P.process(w,action,now,byId)
    if (error) return error
  } else if (op === 'submit') {
    const error = P.submit(w,action,now,byId)
    if (error) return error
  } else if (op === 'breed') {
    const i = breeds.indexOf(id)
    if (i < 0 || P.pick(f,id,false,2) === undefined) return '需要一份精品以上的作物。'
    P.take(f,id,1,false,2)
    add(bag,P.rareSeeds[i] + 'Seed',1)
    action.note = '获得' + byId(P.rareSeeds[i]).label + '种子！'
  } else if (op === 'barn') {
    const price = barnPrices[f.barn || 0]
    if (!price || w.balance < price) return '请检查余额和栏位。'
    w.balance -= price
    f.barn = (f.barn || 0) + 1
    action.note = '新栏位已开放，挑一位新伙伴吧！'
  } else if (['openCafe','closeCafe','serve','swapDish','weave','decorate','feature','recommend'].includes(op)) {
    const error = runCafe(f, w, action)
    if (error) return error
  } else if (['sowAll', 'waterAll', 'harvestAll'].includes(op)) {
    if (op === 'sowAll' && (!item?.time || item.lv > P.level(f,'grow'))) return '请先选已解锁的种子。'
    let changed = 0
    f.fields.forEach((plot, i) => {
      if (op === 'sowAll' && !plot && (id === 'berryfruit' || bag[id + 'Seed'])) {
        plant(f,i,action,now)
      } else if (op === 'waterAll' && plot && !plot.watered && remaining(plot, now)) {
        plot.watered = true
      } else if (op === 'harvestAll' && plot && !remaining(plot, now)) {
        harvest(f,i,action,now)
        action.amount = (action.amount || 0) + yieldOf(plot)
      } else return
      changed++
    })
    if (!changed) {
      if (op === 'sowAll') return f.fields.includes(null) ? missingSeed(item) : '暂时没有空地。'
      return op === 'waterAll' ? '暂时不用浇水。' : '还没有成熟的作物。'
    }
    action.changed = changed
  } else if (op === 'feedAll' || op === 'collectAll') {
    const feed = op === 'feedAll'
    const list = animals.filter(a => animalState(a,f.herd?.[a.id],now).stage === (feed ? 'idle' : 'ready'))
    if (!list.length) return feed ? '暂时没有等着吃饭的伙伴。' : '还没有可以收取的产物。'
    for (const animal of list) {
      const step = { op:feed ? 'nurse' : 'collect', id:animal.id, slow:action.slow }
      const error = tend(w,step,now)
      if (error) throw Error(error)
      action.top = Math.max(action.top || 0,step.top || 0)
      action.drop = (action.drop || '') + (step.drop || '')
    }
    action.note = (feed ? '免费喂食' : '已收取产物') + ' · ' + list.length + ' 位伙伴'
  } else if (['adopt','nurse','boost','collect','pet','brush','rename','cuddle'].includes(op)) {
    const error = tend(w,action,now)
    if (error) return error
  } else if (op === 'plant') {
    if (field !== null || !item?.time || item.lv > P.level(f,'grow')) return '请选择空地和已解锁的种子。'
    if (!bag[id + 'Seed'] && id !== 'berryfruit') return missingSeed(item)
    plant(f,slot,action,now)
  } else if (op === 'enrich' || op === 'enrichAll') {
    const batch = op === 'enrichAll'
    if (!batch && !enrichable(field,now)) return field?.rich ? '本轮已经施过品质肥。' : '只能给尚未成熟的作物施肥。'
    // The farm revision is checked before apply. While the dialog is open,
    // crops can still mature, so only charge for those that still qualify.
    const fields = batch ? qualityPlots(f,now) : [field]
    if (batch && (!positive(action.bags) || fields.length > action.bags)) return '可施肥的地块已变化，请重新确认。'
    const error = enrich(f,fields)
    if (error) return error
    action.note = '已给 ' + fields.length + ' 块地施品质肥，使用 ' + fields.length + ' 袋。'
  } else if (op === 'fertilizeAll') {
    // Requote even if the browser suspended the countdown while the sheet was open.
    const plan = ripenBatch(f,now,action.skipSoon)
    if (!plan.count) return '没有需要催熟的地块。'
    if (action.rev !== f.rev || !positive(action.bags) || plan.bags > action.bags ||
        !Array.isArray(action.slots) || plan.slots.some(i => !action.slots.includes(i))) return '地块或用量已变化，请重新确认。'
    if (plan.after < 0) return '还差 ' + (-plan.after) + ' 袋催熟肥。'
    add(bag,'feed',-plan.bags)
    for (const i of plan.slots) f.fields[i].fed = true
    action.note = '已催熟 ' + plan.count + ' 块地，使用 ' + plan.bags + ' 袋催熟肥。可以一键收获啦！'
  } else if (['harvest', 'water', 'fertilize'].includes(op)) {
    if (!field) return '这块地还没播种。'
    const ready = remaining(field, now) === 0
    if (op === 'harvest') {
      if (!ready) return '还在长，再等等。'
      harvest(f,slot,action,now)
    } else if (ready) return '成熟啦，直接收获吧！'
    else if (op === 'water' && !field.watered) field.watered = true
    else if (op === 'fertilize' && field.watered) {
      const { error, bags } = ripeningCost(field, bag.feed || 0, now)
      if (error) return error
      if (!positive(action.ripenBags) || bags > action.ripenBags) return '催熟用量已变化，请重新确认。'
      action.ripenBags = bags
      add(bag, 'feed', -bags)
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
      if (item.price === undefined || (item.icon && byId(item.icon).lv > P.level(f,'grow')) || (!seeds.includes(item) && !supplies.includes(item))) return '这里没有这件商品。'
      if (item.type === 'decor' && (bag[id] || qty !== 1)) return '日用品只需一件。'
      if (w.balance < item.price * qty) return '萝萝币不够，先卖些收成吧。'
      add(bag, id, qty)
      w.balance -= item.price * qty
    } else {
      if (!item.sell || !(bag[id] >= qty)) return '背包里的数量不够。'
      const grade = action.only ?? -1
      if (grade !== -1 && !(P.counts(f,id)[grade] >= qty)) return '所选品质库存不足。'
      const quote = P.quote(f,item,qty,grade)
      if (quote.highest >= 2 && !action.approved) return '请确认出售高品质物品。'
      if (grade === -1) P.take(f,id,qty)
      else P.change(f,id,grade,-qty)
      w.balance += quote.total
      action.note = '小狮子收下啦！萝萝币 +' + quote.total
    }
  } else if (op === 'cook') {
    if (!item?.need || locked(f,item)) return '还没有解锁这份食谱。'
    const count = qty === undefined ? 1 : qty
    if (!positive(count) || count > portions(item,f)) return '请检查份数和材料。'
    action.top = cookBatch(f,item,count,action.best).top
    if (!f.made) f.made = {}
    add(f.made, id, count)
  } else if (op === 'share') {
    if (!bag.mat || !item || !bag[id] || !['food', 'drink'].includes(item.type)) return '背包已变化，请重新摆盘。'
    P.take(f,id)
  } else if (op === 'use') {
    if (!item || !bag[id]) return '背包里没有这件物品。'
    if (item.type === 'decor') f[id] = !f[id]
    else if (['food', 'drink'].includes(item.type)) P.take(f,id)
    else return '请选择能直接使用的物品。'
  } else if (op === 'deliver' || op === 'skip') {
    const request = lionOrder(f)
    if (!request || id !== f.order) return '订单已更新。'
    if (op === 'deliver') {
      if (!(bag[id] >= request.qty)) return '还没凑齐，等准备好再来吧。'
      P.take(f,id,request.qty)
      P.train(f,'trade',2)
      w.balance += request.pay
      action.note = '谢谢团团！萝萝币 +' + request.pay
    }
    f.order = draw(orders.filter(o => o.id !== id)).id
  } else return '请重新选择。'
  if (!Number.isSafeInteger(w.balance)) throw Error('Invalid balance')
  if (['sell', 'deliver', 'expand', 'serve'].includes(op) || (op === 'buy' && item.price > 0)) f.traded = true
  if (!positive(++f.rev)) throw Error('Invalid farm revision')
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
  shareDish(event, approvedRev) {
    if (!this.canPicnic()) return
    const who = event.currentTarget.dataset.diner
    if (!['bunny', 'lion', 'kitty'].includes(who) || (who === 'kitty' && !this.data.hasCat)) return
    const plates = this.data.plates.slice()
    const i = this.data.selectedPlate
    const id = plates[i]
    let line, trick = '', icon = 'treat'
    if (who === 'kitty') {
      trick = Math.random() < .5 ? 'hide' : 'purr'
      line = this.data.catName + (trick === 'hide' ? '叼着猫条钻进篮子啦！' : '吃着猫条，呼噜噜～')
    } else {
      if (!id) return this.setData({ picnicLine: '先从下方挑一样好吃的吧。' })
      if (approvedRev === undefined && P.pick(this.farmSave,id) >= 2) {
        const rev = this.farmSave.rev
        return wx.showModal({title:'分享高品质食物',content:'确定吃掉一份' + P.ranks[P.pick(this.farmSave,id)] + byId(id).label + '？',
          success:r=>{ if (r.confirm && this.data.plates[i] === id && this.data.selectedPlate === i) this.shareDish({currentTarget:{dataset:{diner:who}}},rev) }})
      }
      if (!this.commitFarm({ op:'share', id, rev:approvedRev })) return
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
    this.setData({ mode: 'farm', feedBest:false, best:false, richNext:false, menuOpen:false, decorOpen:false, nameId:'', guide:{}, focus:'', slow: false, farmPanel: 'land', store: 'all', farmNote: '选好种子，点空地播种吧。', seed: 'berryfruit' })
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
    if (this.data.walletError || !this.farmSave) return
    const now = Date.now()
    const ready = landReady(this.farmSave,now)
    if (ready !== this.data.landReady) this.setData({ landReady: ready })
    const dialog = this.data.deal
    if (dialog.op) {
      if (dialog.op === 'fertilizeAll') {
        const deal = ripenBatch(this.farmSave,now,dialog.skipSoon)
        if (deal.rev !== dialog.rev) return this.cancelDeal()
        if (deal.bags !== dialog.bags || deal.soon !== dialog.soon) this.setData({deal, plots:plots(this.farmSave,now)})
        return
      }
      if (dialog.op !== 'care' && dialog.op !== 'fertilize') return
      const {deal} = plotDialog(this.farmSave,dialog.op,dialog.slot,now)
      if (!deal || deal.rev !== dialog.rev) {
        this.cancelDeal()
        this.refreshFarm()
      } else if (deal.countdown !== dialog.countdown) {
        this.setData({deal, plots:plots(this.farmSave,now)})
      }
      return
    }
    if (this.farmSave.herd) {
      const herd = prioritized(livestock(this.farmSave, now, this.data.slow, this.data.feedBest),this.data.focus)
      const ranchReady = herd.some(a => a.stage === 'ready')
      const showing = this.data.farmPanel === 'ranch'
      if (ranchReady !== this.data.ranchReady || (showing && herd.some((a, i) => a.left !== this.data.animals[i].left))) {
        const update = { animals: herd, ranchReady }
        if (showing && ranchReady && !this.data.ranchReady) update.farmNote = '有新鲜的收获啦，点金色按钮收进背包。'
        this.setData(update)
      }
    }
    if (this.data.farmPanel === 'work') {
      const { machines, best } = this.data
      const active = machines.filter(m => m.left)
      if (active.some(m => m.nextEnd <= now)) {
        this.setData({ machines:prioritized(P.machineRows(this.farmSave,now,byId,clock,best),this.data.focus) })
      } else if (active.length) {
        // Keep the same list between completions so a tick cannot replace a button mid-tap.
        for (const m of active) {
          m.left = Math.ceil((m.nextEnd - now) / 1000)
          m.slots[m.ready].status = clock(m.left)
        }
        this.setData({ machines })
      }
    }
    if (this.data.farmPanel === 'order' && this.data.tickets[0]?.date !== P.today(now)) {
      this.setData({ tickets:ticketRows(this.farmSave,now) })
    }
    if (this.data.farmPanel !== 'land') return
    const next = plots(this.farmSave, now)
    const previous = this.data.plots
    if (next.some((p, i) => p.action === 'harvest' && previous[i].action !== 'harvest')) {
      this.setData({ plots: next, farmNote: '有作物成熟啦，点金色地块收获。' })
    } else if (next.some((p, i) => p.countdown !== previous[i].countdown || p.action !== previous[i].action)) this.setData({ plots: next })
  },
  stopFarm() {
    this.clearOuting()
    clearInterval(this.plotTimer)
    clearTimeout(this.cuddleTimer)
    clearTimeout(this.tasteTimer)
    clearTimeout(this.farmToastTimer)
    this.setData({ guide:{}, tasting: '', cuddle:'', nameId:'', farmToast: '', deal: data.deal })
  },
  farmView(f) {
    this.farmSave = f
    return view(f, this.data.farmPanel, this.data.store, this.data.farmRows, this.data.slow, this.data.best, this.data.seed, this.data.feedBest, this.data.focus)
  },
  goFarm(event) {
    const { panel, store, sow: seed, focus = '' } = event.currentTarget.dataset
    const target = panel || this.data.farmPanel
    if (!tabs.some(t => t.id === target)) return
    const choices = filters[target] || []
    if (store && !choices.some(t => t.id === store)) return
    if (this.data.farmPanel === 'outing' && target !== 'outing') this.clearOuting()
    const patch = { farmPanel: target, guide:{}, focus, nameId:'', menuOpen:false, decorOpen:focus === 'decor', store: store || (choices.length ? choices[0].id : 'all'),
      farmNote: '', farmToast: '', farmRows: [], deal: data.deal, tasting: '' }
    if (target === 'land' && crops.some(c => c.id === seed)) {
      patch.seed = seed
      patch.farmNote = '已选' + byId(seed).label + '种子，点空地播种。'
    }
    const changedPanel = target !== this.data.farmPanel
    this.setData(patch)
    this.refreshFarm()
    if (focus === 'breed' || focus === 'decor') wx.nextTick(()=>wx.pageScrollTo({selector:focus === 'breed' ? '.breed-card' : '.cafe-upgrade'}))
    else if (changedPanel) wx.pageScrollTo({ scrollTop: 0, duration: 0 })
  },
  petAnimal(event) {
    const id = event.currentTarget.dataset.animal
    const animal = this.data.animals.find(a => a.id === id)
    if (!animal) return
    if (animal.stage === 'empty') return this.setData({ farmNote:'领养后就可以喂食啦。' })
    this.commitFarm({ op:'pet',id })
  },
  toggleFarm(event) {
    const { option, id } = event.currentTarget.dataset
    if (option === 'stack') {
      const item = byId(id)
      this.setData({ guide:item && this.farmSave.bag[id] ? guideFor(item,this.farmSave) : {} })
    }
    if (option === 'rich') this.setData({ richNext:!this.data.richNext, farmNote:this.data.richNext ? '接下来播种不使用品质肥。' : '接下来播种每块地使用 1 袋品质肥，用完自动关闭。' })
    if (option === 'menu') this.setData({ menuOpen:!this.data.menuOpen, decorOpen:false })
    if (option === 'upgrades') this.setData({ decorOpen:!this.data.decorOpen, menuOpen:false })
    if (option === 'feedBest') {
      this.setData({feedBest:!this.data.feedBest})
      this.setData(this.farmView(this.farmSave))
    }
    if (option === 'best') {
      this.setData({ best:!this.data.best })
      this.setData(this.farmView(this.farmSave))
    }
    if (option === 'name') this.setData({ nameId:id || '',petName:this.farmSave.herd?.[id]?.name || '' })
  },
  nameAnimal(event) {
    this.setData({ petName:event.detail.value })
  },
  saveAnimal() {
    if (!this.data.petName.trim()) return
    this.commitFarm({ op:'rename',id:this.data.nameId,name:this.data.petName.trim() })
    this.setData({ nameId:'' })
  },
  chooseGrade(event) {
    const d = this.data.deal, only = Number(event.currentTarget.dataset.grade)
    if (d.op !== 'sell') return
    const count = only === -1 ? this.farmSave.bag[d.id] : d.tiers.find(t => t.g === only)?.qty
    if (!count) return
    this.setData({ deal:{ ...d,only,max:Math.min(99,count) } })
    this.setAmount(1)
  },
  changePace(event) {
    if (this.data.mode !== 'farm' || !this.farmSave) return
    this.setData({ slow: event.currentTarget.dataset.pace === 'slow', farmNote: '仅影响接下来的播种和喂食，不改变已有倒计时。' })
    this.setData(this.farmView(this.farmSave))
  },
  chooseSeed(event) {
    const id = event.currentTarget.dataset.seed
    if (!crops.some(c => c.id === id)) return
    const crop = byId(id)
    if (crop.lv > P.level(this.farmSave,'grow')) return this.setData({ farmNote:'种植 ' + crop.lv + ' 级解锁' + crop.label })
    const seconds = cycleTime(crop.time, this.data.slow)
    const activeSeed = seedInfo(this.farmSave, crop, this.data.slow)
    const cost = !activeSeed.bags ? '需自然成熟。' : this.data.richNext ? '本轮需自然成熟。' :
      '催熟最多 ' + activeSeed.bags + ' 袋。'
    this.setData({ seed: id, activeSeed, farmNote: crop.label + ' · ' + span(seconds) + '成熟，浇水后' + span(wateredDuration(seconds)) + '，收 ' + (this.data.slow ? 3 : 2) + ' 份。' + (crop.repeat ? '共收 ' + crop.repeat + ' 轮。' : '') + cost })
  },
  chooseCare(event) {
    const { op, slot, rev } = this.data.deal
    const choice = event.currentTarget.dataset.choice
    if (op !== 'care' || !['water','enrich','fertilize'].includes(choice)) return
    this.cancelDeal()
    if (choice === 'fertilize') return this.farmAction({currentTarget:{dataset:{op:choice,slot}}})
    this.commitFarm({op:choice,slot,rev})
  },
  farmAction(event) {
    if (!this.farmSave || this.data.mode !== 'farm' || this.data.walletError || this.data.deal.op) return
    const { op: command, id, slot, input, date } = event.currentTarget.dataset
    const quickSeed = command === 'restock'
    const op = quickSeed ? 'buy' : command
    if (quickSeed && (this.data.farmPanel !== 'land' || !this.data.seedChoices.some(c => c.seedId === id && c.canBuy))) return
    const animal = animals.find(a => a.id === id)
    if (op === 'expandQueue' || op === 'cancelJob') {
      const machine = this.data.machines.find(m => m.id === id)
      if (this.data.farmPanel !== 'work' || !machine?.owned) return
      const expand = op === 'expandQueue'
      const task = machine.slots[Number(slot)]
      if (expand ? !machine.upgrade : task?.state !== 'queued') return
      const rev = this.farmSave.rev
      const content = expand ? '花费 ' + machine.upgrade + ' 萝萝币，把' + machine.name + '扩到 ' + (machine.limit + 1) + ' 格？' :
        '撤回' + task.grade + task.name + '？原料将按原品质退回。'
      return wx.showModal({ title:expand ? '扩建队列' : '撤回排队',content,
        success:res => { if (res.confirm) this.commitFarm({op,id,slot:Number(slot),rev}) } })
    }
    const price = op === 'barn' ? this.data.barnCost : op === 'adopt' ? animal?.price :
      op === 'install' ? P.machines.find(m => m.id === id)?.price : op === 'decorate' ? this.data.cafe.next.price : 0
    const request = op === 'deliver' ? this.data.order : op === 'submit' ? this.data.tickets.find(row => row.id === id) : null
    if (request?.highest >= 2) {
      const rev = this.farmSave.rev
      return wx.showModal({ title:'交单会用到精品或传说',content:request.breakdown + '，确认交付？',
        success:res => { if (res.confirm) this.commitFarm({ op,id,rev,date:Number(date) }) } })
    }
    if (op === 'breed') return this.commitFarm({op,id})
    if (price) {
      const rev = this.farmSave.rev
      const content = '花费 ' + price + ' 萝萝币' + (op === 'decorate' ? '和 ' + this.data.cafe.next.cloth + ' 份羊毛布' : '') + '？'
      return wx.showModal({ title:'确认操作',content,success:res => { if (res.confirm) this.commitFarm({ op,id,rev }) } })
    }
    const item = byId(id)
    if (op === 'use' && ['alpineMilk','whiteTruffle','richMilk','truffle'].includes(id)) {
      const maker = P.machines.find(m=>m.recipes.some(pair=>pair[0] === id))
      return this.goFarm({currentTarget:{dataset:{panel:'work',focus:maker.id}}})
    }
    if (op === 'use' && item && textileLinks[id]) {
      return this.goFarm({ currentTarget:{ dataset:{ panel:textileLinks[id].panel,focus:textileLinks[id].panel === 'work' ? 'loom' : '' } } })
    }
    if (op === 'use' && (id === 'cloth' || item?.type === 'fiber')) {
      this.goFarm({ currentTarget:{ dataset:{ panel:'cafe' } } })
      this.setData({ decorOpen:true })
      return
    }
    if (op === 'use' && item && ['seed', 'ingredient', 'tool','material'].includes(item.type)) {
      this.goFarm({ currentTarget: { dataset: {
        panel: ['ingredient','material'].includes(item.type) ? 'cook' : 'land',
        sow: item.type === 'seed' ? item.icon : undefined,
      } } })
      if (item.type === 'tool') this.setData({ farmNote: notes[id] })
      return
    }
    if (op === 'fertilizeAll') {
      if (this.data.farmPanel !== 'land') return
      const deal = ripenBatch(this.farmSave,Date.now())
      if (!deal.count && !deal.soon) return this.showFarmToast('暂无可催熟的作物。日常作物先浇水，稀有或已施品质肥的作物需自然成熟。')
      return this.setData({deal})
    }
    if (op === 'enrichAll') {
      if (this.data.farmPanel !== 'land') return
      const f = this.farmSave
      const bags = qualityPlots(f,Date.now()).length
      if (!bags) return this.showFarmToast('没有需要施肥的作物。已成熟或本轮已施肥的地块会跳过。')
      const missing = bags - (f.bag.enrich || 0)
      if (missing > 0) return this.showFarmToast('共需 ' + bags + ' 袋，还差 ' + missing + ' 袋。可点作物单独施肥。')
      this.setData({deal:{ op, rev:f.rev, bags, icon:'enrich', button:'施肥', qty:1, max:1,
        label:'给 ' + bags + ' 块地施品质肥？消耗 ' + bags + ' 袋。' }})
      return
    }
    if (op === 'care' || op === 'wait' || op === 'fertilize') {
      if (this.data.farmPanel !== 'land') return
      const {deal,error} = plotDialog(this.farmSave,op,Number(slot),Date.now())
      if (error) return this.showFarmToast(error)
      if (!deal || op === 'wait') return this.refreshFarm()
      this.setData({deal})
      return
    }
    if (op === 'sowAll') return this.commitFarm({ op, id: this.data.seed })
    if (op === 'batch') {
      if (!item?.need || locked(this.farmSave,item)) return
      const max = portions(item, this.farmSave)
      if (!max) return
      this.setData({ deal: { op: 'cook', id, icon: id, label: '批量制作 · ' + item.label, button: '制作',
        rev: this.farmSave.rev, max, unit: 0, qty: 1, total: 0, ...batchPreview(this.farmSave,item,1,this.data.best) } })
      return
    }
    if (op === 'plant') return this.commitFarm({ op, id: this.data.seed, slot: Number(slot) })
    if (['buy', 'sell', 'expand'].includes(op)) {
      const sell = op === 'sell', expand = op === 'expand'
      if (sell && (!item || !item.sell || !this.farmSave.bag[id])) return
      if (op === 'buy' && (item?.price === undefined || (!seeds.includes(item) && !supplies.includes(item)))) return
      if (op === 'buy' && item.type === 'seed' && byId(item.icon).lv > P.level(this.farmSave, 'grow')) return
      if (expand && !this.data.expansion) return
      const unit = expand ? this.data.expansion : sell ? item.sell : item.price
      const limit = sell ? this.farmSave.bag[id] : unit ? Math.floor(this.data.balance / unit) : 99
      const max = expand || item.type === 'decor' ? 1 : Math.max(1, Math.min(99, limit))
      this.setData({ deal: { op, id: id || '', slot: Number(slot || 0), unit, max, total: unit, qty: 1,
        quickSeed, isSeed: item?.type === 'seed', stock: this.farmSave.bag[id] || 0,
        ...(sell ? { tiers:tiers(this.farmSave,item),only:-1,...P.quote(this.farmSave,item,1) } : {}),
        rev: this.farmSave.rev, icon: expand ? 'seedling' : item.icon || id,
        label: expand ? '扩建一块地' : (sell ? '卖给小狮子 · ' : '购买 · ') + item.label,
        button: expand ? '扩建' : sell ? '出售' : '购买' } })
      return
    }
    this.commitFarm({ op, id, input, date:Number(date), slot: Number(slot) })
  },
  typeAmount(event) {
    const d = this.data.deal
    if (!d.op || d.max <= 1) return
    const text = event.detail.value
    this.setAmount(/^[0-9]+$/.test(text) ? Number(text) : NaN, text)
  },
  setAmount(qty, text) {
    const d = this.data.deal
    const valid = positive(qty) && qty <= d.max
    const preview = d.op === 'cook' && valid ? batchPreview(this.farmSave,byId(d.id),qty,this.data.best) : {}
    this.setData({ deal: { ...d, ...preview, qty: valid ? qty : text, invalid: !valid, total: valid ? d.unit * qty : '—',
      ...(valid && d.op === 'sell' ? P.quote(this.farmSave,byId(d.id),qty,d.only) : {}) } })
  },
  changeAmount(event) {
    const d = this.data.deal
    if (!d.op) return
    const delta = Number(event.currentTarget.dataset.delta)
    if (!Number.isSafeInteger(delta)) return
    const qty = Math.max(1, Math.min(d.max, (d.invalid ? 0 : d.qty) + delta))
    this.setAmount(qty)
  },
  toggleSkipSoon() {
    const d = this.data.deal
    if (d.op !== 'fertilizeAll' || d.rev !== this.farmSave.rev) return
    this.setData({deal:ripenBatch(this.farmSave,Date.now(),!d.skipSoon)})
  },
  cancelDeal() { this.setData({ deal: data.deal }) },
  confirmDeal() {
    const d = this.data.deal
    if ((d.isSeed && this.data.balance < d.total) || !d.op || d.invalid || !positive(d.qty) || d.qty > d.max) return
    this.cancelDeal()
    if (d.op === 'shop') return this.purchase(d)
    if (d.op === 'sell' && d.highest >= 2) {
      return wx.showModal({ title:'含精品或传说物品',content:d.breakdown + '，确认出售？',
        success:res => { if (res.confirm) this.commitFarm({ ...d,approved:true }) } })
    }
    this.commitFarm(d)
  },
  commitFarm(action) {
    const { op, id, slot, qty } = action
    const prev = this.farmSave
    const item = byId(id)
    if (!action.approved && (action.rev === undefined || action.rev === prev.rev)) {
      const warning = qualityWarning(prev, action, this.data)
      if (warning) {
        const rev = prev.rev
        return wx.showModal({title:'确认使用高品质物品',content:warning,
          success:r=>{ if (r.confirm) this.commitFarm({...action,rev,approved:true}) }})
      }
    }
    let error = ''
    const saved = this.updateWallet(w => {
      if (!w.farm || w.farm.rev !== (action.rev === undefined ? prev.rev : action.rev)) {
        error = '农场刚刚有变化，已刷新，请再试一次。'
        return false
      }
      action.best = this.data.best
      action.feedBest = this.data.feedBest
      action.rich = this.data.richNext
      action.slow = this.data.slow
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
      if (op === 'openCafe') note = '小狮子系好围裙，开门迎客啦！'
      if (op === 'closeCafe') note = '打烊啦，今天辛苦了！'
      if (op === 'swapDish') note = '换道菜吧，不扣食材。'
      if (op === 'weave') note = '羊毛桌布铺好了，每桌多赚 2 枚！'
      if (op === 'sowAll') note = '已播种' + item.label + '，共 ' + action.changed + ' 块地。'
      if (op === 'waterAll') note = '给 ' + action.changed + ' 块地浇好水啦！'
      if (op === 'harvestAll') note = '收获 ' + action.changed + ' 块地，共 ' + action.amount + ' 份作物。'
      if (op === 'adopt') note = animals.find(a => a.id === id).label + '住下啦，来喂第一餐吧！'
      if (op === 'nurse' || op === 'boost') note = animalLines[id]
      if (op === 'collect') {
        const animal = animals.find(a => a.id === id)
        note = byId(animal.output).label + ' ×' + (this.farmSave.bag[animal.output] - (prev.bag[animal.output] || 0)) + ' 已放入背包。'
      }
      if (op === 'plant') note = '种下' + item.label + '啦，点地块浇水能更快长大。'
      if (op === 'water') note = '浇好水啦！生长时间缩短了三分之一。'
      if (op === 'fertilize') note = '已用 ' + action.ripenBags + ' 袋催熟肥，点金色地块收获吧！'
      if (op === 'expand') note = '新土地开好啦！'
      if (op === 'harvest') {
        note = byId(prev.fields[slot].id).label + ' ×' + yieldOf(prev.fields[slot]) + ' 已放入背包。'
        if (this.farmSave.fields[slot]) note += '新一轮可以浇水啦。'
      }
      if (op === 'buy' || op === 'cook') note = item.label + ' ×' + (qty || 1) + ' 已放入背包。'
      if (op === 'buy' && action.quickSeed) {
        const crop = byId(item.icon)
        this.setData({ seed: crop.id, activeSeed: seedInfo(this.farmSave, crop, this.data.slow) })
        note = '已选' + item.label + '，现有 ' + this.farmSave.bag[id] + ' 袋。'
      }
      if (op === 'buy' && id === 'mat') {
        note = this.data.farmPanel === 'outing' ? '野餐垫铺好啦，挑一样好吃的吧！' : '野餐垫到手啦，点「野餐」去林间摆一桌！'
      }
      if (op === 'skip') note = '小狮子换了个愿望。'
      if (op === 'use' && item.type === 'decor') note = item.label + (this.farmSave[id] ? '摆好了！' : '收好啦。')
      if (op === 'use' && item.type !== 'decor') {
        const drink = item.type === 'drink'
        note = drink ? '咕嘟咕嘟，' + item.label + '真好喝！' : '啊呜一口，' + item.label + '真香！'
        if (this.data.hasCat && this.data.picnic) note += this.data.catName + '也有猫条！'
        clearTimeout(this.tasteTimer)
        this.setData({ serving: id, tasting: drink ? 'sip' : 'bite' })
        this.tasteTimer = setTimeout(() => this.setData({ tasting: '' }), 2500)
      }
    }
    if (saved && action.note) note = action.note
    if (saved && !this.data.richStock && this.data.richNext) this.setData({ richNext:false })
    if (saved && action.top) note += ' 最高' + P.ranks[action.top]
    if (saved && action.drop) note += action.drop
    if (saved && op === 'cuddle') {
      clearTimeout(this.cuddleTimer)
      this.setData({ cuddle:id })
      this.cuddleTimer = setTimeout(() => this.setData({ cuddle:'' }),1200)
    }
    if (op === 'cook' && saved && quality(prev.made?.[id] || 0) < quality(this.farmSave.made[id])) note += ' 厨艺升星！'
    if (saved && ['serve','cook'].includes(op)) {
      const unlocked = menu(this.farmSave).filter(r => locked(prev,r))
      if (unlocked.length) note += ' 解锁' + unlocked[0].label + '！'
    }
    // Only the wallet recovery controls require going back to the top.
    const panel = this.data.farmPanel
    if (this.data.walletError) {
      this.setData({ farmNote:note, farmToast:'' })
      wx.pageScrollTo({ scrollTop: 0, duration: 0 })
    } else if (panel === 'outing' || (panel === 'land' && !['breed','buy','enrich','enrichAll','fertilizeAll'].includes(op))) {
      this.setData({ farmNote:note })
    } else this.showFarmToast(note)
  },
  showFarmToast(note) {
    clearTimeout(this.farmToastTimer)
    this.setData({ farmToast:note, farmNote:note })
    this.farmToastTimer = setTimeout(() => this.setData({ farmToast: '' }), 2000)
  },
}
// Both counters share stock and use the same validated purchase operation.
const groceries = supplies.map(item => ({ ...item, hint: itemHint(item) }))
function buyGrocery(w, id, qty) {
  if (!groceries.some(item => item.id === id)) return '商品已下架。'
  if (!w.farm) w.farm = initial()
  return apply(w, { op: 'buy', id, qty }, Date.now())
}
module.exports = { data, methods, readFarm, groceries, buyGrocery }
