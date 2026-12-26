const { goods } = require('./market')
// Positions are the centre of each item, in percentages of the 750 × 540 room.
const outfits = [
  { id: 'plain', label: '原装' },
  { id: 'jam', label: '草莓裙' },
  { id: 'denim', label: '背带裤' },
  { id: 'sailor', label: '水手服' },
  { id: 'starlight', label: '星斗篷' },
]
const hats = [
  { id: 'none', label: '不戴' },
  { id: 'bow', label: '蝴蝶结' },
  { id: 'flower', label: '小雏菊' },
  { id: 'berry', label: '小草莓' },
  { id: 'crown', label: '皇冠' },
]
const backgrounds = [
  { id: 'room', label: '奶油小屋' },
  { id: 'garden', label: '薄荷花园' },
  { id: 'night', label: '星月阁' },
]
const pieces = [
  { id: 'sofa', label: '软沙发', size: 25, x: 13, y: 76 },
  { id: 'cot', label: '星星床', size: 25, x: 87, y: 76 },
  { id: 'lamp', label: '暖灯', size: 19, x: 10, y: 56 },
  { id: 'pot', label: '绿植', size: 16, x: 91, y: 59 },
  { id: 'nest', label: '猫窝', size: 21, x: 13, y: 79 },
  { id: 'books', label: '星星书', size: 16, x: 86, y: 81 },
  { id: 'cloud', label: '云挂饰', size: 17, x: 50, y: 33 },
]
const planter = { id: 'planter', label: '花盆', size: 17, x: 13, y: 47 }
const catalog = { outfit: outfits, accessory: hats, background: backgrounds }
const defaults = { outfit: 'plain', accessory: 'bow', background: 'room' }

function position(piece, x, y) {
  const half = piece.size / 2
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
  return {
    x: clamp(x, half, 100 - half),
    y: clamp(y, 18 + half / .72, 96 - half / .72),
  }
}

// Rebuild a clean copy so an edit cannot mutate the saved design or supply an asset path.
function design(source = {}) {
  const result = { ...defaults, layout: {} }
  for (const key of Object.keys(catalog)) {
    if (catalog[key].some(item => item.id === source[key]) || goods.some(g => g.type === key && g.id === source[key])) result[key] = source[key]
  }
  for (const piece of pieces.concat(planter, goods.filter(g => g.type === 'piece'))) {
    const point = source.layout && source.layout[piece.id]
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
      result.layout[piece.id] = position(piece, point.x, point.y)
    }
  }
  return result
}

function different(list, current) {
  const rest = list.filter(item => item.id !== current)
  return rest[Math.floor(Math.random() * rest.length)].id
}

module.exports = { planter, catalog, pieces, design, position, different }
