// Seat numbers stay fixed. Ticket numbers follow arrival order, independently of who is served first.
const starGoals = [0, 8, 24, 50, 90]
const rating = f => starGoals.filter(n => (f.rep || 0) >= n).length
const decorations = [
  { name: '花园窗台', price: 800, stars: 2, cloth: 1 },
  { name: '星光露台', price: 2400, stars: 4, cloth: 3 },
]
const facilities = [
  { id:'table', icon:'cafe', name:'加一张餐桌', price:2000, tip:'大厅多接待一位客人', seat:'大厅' },
  { id:'fine', icon:'cloth', name:'高级餐桌', price:5000, tip:'每桌口碑 +1，满星后多收 3 币' },
  { id:'bar', category:'drink', icon:'boba', name:'饮品柜台', price:8000, tip:'可搭售一杯库存饮品' },
  { id:'case', category:'sweet', icon:'cake', name:'甜品展示柜', price:12000, tip:'可搭售一份库存甜点' },
  { id:'kitchen', icon:'pot', name:'扩建厨房', price:20000, tip:'招牌菜单从 3 道扩到 6 道' },
  { id:'garden', icon:'planter', name:'花园露台', price:30000, tip:'加一桌露天座，口碑 +2', seat:'花园' },
  { id:'vip', icon:'crown', name:'贵宾包间', price:50000, tip:'加一桌贵宾座，主单收入 +50%', seat:'贵宾' },
  { id:'palace', icon:'starlight', name:'豪华餐厅', price:100000, tip:'星夜新装，主单收入 +10%' },
]
const counters = facilities.filter(x=>x.category)
const rates = [
  { id:'cheap', name:'快捷服务', percent:90, seconds:4, minutes:3, tip:'九折 · 4 秒 · 口碑 +1' },
  { id:'normal', name:'普通服务', percent:100, seconds:8, minutes:4, tip:'原价 · 8 秒' },
  { id:'high', name:'精品服务', percent:120, seconds:15, minutes:5, tip:'加价 20% · 15 秒 · 不合口味少 1 口碑' },
]
const rateOf = id => rates.find(r => r.id === id)
const interval = rate => rateOf(rate).minutes * 60000
const offlineLimit = 8 * 3600000
const categories = { drink:'饮品', meal:'主食', sweet:'甜点' }
const guests = [
  ['duck','小鸭阿黄','drink','嘎！下次还要坐窗边！'],
  ['sheep','绵羊卷卷','sweet','吃完心里暖乎乎的～'],
  ['bear','小熊麦麦','meal','吃饱才有力气！'],
  ['bunny','小兔糖糖','sweet','甜到耳朵尖啦！'],
  ['penguin','企鹅冰冰','cold','凉丝丝的真好喝！'],
  ['fox','狐狸橘子','fine','主厨选的食材真好！'],
  ['panda','熊猫团子','veg','清清爽爽，真新鲜！'],
  ['dog','小狗布丁','any','汪！我都喜欢！'],
  ['pig','小猪圆圆','cheap','划算又好吃！'],
  ['deer','小鹿芽芽','rich','这道菜很有心思！'],
  ['cow','奶牛花花','meal','哞～团团的手艺真好！'],
  ['hen','小鸡豆豆','sweet','光盘啦，给主厨点个赞！'],
]
// Quotes are deterministic. Only a validated serving action rolls a tip.
const tipTiers = [
  { limit:60, percent:5, name:'普通小费' },
  { limit:90, percent:10, name:'丰厚小费' },
  { limit:99, percent:20, name:'惊喜小费' },
  { limit:100, percent:50, name:'豪爽买单' },
]
function tipChance({key,likes,visits},grade,stars) {
  const personality = key === 'pig' ? -5 : key === 'fox' || (key === 'deer' && likes) ? 5 : 0
  return Math.min(55,15 + personality + (likes ? 10 : 0) + [0,5,10,20][grade] +
    (visits >= 3 ? 5 : 0) + (stars === 5 ? 5 : 0))
}
function rollTip(chance) {
  if (Math.random() >= chance / 100) return null
  const roll = Math.random()
  return tipTiers.find(t=>roll < t.limit / 100)
}
const tipAmount = (bill,percent) => Math.round(bill * percent / 100)

function visitor(ticket, legacy) {
  if (ticket % 5 === 0) {
    const expert = ticket % 10 === 0
    return { name:expert ? '品鉴师团栗' : '美食家栗栗', icon:'pig', key:'critic', critic:true, expert,
      review:expert ? '值得专程来吃！' : '值得写进旅行手记！' }
  }
  const i = ticket - 1 - Math.floor(ticket / 5)
  const [key,name,want,review] = guests[legacy ? [0,1,10,11][i % 4] : i % guests.length]
  return { key, name, want, review, icon:key }
}
function preference(guest,stars) {
  const min = guest.expert ? (stars >= 4 ? 3 : 2) : guest.critic ? (stars >= 3 ? 2 : 1) : 0
  if (min) return { text:['','优良及以上','精品及以上','传说料理'][min], likes:(r,g)=>g >= min }
  switch (guest.want) {
    case 'cold': return { text:'冰饮', likes:r=>['shake','melonjuice','juice','applemilk','berryice','fizz','aurora'].includes(r.id) }
    case 'fine': return { text:'精品及以上', likes:(r,g)=>g >= 2 }
    case 'veg': return { text:'素食', likes:r=>!Object.keys(r.need).some(k=>/egg|milk|cheese|fish/i.test(k)) }
    case 'cheap': return { text:'实惠菜', likes:(r,g,rate)=>rate === 'cheap' || r.sell <= 20 }
    case 'rich': return { text:'高级料理', likes:r=>!!(r.unlock || r.skill || r.stars) }
    case 'any': return { text:'都爱吃', likes:()=>true }
    default: return { text:categories[guest.want], likes:r=>r.category === guest.want }
  }
}
const has = (c,id) => !!c.builds?.includes(id)
const capacity = c => has(c,'kitchen') ? 6 : 3
const seats = c => ['大厅','大厅',...(c.builds || []).map(id=>facilities.find(x=>x.id === id).seat).filter(Boolean)]
const newCafe = () => ({ served:0, income:0, dish:'', rug:false })
const priced = (base,rate) => Math.round(base * rate.percent / 100)
const active = (t,now) => !(t.until > now)

module.exports = function restaurant({P,byId,menu,portions,quality,add,positive}) {
  // Validate optional fields without adding defaults to old exports. Migration happens on first action.
  function restoreCafe(f,farm) {
    if (f.cafe === undefined && f.specials === undefined) return
    const allowed = new Set(menu(farm).map(r=>r.id))
    const validList = (a,ok) => Array.isArray(a) && new Set(a).size === a.length && a.every(ok)
    const check = ok => { if (!ok) throw Error('Invalid cafe') }
    if (f.cafe !== undefined) {
      const {served,income,dish,rug,rate,builds,tables} = f.cafe
      check([served,income].every(n=>Number.isSafeInteger(n) && n >= 0) && typeof rug === 'boolean' && (dish === '' || allowed.has(dish)))
      const c = farm.cafe = {served,income,dish,rug}
      if (rate !== undefined) { check(rateOf(rate)); c.rate = rate }
      if (builds !== undefined) {
        check(validList(builds,id=>facilities.some(x=>x.id === id)))
        c.builds = builds.slice()
      }
      if (f.cafe.counterDay !== undefined) {
        const {day,bar,case:dessert,income:earned} = f.cafe.counterDay
        check(Number.isSafeInteger(day) && [bar,dessert,earned].every(v=>Number.isSafeInteger(v) && v >= 0))
        check((!bar || has(c,'bar')) && (!dessert || has(c,'case')) && bar+dessert <= served && earned <= income)
        c.counterDay = {day,bar,case:dessert,income:earned}
      }
      if (tables !== undefined) {
        const size = seats(c).length
        check(Array.isArray(tables) && tables.length === size && (!dish || dish === tables[0].dish))
        check(validList(tables.map(t=>t.seat),n=>Number.isInteger(n) && n >= 0 && n < size))
        c.tables = tables.map((t,i)=>{
          const {ticket,seat,dish,rate,hot,until,last,meal,legacy} = t
          check(positive(ticket) && ticket > (tables[i-1]?.ticket || 0) && ticket <= served + size)
          check(allowed.has(dish) && rateOf(rate) && typeof hot === 'boolean')
          const row = {ticket,seat,dish,rate,hot}
          if (legacy !== undefined) { check(legacy === true); row.legacy = true }
          if (until !== undefined) {
            check(positive(until) && positive(last) && last < ticket && allowed.has(meal))
            Object.assign(row,{until,last,meal})
            // Older saves can have a guest eating without a receipt.
            if (t.bill !== undefined || t.tipPercent !== undefined) {
              check(positive(t.bill) && t.bill <= income &&
                (t.tipPercent === 0 || tipTiers.some(x=>x.percent === t.tipPercent)))
              Object.assign(row,{bill:t.bill,tipPercent:t.tipPercent})
            }
            if (t.lastLegacy !== undefined) { check(t.lastLegacy === true); row.lastLegacy = true }
          }
          return row
        })
      }
      const {keep,auto} = f.cafe
      if (keep !== undefined) {
        check(keep && typeof keep === 'object' && !Array.isArray(keep))
        c.keep = {}
        for (const [id,n] of Object.entries(keep)) {
          check(allowed.has(id) && positive(n) && n <= 9999)
          c.keep[id] = n
        }
      }
      if (auto !== undefined) {
        const {best,updated,elapsed,served:n,food,tips,sold,due,reason} = auto
        check(typeof best === 'boolean' && [updated,elapsed,n,food,tips].every(v=>Number.isSafeInteger(v) && v >= 0))
        check(n <= served && food + tips <= income && Array.isArray(due) && ['', 'manual','empty','closed'].includes(reason))
        check(sold && typeof sold === 'object' && !Array.isArray(sold))
        const counts = {}
        let sum = 0
        for (const [id,count] of Object.entries(sold)) {
          check(allowed.has(id) && positive(count))
          counts[id] = count
          sum += count
        }
        check(sum >= n && sum <= 2*n)
        if (reason) check(!due.length)
        else {
          check(dish && tables && due.length === tables.length)
          for (const t of c.tables) {
            const at = due[t.seat]
            check(positive(at) && at > updated && at >= (t.until || 0) && at <= updated+interval(t.rate)+15000)
          }
        }
        c.auto = {best,updated,elapsed,served:n,food,tips,sold:counts,due:due.slice(),reason}
        if (auto.counterIncome !== undefined) {
          check(Number.isSafeInteger(auto.counterIncome) && auto.counterIncome >= 0 && auto.counterIncome <= food)
          c.auto.counterIncome = auto.counterIncome
        }
      }
    }
    if (f.specials !== undefined) {
      check(validList(f.specials,id=>allowed.has(id)) && f.specials.length <= capacity(farm.cafe || {}))
      farm.specials = f.specials.slice()
    }
  }
  function popular(list,now) {
    return Object.keys(categories).map(cat=>{
      const group = list.filter(r=>r.category === cat)
      return group[Math.abs(P.today(now)) % group.length]?.id
    }).filter(Boolean)
  }
  function choose(f,c,ticket,seat,now,best,stock,rate=c.rate || 'normal') {
    const list = menu(f), hot = popular(list,now)
    const choices = stock || (f.specials?.length ? list.filter(r=>f.specials.includes(r.id)) : list)
    const pref = preference(visitor(ticket),rating(f))
    const score = r => (f.bag[r.id] ? 20 : portions(r,f) ? 10 : 0) +
      (pref.likes(r,P.pick(f,r.id,best) || 0,rate) ? 4 : 0) +
      (f.specials?.includes(r.id) && hot.includes(r.id) ? 2 : 0)
    const scored = choices.map(r=>({id:r.id,score:score(r)}))
    const max = Math.max(...scored.map(r=>r.score))
    const top = scored.filter(r=>r.score === max)
    const dish = top[(ticket-1) % top.length].id
    return { ticket, seat, dish, rate, hot:!!f.specials?.includes(dish) && hot.includes(dish) }
  }
  function orders(f,c,now,best) {
    if (c.tables) return c.tables
    return seats(c).map((_,seat)=>seat === 0 && c.dish ?
      { ticket:c.served+1, seat, dish:c.dish, rate:'normal', hot:false, legacy:true } :
      choose(f,c,c.served+seat+1,seat,now,best))
  }
  function quote(f,c,t,best,now,preview=false) {
    const eating = !active(t,now)
    const guest = visitor(eating ? t.last : t.ticket, t.legacy || (eating && t.lastLegacy))
    const zone = seats(c)[t.seat], stars = rating(f), decor = f.decorLevel || 0
    const pref = preference(guest,stars), rate = rateOf(t.rate)
    const r = byId(eating ? t.meal : t.dish)
    const grade = P.pick(f,r.id,best) || 0, level = quality(f.made?.[r.id] || 0)
    const likes = pref.likes(r,grade,t.rate), visits = f.fans?.[guest.key] || 0
    const gain = Math.max(0,1 + decor + (likes ? (guest.critic ? 4 : 1) + Number(visits >= 3) : 0) +
      [0,0,1,2][grade] + (guest.expert && likes ? 2 : 0) + Number(has(c,'fine')) +
      (zone === '花园' ? 2 : 0) + Number(t.rate === 'cheap') - Number(t.rate === 'high' && !likes))
    const extra = Object.keys(r.need).some(id=>byId(id).type === 'material' || byId(id).repeat || byId(id).rare)
      ? (stars - 1) * 2 + (likes ? 4 : 0) : 0
    const premium = [0,2,6,14][grade] + (guest.expert && likes ? 18 : 0)
    const chef = r.unlock || r.skill || r.stars ? Math.ceil(r.sell * .06) : 0
    const rewards = (likes && stars === 5 ? 5 : 0) + (t.hot ? 6 : 0) + (likes && guest.key === 'fox' ? 12 : 0) + (has(c,'fine') && stars === 5 ? 3 : 0)
    const base = priced(P.value(r,grade) + 5,rate) + (level-1)*2 + (c.rug ? 2 : 0) + extra + premium + chef + rewards
    const pay = Math.round(base * (100 + (zone === '贵宾' ? 50 : 0) + (has(c,'palace') ? 10 : 0))/100)
    const sides = []
    if (!preview && !eating && f.bag[r.id]) {
      const auto = !!c.auto?.due.length
      const options = []
      if (guest.key === 'bear' && (auto ? available(f,c,r.id) : f.bag[r.id]) > 1) options.push({dish:r})
      for (const counter of counterStock(f,c,auto)) {
        if (counter.category !== r.category && counter.dish) options.push(counter)
      }
      // Manual service offers every eligible pairing. Automatic service still picks just one.
      const index = guest.key === 'bear' ? 0 : t.ticket % (options.length || 1)
      const choices = auto && options.length ? [options[index]] : options
      for (const {dish:d,id:counter,category} of choices) {
        const stacks = P.counts(f,d.id)
        if (d.id === r.id) stacks[grade]--
        const g = (best ? [3,2,1,0] : [0,1,2,3]).find(n=>stacks[n])
        sides.push({id:d.id,counter,kind:categories[category] || '同菜',label:d.label,grade:P.ranks[g],pay:P.value(d,g)+5})
      }
    }
    const bill = eating ? t.bill || 0 : 0
    const tip = bill ? tipAmount(bill,t.tipPercent) : 0
    return { ...guest, zone, num:t.seat+1, ticket:t.ticket, eating, until:t.until, left:eating ? Math.ceil((t.until-now)/1000) : 0,
      dish:r.id, label:r.label, category:r.category, count:f.bag[r.id] || 0, grade:P.ranks[grade], rateName:rate.name,
      taste:pref.text, hot:t.hot, visits, likes, gain, premium, chef, level, pay, sides, bill, tip, gradeIndex:grade }
  }
  // Both the main dish and any extra portion must come from the delegated menu.
  function available(f,c,id) {
    if (f.specials?.length && !f.specials.includes(id)) return 0
    return Math.max(0,(f.bag[id] || 0) - (c.keep?.[id] || 0))
  }
  function counterStock(f,c,auto) {
    const owned = counters.filter(x=>has(c,x.id))
    if (!owned.length) return []
    const dishes = menu(f)
    return owned.map(({id,category,name,icon})=>{
      let count = 0, largest = 0, stock = 0, dish
      for (const r of dishes) {
        if (r.category !== category) continue
        const qty = f.bag[r.id] || 0
        stock += qty
        const left = auto ? available(f,c,r.id) : qty
        count += left
        if (left > largest) { largest = left; dish = r }
      }
      return {id,category,name,icon,count,stock,dish}
    })
  }
  function listStock(f,c) {
    return menu(f).filter(r=>available(f,c,r.id))
  }
  function finishShift(c,now,reason) {
    const a = c.auto
    a.elapsed += Math.max(0,now-a.updated)
    a.updated = Math.max(a.updated,now)
    a.reason = reason
    a.due = []
  }
  // Replacing a sold-out dish never changes a seated guest's rate or deadline.
  function matchStock(f,c,now) {
    const a = c.auto
    if (!a?.due.length) return
    const list = listStock(f,c)
    if (!list.length) return finishShift(c,now,'empty')
    for (const t of c.tables) {
      if (!available(f,c,t.dish)) {
        const replacement = choose(f,c,t.ticket,t.seat,now,a.best,list,t.rate)
        t.dish = replacement.dish
        t.hot = replacement.hot
      }
    }
    c.dish = c.tables[0].dish
  }
  function startShift(f,c,now,best) {
    if (!listStock(f,c).length) return '可售库存为 0，请先备菜或调整保留数量。'
    c.tables = orders(f,c,now,best)
    const due = []
    for (const t of c.tables) due[t.seat] = Math.max(t.until || 0,now) + interval(t.rate)
    c.auto = {best:!!best,updated:now,elapsed:0,served:0,food:0,tips:0,sold:{},due,reason:''}
    matchStock(f,c,now)
    return ''
  }
  function serveOrder(f,w,c,slot,row,side,now,best) {
    const t = c.tables[slot]
    const id = t.dish
    P.take(f,id,1,best)
    if (side) P.take(f,side.id,1,best)
    const bill = row.pay + (side?.pay || 0)
    const tier = rollTip(tipChance(row,row.gradeIndex,rating(f)))
    const tipPercent = tier?.percent || 0
    const tip = tipAmount(bill,tipPercent)
    const pay = bill + tip
    if (!f.fans) f.fans = {}
    add(f.fans,row.key,1)
    f.rep = Math.min(1000,(f.rep || 0)+row.gain)
    P.train(f,'trade',2)
    if (side?.counter) {
      // Use the serving time so overnight settlements land on the correct local date.
      const day = P.today(now)
      if (c.counterDay?.day !== day) c.counterDay = {day,bar:0,case:0,income:0}
      c.counterDay[side.counter]++
      c.counterDay.income += side.pay
      if (c.auto?.due.length) c.auto.counterIncome = (c.auto.counterIncome || 0) + side.pay
    }
    c.income += pay
    c.served++
    if (!positive(c.income) || !positive(c.served)) throw Error('Invalid cafe totals')
    w.balance += pay
    const next = choose(f,c,c.served+c.tables.length,t.seat,now,best)
    c.tables.splice(slot,1)
    if (t.legacy) next.lastLegacy = true
    c.tables.push({...next,until:now+rateOf(t.rate).seconds*1000,last:t.ticket,meal:id,bill,tipPercent})
    c.dish = c.tables[0].dish
    return {bill,tip,pay,tier,tipPercent}
  }
  // Resolve in chronological order, using the same prices, stock, tips and rewards as manual play.
  function settleAuto(w,now) {
    const f = w.farm, c = f?.cafe, a = c?.auto
    if (!a?.due.length) return false
    const first = Math.min(...a.due)
    if (now < first) return false
    const through = Math.min(now,a.updated + offlineLimit)
    matchStock(f,c,first)
    while (a.due.length) {
      const at = Math.min(...a.due)
      if (at > through) break
      const seat = a.due.indexOf(at)
      const slot = c.tables.findIndex(t=>t.seat === seat)
      const t = c.tables[slot]
      const row = quote(f,c,t,a.best,at)
      const side = row.sides[0]
      const {bill,tip} = serveOrder(f,w,c,slot,row,side,at,a.best)
      a.food += bill
      a.tips += tip
      a.served++
      add(a.sold,t.dish,1)
      if (side) add(a.sold,side.id,1)
      a.due[seat] = at + interval(c.rate || 'normal')
      f.traded = true
      matchStock(f,c,at)
    }
    if (a.due.length) {
      a.elapsed += through-a.updated
      a.updated = now
      // Discard time beyond the cap so reopening cannot settle the same absence twice.
      if (now > through) a.due = a.due.map(at=>at+(now-through))
    }
    if (!positive(++f.rev)) throw Error('Invalid farm revision')
    return true
  }
  function shiftDuration(a,now) {
    const elapsed = a ? a.elapsed + (a.due.length ? Math.max(0,now-a.updated) : 0) : 0
    const hours = Math.floor(elapsed/3600000)
    return (hours ? hours + '小时' : '') + Math.floor(elapsed/60000)%60 + '分'
  }
  function shiftView(f,c,now) {
    const a = c.auto
    const running = !!a?.due.length
    const selected = !!f.specials?.length
    const stock = menu(f).filter(r=>selected ? f.specials.includes(r.id) : f.bag[r.id] || c.keep?.[r.id])
      .map(r=>({id:r.id,name:r.label,count:f.bag[r.id] || 0,keep:c.keep?.[r.id] || 0,left:available(f,c,r.id)}))
    const sold = Object.entries(a?.sold || {}).map(([id,count])=>({id,name:byId(id).label,count}))
    return {running,selected,stock,canSell:stock.reduce((n,r)=>n+r.left,0),
      minutes:rateOf(c.rate || 'normal').minutes, best:a?.best, report:!!a, empty:a?.reason === 'empty',
      next:running ? Math.min(...a.due) : 0, served:a?.served || 0, sold, portions:sold.reduce((n,r)=>n+r.count,0),
      counterIncome:a?.counterIncome || 0, food:a?.food || 0, tips:a?.tips || 0, total:(a?.food || 0)+(a?.tips || 0),
      duration:shiftDuration(a,now) }
  }
  function cafeView(f,best,now=Date.now()) {
    const c = f.cafe || newCafe(), stars = rating(f), decor = f.decorLevel || 0
    const zones = seats(c)
    const shift = shiftView(f,c,now)
    if (shift.running) best = shift.best
    const tables = c.dish ? orders(f,c,now,best).map((t,slot)=>{
      const row = quote(f,c,t,best,now)
      row.sides = row.sides.map(d=>({...d,slot,dish:t.dish,ticket:t.ticket}))
      return {...row,slot}
    }) : []
    const waiting = tables.filter(t=>!t.eating)
    const first = waiting[0] || tables[0]
    const daily = c.counterDay?.day === P.today(now) ? c.counterDay : {}
    const stands = counterStock(f,c,true).map(({id,name,category,icon,count,stock})=>({
      id,name,category,icon,stock,autoCount:count,sold:daily[id] || 0,
    }))
    return { ...first, shift, stands, counterIncome:daily.income || 0, dish:c.dish, served:c.served, income:c.income, rug:c.rug, stars,
      starText:'★'.repeat(stars)+'☆'.repeat(5-stars), rep:f.rep || 0, goal:starGoals[stars] || 0,
      decor, next:decorations[decor] || {}, cloth:f.bag.cloth || 0, wool:f.bag.wool || 0,
      deluxe:has(c,'palace'), bar:has(c,'bar'), display:has(c,'case'), fine:has(c,'fine'),
      theme:has(c,'palace') ? '星夜宫殿' : decorations[decor-1]?.name || '木屋小馆',
      featured:f.specials?.length || 0, capacity:capacity(c), rates, pricing:rateOf(c.rate || 'normal'),
      facilities:facilities.map(x=>({...x,owned:has(c,x.id)})),
      tables:c.dish ? tables.sort((a,b)=>a.num-b.num) : zones.map((zone,i)=>({num:i+1,zone,sides:[]})),
      waiting:waiting.map(t=>t.num+'桌·'+t.label).join('　'), day:P.today(now) }
  }
  function recommendations(f,now,best,ticket) {
    const c = f.cafe
    if (!c?.dish) return []
    const t = orders(f,c,now,best).find(t=>t.ticket === ticket && active(t,now))
    if (!t) return []
    const list = menu(f), popularIds = popular(list,now)
    return list.map(r=>{
      const hot = !!f.specials?.includes(r.id) && popularIds.includes(r.id)
      const {likes,grade,count,pay,gain} = quote(f,c,{...t,dish:r.id,hot},best,now,true)
      return {id:r.id,label:r.label,likes,grade,count,pay,gain}
    }).sort((a,b)=>Number(!!b.count)-Number(!!a.count) || Number(b.likes)-Number(a.likes) || b.pay-a.pay)
  }
  function menuRows(f,now) {
    const list = menu(f), hot = popular(list,now), rate = rateOf(f.cafe?.rate || 'normal')
    return list.map(r=>({id:r.id,label:r.label,category:categories[r.category],price:priced(r.sell+5,rate),
      hot:hot.includes(r.id),selected:!!f.specials?.includes(r.id),count:f.bag[r.id] || 0}))
      .sort((a,b)=>Number(b.hot)-Number(a.hot) || b.count-a.count)
  }
  function runCafe(f,w,action,now) {
    const {op,id,best,slot=0,date,input} = action
    const c = f.cafe || newCafe()
    if (c.dish && !c.tables) c.tables = orders(f,c,now,best)
    if (c.auto?.due.length && !['stopAuto','closeCafe'].includes(op)) return '请先切回手动营业。'
    if (op === 'startAuto') {
      const error = startShift(f,c,now,best)
      if (error) return error
      action.note = '小狮子接手啦，离开后也会营业。'
    } else if (op === 'stopAuto') {
      if (!c.auto?.due.length) return '小狮子已经休息啦。'
      finishShift(c,now,'manual')
      action.note = '已切回手动营业，收入已到账。'
    } else if (op === 'reserve') {
      if (!menu(f).some(r=>r.id === id) || !Number.isInteger(action.qty) || action.qty < 0 || action.qty > 9999) return '保留数量无效。'
      if (!c.keep) c.keep = {}
      if (action.qty) c.keep[id] = action.qty
      else delete c.keep[id]
      action.note = byId(id).label + '自动营业保留 ' + action.qty + ' 份。'
    } else if (op === 'feature') {
      if (!menu(f).some(r=>r.id === id)) return '请先解锁这道菜。'
      const list = f.specials || []
      if (!list.includes(id) && list.length >= capacity(c)) return '菜单已满，先取消一道吧。'
      f.specials = list.includes(id) ? list.filter(d=>d !== id) : [...list,id]
      action.note = '招牌菜单已更新，新客生效。'
    } else if (op === 'pricing') {
      if (!rateOf(id)) return '请选择服务档位。'
      c.rate = id
      action.note = '新客使用' + rateOf(id).name + '，已点单的桌不变。'
    } else if (op === 'facility') {
      const next = facilities.find(x=>x.id === id)
      if (!next || has(c,id) || w.balance < next.price) return '请检查已建设施和余额。'
      w.balance -= next.price
      c.builds = [...(c.builds || []),id]
      if (next.seat && c.tables) c.tables.push(choose(f,c,c.served+c.tables.length+1,c.tables.length,now,best))
      action.note = next.name + '建好了！'
    } else if (op === 'decorate') {
      const next = decorations[f.decorLevel || 0]
      if (!next || next.stars > rating(f) || !(f.bag.cloth >= next.cloth) || w.balance < next.price) return '请检查餐厅星级、羊毛布和余额。'
      w.balance -= next.price
      P.take(f,'cloth',next.cloth)
      f.decorLevel = (f.decorLevel || 0)+1
      action.note = next.name + '布置好了，每桌额外 +1 口碑。'
    } else if (op === 'weave') {
      if (c.rug || !(f.bag.wool >= 3)) return '需要 3 份羊毛，只织一次。'
      P.take(f,'wool',3)
      c.rug = true
    } else if (op === 'openCafe') {
      if (c.dish) return '已经开门啦。'
      c.tables = orders(f,c,now,best)
      c.dish = c.tables[0].dish
    } else if (op === 'closeCafe') {
      if (!c.dish || id !== c.dish) return '餐厅状态已更新。'
      if (c.auto?.due.length) finishShift(c,now,'closed')
      c.dish = ''
    } else {
      const t = c.tables?.[slot]
      if (!c.dish || !t || !active(t,now) || (Number.isFinite(date) && date !== t.ticket)) return '请重新选择等菜的客人。'
      if (op === 'recommend' || op === 'swapDish') {
        const choices = menu(f)
        if (op === 'recommend' && !choices.some(r=>r.id === id)) return '请先解锁这道菜。'
        if (op === 'swapDish' && t.dish !== id) return '这桌已经换菜了。'
        t.dish = op === 'recommend' ? id : choices[(choices.findIndex(r=>r.id === id)+1) % choices.length].id
        t.hot = !!f.specials?.includes(t.dish) && popular(choices,now).includes(t.dish)
        action.note = '给 ' + (t.seat+1) + ' 桌推荐了' + byId(t.dish).label + '。'
      } else {
        if (t.dish !== id || !f.bag[id]) return '请检查点单和库存。'
        const row = quote(f,c,t,best,now)
        const side = row.sides.find(d=>d.id === input)
        if (input && !side) return '加点库存已变化。'
        const {bill,tip,pay,tier,tipPercent} = serveOrder(f,w,c,slot,row,side,now,best)
        const detail = tier ? '餐费 ' + bill + ' · ' + tier.name + ' ' + tipPercent + '%（+' + tip + '）' :
          '「' + (row.likes ? row.review : '谢谢招待～') + '」'
        action.note = row.name + ' ' + detail + ' 合计 +' + pay + ' 币 · 口碑 +' + row.gain
      }
      c.dish = c.tables[0].dish
    }
    // Guests eating at the time of a menu change haven't placed their next order yet.
    if (c.tables && (op === 'feature' || op === 'pricing')) {
      for (const t of c.tables) if (!c.dish || !active(t,now)) Object.assign(t,choose(f,c,t.ticket,t.seat,now,best))
      if (c.dish) c.dish = c.tables[0].dish
    }
    f.cafe = c
    return ''
  }
  return {restoreCafe,cafeView,menuRows,recommendations,runCafe,rating,settleAuto,matchStock,shiftDuration}
}
