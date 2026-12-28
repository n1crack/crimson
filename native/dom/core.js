// The DOM Crimson offers to page scripts. The tree lives here; changes go to Blood through flush().
// Record separator \x1e, field separator \x1f.
// The files in this folder are one script: crimson_js.c joins them, in the order listed there, inside one function.
'use strict'
const RS = '\x1e',
  US = '\x1f',
  rect = __rect,
  STRIDE = 24,
  sysRandom = __random,
  kit = __kit,
  { hide, below: gather, order, inside, drain } = kit
delete globalThis.__random
delete globalThis.__kit
/* The engine is warmed up beforehand: the clock is set when the page starts (init) */
let now0 = __now(),
  date0 = Date.now()
const N = [] // Blood node number -> node
// Sites (jQuery etc.) recognize built-in functions by their source text; those in this file must look built in
{
  const old = Function.prototype.toString,
    file = Object.getOwnPropertyDescriptor(Function.prototype, 'fileName').get
  const f = {
    toString() {
      let n
      try {
        n = file.call(this)
      } catch (e) {}
      return n === 'crimson:dom.js' ? 'function ' + (this.name || '') + '() { [native code] }' : old.call(this)
    },
  }.toString
  Object.defineProperty(Function.prototype, 'toString', { value: f, writable: true, configurable: true })
}
// Elements whose height was read as 0 before layout: once laid out, 'resize' has them measured again
let laid = 0,
  blind = new Set(),
  blindN = 0,
  blindAt = 0
const missed = e => {
  if (version !== laid && blind.size < 200 && e._live && (e._n >= known || !rect(e._n, 2))) blind.add(e)
}
let out = [],
  dirty = [],
  version = 1,
  tree = 1,
  known = 0,
  wantRects = false
let vw = 1000,
  vh = 700,
  scrollY_ = 0,
  hovered = null,
  focused = null,
  prevented = false
let running = null // document.currentScript
const tidy = x => {
  x = String(x)
  return x.includes(RS) || x.includes(US) ? x.replace(/[\x1e\x1f]/g, ' ') : x
}
const op = (...a) => out.push(a.map(tidy).join(US))
const keep = (o, k, v) => {
  if (o[k] === undefined) hide(o, k, v)
  else o[k] = v
} // hidden cache field
const lower = s => String(s).toLowerCase()
const dash = s =>
  s.startsWith('--')
    ? s
    : s === 'cssFloat'
      ? 'float'
      : s.replace(/[A-Z]/g, c => '-' + c.toLowerCase()).replace(/^(webkit|moz|ms|o)-/, '-$1-')

// ---- errors, console

const show = (v, deep) => {
  if (typeof v === 'string') return deep ? JSON.stringify(v) : v
  if (typeof v === 'function') return 'ƒ ' + (v.name || '') + '()'
  if (v === null || typeof v !== 'object') return typeof v === 'bigint' ? v + 'n' : String(v)
  if (v instanceof Error) return String(v) + (v.stack ? ' ' + String(v.stack).split('\n')[0].trim() : '')
  if (v instanceof Node)
    return v.nodeType === 1
      ? '<' +
          v.localName +
          (v.id ? ' id="' + v.id + '"' : '') +
          (v.className ? ' class="' + v.className + '"' : '') +
          '>'
      : v.nodeType === 3
        ? '#text ' + JSON.stringify(v.data.slice(0, 60))
        : v.nodeName
  if (deep > 2) return Array.isArray(v) ? '[…]' : '{…}'
  const d = (deep || 0) + 1
  if (Array.isArray(v))
    return (
      '(' +
      v.length +
      ') [' +
      v
        .slice(0, 20)
        .map(x => show(x, d))
        .join(', ') +
      (v.length > 20 ? ', …' : '') +
      ']'
    )
  if (v instanceof Map || v instanceof Set) return v.constructor.name + '(' + v.size + ')'
  let k = []
  try {
    k = Object.keys(v)
  } catch (e) {
    return '[nesne]'
  }
  const n = v.constructor && v.constructor.name
  return (
    (n && n !== 'Object' ? n + ' ' : '') +
    '{' +
    k
      .slice(0, 12)
      .map(x => {
        try {
          return x + ': ' + show(v[x], d)
        } catch (e) {
          return x + ': ?'
        }
      })
      .join(', ') +
    (k.length > 12 ? ', …' : '') +
    '}'
  )
}
const say = (lv, a) => {
  if (typeof a[0] === 'string' && /%[sdifoOc]/.test(a[0])) {
    let i = 1
    a = [
      a[0].replace(/%([sdifoOc%])/g, (m, c) =>
        c === '%' ? '%' : c === 'c' ? (i++, '') : i < a.length ? show(a[i++]) : m,
      ),
      ...a.slice(i),
    ]
  }
  op(
    'C',
    lv,
    a
      .map(x => show(x))
      .join(' ')
      .replace(/\s+/g, ' ')
      .slice(0, 2000),
  )
}
let tap = null // remote inspection (inspect.js), if a client is connected
const con = {}
for (const [k, l] of [
  ['log', 0],
  ['info', 0],
  ['debug', 0],
  ['warn', 1],
  ['error', 2],
  ['dir', 0],
  ['table', 0],
  ['trace', 0],
])
  con[k] = (...a) => say(l, a)
for (const k of [
  'group',
  'groupCollapsed',
  'groupEnd',
  'time',
  'timeEnd',
  'timeLog',
  'count',
  'clear',
  'profile',
  'profileEnd',
])
  con[k] = () => {}
con.assert = (c, ...a) => {
  if (!c) say(2, ['Assertion failed:', ...a])
}
window.console = con
const report = e => {
  const m = e instanceof Error ? show(e) : 'Uncaught ' + show(e)
  let stop = false
  try {
    const ev = new ErrorEvent('error', { message: String(e), error: e, cancelable: true })
    if (typeof window.onerror === 'function') stop = window.onerror(String(e), location.href, 0, 0, e) === true
    fire(window, ev)
    stop = stop || ev.defaultPrevented
  } catch (x) {}
  if (!stop) {
    say(2, [m])
    if (tap) tap.fail(e)
  }
}
const safe = (f, t, ...a) => {
  try {
    return f.apply(t, a)
  } catch (e) {
    if (e && e.message === 'interrupted') throw e
    report(e)
  }
}
const unhandled = new Map()
hide(window, '__rejected', (p, r, handled) => {
  if (handled) unhandled.delete(p)
  else unhandled.set(p, r)
})
