// ---- timers

// Short timers born from a user's event (opening a menu etc.) go before other waiting jobs
let byUser = null
const runTimer = (id, x) => {
  if (x.rep) x.at = Math.max(x.at + x.ms, __now())
  else timers.delete(id)
  if (typeof x.f === 'function') safe(x.f, window, ...x.a)
  else safe(() => (0, eval)(String(x.f)))
}
const asUser = f => {
  const mine = (byUser = [])
  try {
    f()
  } finally {
    byUser = null
  }
  const t = __now()
  for (const id of mine) {
    const x = timers.get(id)
    if (x) runTimer(id, x)
    if (__now() - t > 12) break
  }
}
let seq = 1
const timers = new Map()
let frames = [],
  frameAt = 0,
  idle = []
const later = (f, ms, rep, a) => {
  const id = seq++
  ms = Math.max(+ms || 0, rep ? 10 : 0)
  timers.set(id, { f, at: __now() + ms, ms, rep, a })
  if (byUser && ms <= 10 && !rep) byUser.push(id)
  return id
}
window.setTimeout = (f, ms, ...a) => later(f, ms, false, a)
window.setInterval = (f, ms, ...a) => later(f, ms, true, a)
window.clearTimeout = window.clearInterval = id => {
  timers.delete(id)
}
window.setImmediate = (f, ...a) => later(f, 0, false, a)
window.clearImmediate = window.clearTimeout
window.requestAnimationFrame = f => {
  const id = seq++
  if (!frames.length) frameAt = Math.max(__now(), frameAt + 16)
  frames.push({ id, f })
  return id
}
window.cancelAnimationFrame = id => {
  frames = frames.filter(x => x.id !== id)
}
window.requestIdleCallback = f => later(() => f({ didTimeout: false, timeRemaining: () => 10 }), 1, false, [])
window.cancelIdleCallback = window.clearTimeout
const tick = () => {
  const t = __now(),
    due = [...timers].filter(x => x[1].at <= t).sort((a, b) => a[1].at - b[1].at)
  for (const [id, x] of due) {
    if (!timers.has(id)) continue
    runTimer(id, x)
    if (__now() - t > 6) break
  }
  if (frames.length && frameAt <= __now()) {
    const v = frames
    frames = []
    frameAt = __now()
    const s = __now() - now0
    for (const x of v) safe(x.f, window, s)
  }
}
const nextWake = () => {
  let n = Infinity
  for (const x of timers.values()) n = Math.min(n, x.at)
  if (frames.length) n = Math.min(n, frameAt)
  return n === Infinity ? -1 : Math.max(Math.ceil(n - __now()), 0)
}
