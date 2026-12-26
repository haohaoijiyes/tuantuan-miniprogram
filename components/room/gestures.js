// Coordinates and velocities use room widths and seconds, independent of screen DPI.
const clamp = (x, low, high) => Math.max(low, Math.min(high, x))
const gap = fingers => Math.hypot(fingers[0].clientX - fingers[1].clientX,
  fingers[0].clientY - fingers[1].clientY)

// The lion occupies 40% of the scene, with a 300 × 350 drawing.
function pose(x, y, angle = 0) {
  return 'transform:translate(' + (250*x).toFixed(2) + '%,' +
    (250*y*6/7).toFixed(2) + '%) rotate(' + Math.round(angle) + 'deg)'
}

function start(finger, width, now) {
  return { x0: finger.clientX, y0: finger.clientY, width, x: 0, y: 0,
    samples: [{ x: 0, y: 0, time: now }], mode: 'tap' }
}

function move(g, fingers, now) {
  if (fingers.length >= 2) {
    const distance = gap(fingers)
    if (g.mode !== 'pinch') g.initial = Math.max(12, distance)
    g.mode = 'pinch'
    const scale = clamp(distance / g.initial, .68, 1.35)
    return { pose: pose(g.x, g.y), squeeze: 'transform:scale(' + scale + ',' + (1.5 - scale/2) + ')' }
  }
  if (g.mode === 'pinch' || !fingers.length) return
  const x = (fingers[0].clientX - g.x0) / g.width
  const y = (fingers[0].clientY - g.y0) / g.width
  if (g.mode === 'tap' && Math.hypot(x, y) * g.width < 8) return
  g.mode = 'drag'
  g.x = clamp(x, -.48, .1)
  g.y = clamp(y, -.13, .10)
  // Retain the raw path even at the edge, so a flick to the right still works.
  g.samples.push({ x, y, time: now })
  while (g.samples.length > 2 && now - g.samples[0].time > 110) g.samples.shift()
  return { pose: pose(g.x, g.y, clamp(x * 45, -16, 14)) }
}

function release(g, now) {
  const first = g.samples[0]
  const last = g.samples[g.samples.length - 1]
  if (g.mode !== 'drag' || now - last.time > 100) return
  const seconds = Math.max(32, now - first.time) / 1000
  const vx = (last.x - first.x) / seconds
  const vy = (last.y - first.y) / seconds
  if (Math.hypot(vx, vy) < .85) return
  return { x: g.x, y: g.y, vx: clamp(vx, -4, 4), vy: clamp(vy, -4, 4) }
}

// Carry the fling in its original direction, then spring back above the rug.
// A soft rebound at the walls keeps the lion visible through the whole spin.
const duration = 480
function flight(ball, elapsed) {
  const t = elapsed / duration
  const remaining = 1 - t
  const momentum = elapsed / 1000 * remaining * remaining
  const arc = 4 * t * remaining
  let x = ball.x * remaining + ball.vx * momentum
  let y = ball.y * remaining + ball.vy * momentum - .12 * arc - .112 * t
  if (x > .1) x = .1 - (x - .1) * .7
  if (x < -.48) x = -.48 + (-.48 - x) * .7
  if (y > .1) y = .1 - (y - .1) * .7
  if (y < -.2) y = -.2 + (-.2 - y) * .5
  // Finish near 0 degrees so the landing transition doesn't unwind a full turn.
  const angle = 360 * (1 - remaining * remaining)
  return pose(x, y, Math.sign(ball.vx || 1) * (angle > 180 ? angle - 360 : angle))
}

module.exports = { start, move, release, flight, duration }
