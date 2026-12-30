// Totals stay in bag. Only the three higher grades need separate counts.
const ranks = ['普通', '优良', '精品', '传说']
const factors = [1, 1.5, 2.5, 5]
const thresholds = [0, 8, 20, 36, 60, 92, 132, 180, 240, 320, 420, 540, 680, 840, 1020, 1220, 1440, 1680, 1940, 2220]
const maxLevel = thresholds.length
const maxXp = thresholds[maxLevel - 1]
// Each skill uses the highest unlocked tier, not a sum of previous tiers.
const tier = lv => Math.floor(lv / 5)
const seedChance = lv => [4,4,8,10,12][tier(lv)]
const extraProduce = lv => Math.max(0,tier(lv)-2)
const cookBonus = lv => tier(lv) * .25
const craftCut = lv => [0,15,30,35,40][tier(lv)]
const tradeBonus = lv => tier(lv) * 10
const skills = [
  ['grow', '种植', 'seedling', '解锁葡萄', lv => lv === 5 ? '解锁蜜桃 · 品质提升' : '稀有种子概率 ' + seedChance(lv) + '%'],
  ['care', '养殖', 'cow', '每天摸摸、刷毛、喂食', lv => lv === 5 ? '每天可多得 1 点好感' : lv === 10 ? '专属产物概率翻倍' : '每轮产量 +' + extraProduce(lv) + ' 份'],
  ['cook', '料理', 'pancakes', '制作不同料理', lv => (lv === 5 ? '解锁蜂蜜松饼 · ' : lv === 10 ? '解锁白雪蛋糕 · ' : '') + '品质评分 +' + cookBonus(lv)],
  ['craft', '加工', 'mill', '解锁进阶设备', lv => '加工时间缩短 ' + craftCut(lv) + '%'],
  ['trade', '经营', 'cafe', '交订单或上菜', lv => (lv === 5 ? '解锁进阶订单 · ' : '') + '订单赏金 +' + tradeBonus(lv) + '%'],
]
const level = (f, id) => thresholds.filter(n => (f.xp?.[id] || 0) >= n).length
function train(f, id, amount) {
  if (!f.xp) f.xp = {}
  f.xp[id] = Math.min(maxXp, (f.xp[id] || 0) + amount)
}
function skillRows(f) {
  return skills.map(([id, name, icon, hint, reward]) => {
    const lv = level(f, id), xp = f.xp?.[id] || 0
    const start = thresholds[lv - 1], next = thresholds[lv]
    const perks = [5,10,15,20].map(n=>({n, earned:lv >= n, label:reward(n)}))
    return { id, name, icon, lv, hint, perks, text: next ? xp + ' / ' + next : '已满级',
      percent: next ? Math.floor((xp - start) * 100 / (next - start)) : 100 }
  })
}
function counts(f, id) {
  const extra = f.grades?.[id] || [0, 0, 0]
  return [(f.bag[id] || 0) - extra[0] - extra[1] - extra[2], ...extra]
}
function change(f, id, grade, delta) {
  const total = (f.bag[id] || 0) + delta
  if (!Number.isSafeInteger(total) || total < 0 || counts(f, id)[grade] + delta < 0) throw Error('Invalid stock')
  if (total) f.bag[id] = total
  else delete f.bag[id]
  if (grade) {
    if (!f.grades) f.grades = {}
    const extra = f.grades[id] || [0, 0, 0]
    extra[grade - 1] += delta
    if (extra.some(Boolean)) f.grades[id] = extra
    else delete f.grades[id]
  }
}
function give(f, id, grade) {
  change(f, id, grade, 1)
  if (!f.found) f.found = {}
  f.found[id] = Math.max(grade, f.found[id] || 0)
}
function pick(f, id, best = false, min = 0) {
  const stacks = counts(f, id)
  return (best ? [3, 2, 1, 0] : [0, 1, 2, 3]).find(g => g >= min && stacks[g])
}
function take(f, id, amount = 1, best = false, min = 0) {
  let sum = 0
  for (let i = 0; i < amount; i++) {
    const grade = pick(f, id, best, min)
    if (grade === undefined) throw Error('Missing grade')
    change(f, id, grade, -1)
    sum += grade
  }
  return sum
}
function value(item, grade) {
  return Math.round(item.sell * factors[grade])
}
function quote(f, item, qty, only = -1, min = 0) {
  let total = 0, highest = 0
  const parts = []
  counts(f, item.id).forEach((stock, g) => {
    if (g < min || !stock || !qty || (only !== -1 && only !== g)) return
    const amount = Math.min(stock, qty)
    parts.push(ranks[g] + ' ×' + amount)
    highest = g
    total += amount * value(item, g)
    qty -= amount
  })
  if (qty) throw Error('Not enough stock')
  return { total, highest, breakdown: parts.join(' · ') }
}
function qualityOdds(slow, boost = 0, enriched = false, feedGrade = 0) {
  // Extra legendary rolls come from the normal tier, preserving the other bonuses.
  const extra = (enriched ? (slow ? 3 : 1) : 0) + [0,1,3,6][feedGrade]
  boost += [0,6,12,20][feedGrade]
  if (enriched) boost += 18
  const legendary = (slow ? 3 : 0) + extra
  const fine = (slow ? 17 : 3) + boost / 2
  const good = (slow ? 45 : 17) + boost / 2
  return [100 - good - fine - legendary, good, fine, legendary]
}
function rollOdds(odds) {
  let n = Math.random() * 100
  for (let i=3; i>0; i--) {
    if (n < odds[i]) return i
    n -= odds[i]
  }
  return 0
}
function roll(...args) {
  return rollOdds(qualityOdds(...args))
}
const today = now => {
  const date = new Date(now)
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
}
const hearts = pen => Math.min(5, 1 + Math.floor((pen?.bond || 0) / 6))
function bond(f, pen, now, points) {
  const day = today(now)
  if (pen.day > day) return 0
  if (pen.day !== day) { pen.day = day; pen.daily = 0 }
  const cap = level(f, 'care') >= 5 ? 4 : 3
  const gained = Math.min(points, Math.max(0, cap - pen.daily), 24 - (pen.bond || 0))
  pen.daily += gained
  pen.bond = (pen.bond || 0) + gained
  if (gained) train(f, 'care', gained)
  return gained
}
const machines = [
  { id: 'presser', family: 'fruitJam', name: '果酱机', price: 500, lv: 1, seconds: 120, recipes: [['berryfruit','strawberryJam'],['blueberry','blueberryJam'],['peach','peachJam'],['pineapple','pineappleJam'],['orange','orangeJam'],['apple','appleJam']] },
  { id: 'mill', name: '磨坊', price: 600, lv: 1, seconds: 90, recipes: [['wheat','flour']] },
  { id: 'dairy', family: 'cheese', name: '奶酪机', price: 800, lv: 2, seconds: 180, recipes: [['milk','milkCheese'],['goatMilk','goatCheese'],['richMilk','richCheese']], retired: [['alpineMilk','alpineCheese']] },
  { id: 'loom', family: 'cloth', name: '织布机', price: 1000, lv: 2, seconds: 240, recipes: [['wool','cloth'],['fineWool','worsted'],['cashmere','cashmereCloth']] },
  { id: 'press', name: '榨油机', price: 1500, lv: 3, seconds: 300, recipes: [['corn','oil'],['truffle','truffleOil'],['whiteTruffle','whiteOil']] },
  { id: 'cask', name: '酿造桶', price: 2000, lv: 4, seconds: 420, recipes: [['grape','brew'],['apple','vinegar']] },
]
// Older saves have unflavoured stock and jobs. Keep those IDs as the generic
// ingredient keys. A specific flavour in a recipe only accepts that exact item.
// Retired recipes still identify saved jobs and stock, but cannot be started.
const knownRecipes = m => m.retired ? m.recipes.concat(m.retired) : m.recipes
const families = Object.fromEntries(machines.filter(m => m.family).map(m =>
  [m.family, [...new Set([m.family, ...knownRecipes(m).map(pair => pair[1])])]]))
function stock(bag, id) {
  return families[id] ? families[id].reduce((n, key) => n + (bag[key] || 0), 0) : bag[id] || 0
}
// Resolve the same stacks for the preview, the actual debit and order pricing.
function materialPlan(f, id, qty, best, byId, min = 0) {
  const choices = (families[id] || [id]).map(byId).sort((a,b) => a.sell - b.sell)
  const parts = []
  for (const grade of best ? [3,2,1,0] : [0,1,2,3]) {
    if (grade < min) continue
    for (const item of choices) {
      const amount = Math.min(qty, counts(f,item.id)[grade])
      if (!amount) continue
      parts.push({ id:item.id, grade, amount, label:item.label, unit:value(item,grade) })
      qty -= amount
      if (!qty) return parts
    }
  }
  throw Error('Missing materials')
}
function consumePlan(f, parts) {
  let sum = 0
  for (const part of parts) {
    change(f,part.id,part.grade,-part.amount)
    sum += part.grade * part.amount
  }
  return sum
}

function duration(f, m) {
  const lv = level(f, 'craft')
  return Math.ceil(m.seconds * (100 - craftCut(lv)) / 100)
}
const initialSlots = 2
const slotPrices = [500, 1200, 2500]
const capacity = (f, id) => f.workSlots?.[id] ?? initialSlots
const slotPrice = (f, id) => slotPrices[capacity(f,id) - initialSlots] || 0

// Keep the original job as the head so old saves and jobs keep their finish time.
// Absolute deadlines let every machine advance while the app is closed.
function jobsFor(head) {
  if (!head) return []
  const { queue = [], ...first } = head
  return [first, ...queue]
}
function saveJobs(f, id, jobs) {
  const [first, ...queue] = jobs
  f.works[id] = queue.length ? { ...first, queue } : first || null
}
function machineRows(f, now, byId, clock, best) {
  return machines.map(m => {
    const head = f.works?.[m.id]
    const owned = head !== undefined
    const jobs = jobsFor(head)
    const limit = capacity(f,m.id)
    const ready = jobs.filter(j => j.end <= now).length
    const job = jobs[ready]
    const left = job ? Math.ceil((job.end - now) / 1000) : 0
    const slots = owned ? Array.from({length:limit}, (_,slot) => {
      const task = jobs[slot]
      if (!task) return { slot, state:'empty' }
      const product = byId(task.output)
      const state = slot < ready ? 'done' : slot === ready ? 'active' : 'queued'
      return { slot, state, machine:m.id, output:task.output, icon:product.icon || product.id,
        name:product.label, grade:ranks[task.grade], status:state === 'done' ? '待收取' : state === 'active' ? clock(left) : '排队·撤回' }
    }) : []
    const choices = m.recipes.map(([input, output]) => {
      const grade = pick(f, input, best)
      const price = value(byId(output), grade ?? 0)
      const raw = value(byId(input), grade ?? 0)
      return { enabled:owned && jobs.length < limit, enqueue:!!job, machine:m.id, input, output, have: !!f.bag[input], grade: ranks[grade] || '',
        name: byId(input).label, product: byId(output).label, icon: byId(output).icon || output,
        price, raw, gain:price - raw, count: f.bag[input] || 0, productStock: f.bag[output] || 0 }
    })
    return { ...m, choices, owned, left, ready, slots, limit, used:jobs.length, upgrade:slotPrice(f,m.id),
      locked: level(f, 'craft') < m.lv, time: clock(duration(f, m)), nextEnd:job?.end,
      output: job?.output, icon: job && (byId(job.output).icon || job.output),
      product: job ? ranks[job.grade] + byId(job.output).label : '' }
  })
}
function process(w, action, now, byId) {
  const { id, op, input, best, slot } = action
  const m = machines.find(m => m.id === id), f = w.farm
  if (!m) return '设备不存在。'
  const head = f.works?.[id]
  const jobs = jobsFor(head)
  if (op === 'install') {
    if (head !== undefined || w.balance < m.price || level(f, 'craft') < m.lv) return '请检查余额和设备等级。'
    w.balance -= m.price
    if (!f.works) f.works = {}
    f.works[id] = null
    action.note = m.name + '已安装，选一份原料开工吧。'
  } else if (head === undefined) {
    return '请先安装设备。'
  } else if (op === 'expandQueue') {
    const price = slotPrice(f,id)
    if (!price) return '队列已扩到上限。'
    if (w.balance < price) return '还差 ' + (price - w.balance) + ' 枚萝萝币。'
    w.balance -= price
    if (!f.workSlots) f.workSlots = {}
    f.workSlots[id] = capacity(f,id) + 1
    action.note = m.name + '已扩到 ' + f.workSlots[id] + ' 格。'
  } else if (op === 'process') {
    const pair = m.recipes.find(r => r[0] === input)
    if (!pair || !f.bag[input]) return '请检查原料和设备状态。'
    if (jobs.length >= capacity(f,id)) return '队列已满，请先收取成品或扩建。'
    const grade = take(f, input, 1, best)
    const start = Math.max(now, jobs[jobs.length - 1]?.end || 0)
    jobs.push({ output:pair[1], grade, end:start + duration(f, m) * 1000 })
    saveJobs(f,id,jobs)
    action.note = ranks[grade] + byId(pair[1]).label + (start > now ? '已排队。' : '开始制作啦。')
  } else if (op === 'cancelJob') {
    if (!Number.isInteger(slot) || slot < 1 || !jobs[slot] || jobs[slot-1].end <= now) return '只能撤回还在排队的任务。'
    const [removed] = jobs.splice(slot,1)
    const raw = knownRecipes(m).find(pair => pair[1] === removed.output)[0]
    const saved = removed.end - jobs[slot-1].end
    for (let i = slot; i < jobs.length; i++) jobs[i].end -= saved
    change(f,raw,removed.grade,1)
    saveJobs(f,id,jobs)
    action.note = '已退回' + ranks[removed.grade] + byId(raw).label + '。'
  } else if (op === 'finish') {
    const ready = jobs.filter(j => j.end <= now)
    if (!ready.length) return '还没有可以收取的成品。'
    for (const j of ready) give(f,j.output,j.grade)
    train(f, 'craft', 4 * ready.length)
    saveJobs(f,id,jobs.slice(ready.length))
    action.note = m.name + '的 ' + ready.length + ' 份成品已收进背包。'
  } else return '请重新选择操作。'
  return ''
}

const requests = [
  [['tomato',2], ['berryfruit',3], ['wheat',2], ['egg',2], ['corn',2]],
  [['milk',1], ['berryfruit',1], ['tomato',1], ['egg',1], ['wheat',1]],
  [['flour',1], ['fruitJam',1], ['cheese',1], ['cloth',1]],
]
const rareSeeds = ['snowBerry','goldPumpkin','rainbowCorn']
// New ticket IDs follow the original three. Keep their rotation and existing
// completion flags stable when opening a pre-2.29 save mid-day.
const premiumRequests = [
  { title:'精品委托', min:2, bonus:55, sets:[['milk'],['wheat'],['egg'],['blueberry'],['corn']] },
  { title:'传说委托', min:3, bonus:120, sets:[['berryfruit'],['tomato'],['wheat'],['milk'],['egg']] },
  { title:'综合订单', min:0, bonus:85, sets:[
    ['apple','flour','applePie'], ['tomato','egg','omelet'], ['blueberry','flour','jamBread'],
    ['milk','peachJam','peachJelly'], ['corn','oil','fries'], ['wheat','milkCheese','bread'],
  ] },
]
function premiumTickets(f, date, byId) {
  return premiumRequests.map(({title,min,bonus,sets},i) => {
    const index = i + requests.length
    const items = sets[date % sets.length]
    const parts = [], labels = []
    let total = 0
    for (const id of items) {
      const item = byId(id), grade = pick(f,id,false,min)
      const count = counts(f,id).slice(min).reduce((sum,n)=>sum+n,0)
      labels.push(item.label + ' ' + count + '/1')
      total += value(item, grade ?? min)
      if (grade !== undefined) parts.push({id,grade,amount:1})
    }
    const seed = rareSeeds[(date + index) % rareSeeds.length]
    return { id:String(index), date, title, min, items, item:items[0], bundle:labels.join(' · '),
      need:min === 3 ? '仅传说' : min ? '精品及以上' : '各交一份',
      have:parts.length, qty:items.length, parts, seed, done:f.requests?.day === date && f.requests.done.includes(index),
      highest:Math.max(0,...parts.map(p=>p.grade)),
      breakdown:parts.map(p=>ranks[p.grade] + byId(p.id).label + ' ×1').join(' · '),
      pay:Math.round((total + bonus) * (1 + tradeBonus(level(f,'trade')) / 100)),
      bonus:byId(seed).label + '种子 · 经营经验 +3' }
  })
}
function tickets(f, now, byId) {
  const date = today(now)
  return requests.map((list, i) => {
    const advanced = i === 2 && (f.requests?.day === date ? f.requests.advanced : level(f,'trade') >= 5)
    if (advanced) list = [['brew',1],['truffleOil',1],['cloth',2],['cheese',2]]
    const [item, qty] = list[(date + i) % list.length]
    const min = i === 1 ? 1 : 0
    const product = byId(item)
    const have = families[item] ? stock(f.bag, item) : counts(f, item).slice(min).reduce((a,b) => a + b, 0)
    const parts = families[item] && have >= qty ? materialPlan(f,item,qty,false,byId) : null
    const offer = parts ? {
      total: parts.reduce((sum,p) => sum + p.unit * p.amount, 0),
      highest: parts[parts.length - 1].grade,
      breakdown: parts.map(p => ranks[p.grade] + p.label + ' ×' + p.amount).join(' · '),
    } : have >= qty ? quote(f,product,qty,-1,min) : { total:value(product,min)*qty }
    const pay = Math.round((offer.total + (advanced ? 90 : [12, 22, 40][i])) * (1 + tradeBonus(level(f, 'trade')) / 100))
    const seed = rareSeeds[(date + i) % 3]
    const done = f.requests?.day === date && f.requests.done.includes(i)
    return { id: String(i), highest:offer.highest, breakdown:offer.breakdown, item, qty, pay, have, date, done, min, seed, parts,
      label: { fruitJam:'任意果酱', cheese:'任意奶酪', cloth:'任意布料' }[item] || product.label,
      need: min ? '优良以上' : '任意品质', title: advanced ? '进阶急单' : ['邻里采购','品质委托','工坊急单'][i],
      bonus: i ? byId(seed).label + '种子' + (i === 2 ? ' · 有机会得花车' : '') : '经营经验 +3' }
  }).concat(premiumTickets(f,date,byId))
}
function submit(w, a, now, byId) {
  const f = w.farm
  const row = tickets(f, now, byId).find(r => r.id === a.id)
  if (!row || row.date !== a.date || f.requests?.day > row.date || row.done || row.have < row.qty) return '委托已变化或材料不足。'
  if (row.parts) consumePlan(f,row.parts)
  else take(f, row.item, row.qty, false, row.min)
  if (f.requests?.day !== row.date) f.requests = { day: row.date, done: [], advanced:level(f,'trade') >= 5 }
  f.requests.done.push(Number(row.id))
  train(f, 'trade', 3)
  w.balance += row.pay
  a.note = row.title + '完成，获得 ' + row.pay + ' 币'
  if (row.id !== '0') {
    give(f, row.seed + 'Seed', 0)
    a.note += '和' + byId(row.seed).label + '种子'
  }
  if (row.id === '2' && !w.owned.includes('flowerCart') && Math.random() < .2) {
    w.owned.push('flowerCart')
    a.note += '，另得限定花车！'
  }
  return ''
}

// Reject invalid nested objects before writing a single transaction or importing a save.
function restore(source, f, byId) {
  function check(ok) { if (!ok) throw Error('Invalid farm progress') }
  const number = (n, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max
  const record = obj => obj && typeof obj === 'object' && !Array.isArray(obj)
  if (source.workSlots !== undefined) {
    check(record(source.workSlots))
    f.workSlots = {}
    for (const [id, count] of Object.entries(source.workSlots)) {
      check(machines.some(m => m.id === id) && source.works?.[id] !== undefined)
      check(number(count, initialSlots + slotPrices.length) && count > initialSlots)
      f.workSlots[id] = count
    }
  }
  for (const key of ['xp','grades','found','works','fans']) {
    const val = source[key]
    if (val === undefined) continue
    check(record(val))
    f[key] = {}
    for (const [id, v] of Object.entries(val)) {
      if (key === 'xp') check(skills.some(s => s[0] === id) && number(v, maxXp))
      if (key === 'fans') check(['hen','cow','sheep','duck','critic','bear','bunny','penguin','fox','panda','dog','pig','deer'].includes(id) && number(v))
      if (key === 'found') check(byId(id) && number(v, 3))
      if (key === 'grades') {
        check(byId(id)?.sell && Array.isArray(v) && v.length === 3 && v.every(n => number(n)) &&
          v[0] + v[1] + v[2] <= f.bag[id])
        f[key][id] = v.slice()
        continue
      }
      if (key === 'works') {
        const m = machines.find(m => m.id === id)
        check(m)
        if (v !== null) {
          check(record(v) && (v.queue === undefined || (Array.isArray(v.queue) && v.queue.length < capacity(f,id))))
          const jobs = jobsFor(v)
          for (const [i, job] of jobs.entries()) {
            check(record(job) && job.queue === undefined && number(job.grade,3) && number(job.end))
            check((i === 0 && m.family && job.output === m.family) || knownRecipes(m).some(r => r[1] === job.output))
            if (i) check(job.end > jobs[i-1].end)
          }
          saveJobs(f,id,jobs.map(({output,grade,end}) => ({output,grade,end})))
          continue
        }
      }
      f[key][id] = v
    }
  }
  for (const [id, limit] of [['barn',3],['decorLevel',2],['rep',1000]]) {
    if (source[id] !== undefined) { check(number(source[id], limit)); f[id] = source[id] }
  }
  check(['bee','goat','pig'].filter(id => f.herd?.[id]).length <= (f.barn || 0))
  if (source.requests !== undefined) {
    const { day, done, advanced } = source.requests
    check(number(day) && Array.isArray(done) && done.every(n => number(n,requests.length + premiumRequests.length - 1)) && new Set(done).size === done.length)
    check(typeof advanced === 'boolean')
    f.requests = { day, done: done.slice(), advanced }
  }
}
module.exports = { maxLevel, seedChance, extraProduce, cookBonus, qualityOdds, rollOdds, families, stock, materialPlan, consumePlan, level, train, skillRows, ranks, counts, give, pick, take, change, value, quote, roll,
  hearts, bond, machines, machineRows, process, tickets, submit, rareSeeds, today, restore }
