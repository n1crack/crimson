// ---- visibility and size observers

const inter = new Set(),
  sizes = new Set()
class IntersectionObserver {
  constructor(f, o = {}) {
    this._f = f
    this.root = o.root || null
    this.rootMargin = o.rootMargin || '0px'
    this.thresholds = [].concat(o.threshold === undefined ? 0 : o.threshold)
    const m = this.rootMargin.split(/\s+/).map(x => (/%$/.test(x) ? (parseFloat(x) * vh) / 100 : parseFloat(x) || 0))
    hide(this, '_m', [
      m[0],
      m[1] !== undefined ? m[1] : m[0],
      m[2] !== undefined ? m[2] : m[0],
      m[3] !== undefined ? m[3] : m[1] !== undefined ? m[1] : m[0],
    ])
    hide(this, '_t', new Map())
  }
  observe(e) {
    wantRects = true
    if (!this._t.has(e)) this._t.set(e, -1)
    inter.add(this)
    pending = true
  }
  unobserve(e) {
    this._t.delete(e)
  }
  disconnect() {
    this._t.clear()
    inter.delete(this)
  }
  takeRecords() {
    return []
  }
  _run() {
    const res = [],
      m = this._m
    for (const [e, was] of this._t) {
      if (!e._live || e._n >= known) continue
      const r = e.getBoundingClientRect(),
        vis = shown(e),
        x0 = Math.max(r.left, -m[3]),
        y0 = Math.max(r.top, -m[0]),
        x1 = Math.min(r.right, vw + m[1]),
        y1 = Math.min(r.bottom, vh + m[2]),
        on = vis && x1 >= x0 && y1 >= y0,
        a = r.width * r.height,
        q = on ? (a ? (Math.max(x1 - x0, 0) * Math.max(y1 - y0, 0)) / a : 1) : 0
      let lv = on ? 0 : -1
      if (on) for (const t of this.thresholds) if (q >= t) lv++
      if (lv === was - 1 && was > 0) continue
      if (was === 0 && lv === -1) {
        this._t.set(e, 0)
        continue
      }
      if (lv + 1 === was) continue
      this._t.set(e, lv + 1)
      res.push({
        target: e,
        isIntersecting: lv > 0 || (on && this.thresholds.some(t => q >= t)),
        intersectionRatio: q,
        boundingClientRect: r,
        intersectionRect: on ? new DOMRect(x0, y0, x1 - x0, y1 - y0) : new DOMRect(),
        rootBounds: new DOMRect(0, 0, vw, vh),
        time: __now() - now0,
      })
    }
    if (res.length) safe(this._f, this, res, this)
  }
}
class ResizeObserver {
  constructor(f) {
    hide(this, '_f', f)
    hide(this, '_t', new Map())
  }
  observe(e) {
    wantRects = true
    this._t.set(e, '')
    sizes.add(this)
    pending = true
  }
  unobserve(e) {
    this._t.delete(e)
  }
  disconnect() {
    this._t.clear()
    sizes.delete(this)
  }
  _run() {
    const res = []
    for (const [e, was] of this._t) {
      if (!e._live || e._n >= known) continue
      const r = e._r(),
        k = r[2] + 'x' + r[3]
      if (k === was) continue
      this._t.set(e, k)
      const b = [{ inlineSize: r[2], blockSize: r[3] }]
      res.push({
        target: e,
        contentRect: new DOMRect(0, 0, r[2], r[3]),
        borderBoxSize: b,
        contentBoxSize: b,
        devicePixelContentBoxSize: b,
      })
    }
    if (res.length) safe(this._f, this, res, this)
  }
}
let pending = false
const look = () => {
  if (known) {
    for (const o of [...inter]) o._run()
    for (const o of [...sizes]) o._run()
  }
}
Object.assign(window, {
  IntersectionObserver,
  IntersectionObserverEntry: class {
    get isIntersecting() {
      return false
    }
    get intersectionRatio() {
      return 0
    }
  },
  ResizeObserver,
  PerformanceObserver: class {
    observe() {}
    disconnect() {}
    static get supportedEntryTypes() {
      return []
    }
  },
})

// ---- window

const POS = ['static', 'relative', 'absolute', 'fixed', 'sticky'],
  OVER = ['visible', 'hidden', 'auto']
const px = v => Math.round(v * 1000) / 1000 + 'px'
const INIT = {
  'visibility': 'visible',
  'opacity': '1',
  'color': 'rgb(0, 0, 0)',
  'background-color': 'rgba(0, 0, 0, 0)',
  'background-image': 'none',
  'transform': 'none',
  'transition': 'all 0s ease 0s',
  'transition-duration': '0s',
  'transition-delay': '0s',
  'transition-property': 'all',
  'animation-name': 'none',
  'animation-duration': '0s',
  'animation-delay': '0s',
  'float': 'none',
  'clear': 'none',
  'box-sizing': 'border-box',
  'z-index': 'auto',
  'direction': 'ltr',
  'text-align': 'start',
  'content': 'normal',
  'cursor': 'auto',
  'pointer-events': 'auto',
  'flex-direction': 'row',
  'max-height': 'none',
  'max-width': 'none',
  'min-height': '0px',
  'min-width': '0px',
  'font-weight': '400',
  'font-family': 'Arial',
  'white-space': 'normal',
}
const computed = (e, k) => {
  if (!e._live) return ''
  if (k === 'width' || k === 'height') missed(e)
  const i = e._n,
    ok = i >= 0 && i < known,
    own = e._st || (e._a.has('style') ? (hide(e, '_st', styleIn(e)), e._st) : null)
  wantRects = true
  if (k === 'display') return displayOf(e)
  if (k.startsWith('--')) {
    for (let p = e; p && p.nodeType === 1; p = p._p) {
      const s = p._st || (p._a.has('style') && styleIn(p))
      if (s && s.has(k)) return s.get(k)
    }
    return ''
  }
  const o = own && own.get(k)
  if (o && !/%|auto|calc|var|em|vh|vw/.test(o)) return o.replace(/\s*!important/, '')
  if (ok) {
    if (k === 'width' || k === 'height') {
      if (displayOf(e) === 'none' || displayOf(e) === 'inline') return 'auto'
      return px(rect(i, k === 'width' ? 2 : 3))
    }
    const m = /^(margin|padding|border)-(top|right|bottom|left)(-width)?$/.exec(k)
    if (m)
      return px(rect(i, { margin: 8, padding: 12, border: 16 }[m[1]] + { top: 0, right: 1, bottom: 2, left: 3 }[m[2]]))
    if (k === 'margin' || k === 'padding') {
      const b = k === 'margin' ? 8 : 12
      return [0, 1, 2, 3].map(x => px(rect(i, b + x))).join(' ')
    }
    if (k === 'font-size') return px(rect(i, 5))
    if (k === 'opacity') return String(Math.round(rect(i, 7) * 1000) / 1000)
    if (k === 'position') return POS[rect(i, 6)] || 'static'
    if (k === 'z-index') return rect(i, 20) ? String(rect(i, 20)) : 'auto'
    if (k.startsWith('overflow')) return OVER[rect(i, 21)] || 'visible'
    if (k === 'line-height') return rect(i, 23) ? px(rect(i, 23)) : 'normal'
    if (k === 'top' || k === 'left') return rect(i, 6) ? px(k === 'top' ? e.offsetTop : e.offsetLeft) : 'auto'
  }
  return INIT[k] !== undefined ? INIT[k] : o || ''
}
const getComputedStyle = (e, ps) =>
  new Proxy(
    {},
    {
      get(t, k) {
        if (typeof k === 'symbol') return undefined
        if (k === 'getPropertyValue') return x => (ps ? (x === 'content' ? 'none' : '') : computed(e, dash(x)))
        if (k === 'length') return 0
        if (k === 'getPropertyPriority') return () => ''
        if (ps) return k === 'content' ? 'none' : ''
        return vendor.test(k) ? undefined : computed(e, dash(k))
      },
      has: () => true,
    },
  )
const media = q => {
  q = lower(q).trim()
  return q.split(',').some(p => {
    let neg = false
    p = p.trim()
    if (p.startsWith('not ')) {
      neg = true
      p = p.slice(4)
    }
    const ok = p.split(/\s+and\s+/).every(c => {
      c = c.replace(/^only\s+/, '').trim()
      if (!c || c === 'all' || c === 'screen') return true
      if (c === 'print' || c === 'speech') return false
      const m = /^\(\s*(min-|max-)?([\w-]+)\s*(?::\s*([^)]+))?\)$/.exec(c)
      if (!m) {
        const r = /^\(\s*width\s*([<>]=?)\s*([\d.]+)px\s*\)$/.exec(c)
        return r ? (r[1][0] === '<' ? vw <= +r[2] : vw >= +r[2]) : false
      }
      const v = m[3] && (/r?em/.test(m[3]) ? parseFloat(m[3]) * 16 : parseFloat(m[3])),
        cur = { 'width': vw, 'height': vh, 'device-width': vw, 'device-height': vh, 'resolution': 1 }[m[2]]
      if (cur !== undefined) return m[1] === 'min-' ? cur >= v : m[1] === 'max-' ? cur <= v : cur === v
      const w = (m[3] || '').trim()
      return (
        {
          'orientation': w === (vw >= vh ? 'landscape' : 'portrait'),
          'hover': w === 'hover' || !w,
          'any-hover': w === 'hover',
          'pointer': w === 'fine' || !w,
          'any-pointer': w === 'fine',
          'prefers-color-scheme': w === 'light',
          'prefers-reduced-motion': w === 'no-preference',
          'display-mode': w === 'browser',
        }[m[2]] || false
      )
    })
    return neg ? !ok : ok
  })
}
const queries = new Set()
window.matchMedia = q => {
  const m = new EventTarget()
  m.media = q
  Object.defineProperty(m, 'matches', { get: () => media(q) })
  m.addListener = f => {
    m.addEventListener('change', f)
  }
  m.removeListener = f => m.removeEventListener('change', f)
  m.onchange = null
  hide(m, '_was', media(q))
  queries.add(m)
  return m
}
class Window extends EventTarget {}
handlers(Window.prototype)
delete Window.prototype.onreadystatechange
Object.setPrototypeOf(window, Window.prototype)
window.Window = Window
hide(window, '_l', new Map())
const get = (k, f) =>
  Object.defineProperty(window, k, {
    get: f,
    set(v) {
      Object.defineProperty(window, k, { value: v, writable: true, configurable: true })
    },
    configurable: true,
    enumerable: true,
  })
get('innerWidth', () => vw)
get('innerHeight', () => vh)
get('outerWidth', () => vw)
get('outerHeight', () => vh)
get('scrollY', () => scrollY_)
get('pageYOffset', () => scrollY_)
get('scrollX', () => 0)
get('pageXOffset', () => 0)
window.visualViewport = Object.assign(new EventTarget(), {
  offsetLeft: 0,
  offsetTop: 0,
  pageLeft: 0,
  scale: 1,
  onresize: null,
  onscroll: null,
})
Object.defineProperties(window.visualViewport, {
  width: { get: () => vw, enumerable: true },
  height: { get: () => vh, enumerable: true },
  pageTop: { get: () => scrollY_, enumerable: true },
})
Object.assign(window, {
  window,
  self: window,
  top: window,
  parent: window,
  frames: window,
  length: 0,
  name: '',
  closed: false,
  opener: null,
  frameElement: null,
  devicePixelRatio: 1,
  screenX: 0,
  screenY: 0,
  isSecureContext: true,
  origin: '',
  status: '',
  getComputedStyle,
  screen: {
    get width() {
      return vw
    },
    get height() {
      return vh
    },
    get availWidth() {
      return vw
    },
    get availHeight() {
      return vh
    },
    colorDepth: 24,
    pixelDepth: 24,
    orientation: { type: 'landscape-primary', angle: 0, addEventListener() {} },
  },
  navigator: {
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Crimson/0.1',
    appVersion: '5.0 (X11)',
    appName: 'Netscape',
    product: 'Gecko',
    vendor: '',
    platform: 'Linux x86_64',
    language: 'en-US',
    languages: ['en-US', 'en'],
    onLine: true,
    cookieEnabled: true,
    hardwareConcurrency: 4,
    maxTouchPoints: 0,
    doNotTrack: null,
    plugins: [],
    mimeTypes: [],
    webdriver: false,
    javaEnabled: () => false,
    sendBeacon: () => true,
    vibrate: () => false,
    clipboard: {
      writeText(t) {
        op('CB', t)
        return Promise.resolve()
      },
      readText: () => Promise.reject(new DOMException('Not allowed', 'NotAllowedError')),
    },
    permissions: { query: () => Promise.resolve({ state: 'denied', addEventListener() {} }) },
  },
  performance: {
    now: () => __now() - now0,
    get timeOrigin() {
      return date0
    },
    mark() {},
    measure() {},
    clearMarks() {},
    clearMeasures() {},
    getEntries: () => [],
    getEntriesByType: () => [],
    getEntriesByName: () => [],
    setResourceTimingBufferSize() {},
    get timing() {
      return { navigationStart: date0, domLoading: date0, domInteractive: date0, loadEventEnd: date0 }
    },
    navigation: { type: 0 },
  },
  crypto: {
    getRandomValues(a) {
      if (!ArrayBuffer.isView(a) || a.byteLength > 65536)
        throw new DOMException('Invalid array for getRandomValues.', 'QuotaExceededError')
      sysRandom(a.buffer, a.byteOffset, a.byteLength)
      return a
    },
    randomUUID() {
      const b = new Uint8Array(16)
      sysRandom(b.buffer, 0, 16)
      b[6] = (b[6] & 15) | 64
      b[8] = (b[8] & 63) | 128
      const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('')
      return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20)
    },
  },
  CSS: {
    supports: () => true,
    escape: s =>
      String(s)
        .replace(/([^\w\u0080-\uffff-])/g, '\\$1')
        .replace(/^(-?)(\d)/, (m, a, d) => a + '\\3' + d + ' '),
  },
  scrollTo(x, y) {
    if (x && typeof x === 'object') y = x.top
    if (y !== undefined && isFinite(y)) {
      scrollY_ = Math.max(+y, 0)
      op('S', scrollY_)
    }
  },
  scrollBy(x, y) {
    if (x && typeof x === 'object') y = x.top
    window.scrollTo(0, scrollY_ + (+y || 0))
  },
  alert(m = '') {
    say(1, ['alert:', m])
    op('M', String(m))
    if (tap) tap.ask('alert', String(m), '')
  },
  confirm(m = '') {
    say(1, ['confirm:', m])
    if (tap) tap.ask('confirm', String(m), '')
    return false
  },
  prompt(m = '', v = '') {
    say(1, ['prompt:', m])
    if (tap) tap.ask('prompt', String(m), String(v))
    return null
  },
  print() {},
  focus() {},
  blur() {},
  close() {},
  stop() {},
  moveTo() {},
  resizeTo() {},
  find: () => false,
  getSelection: () => selection,
  open(u) {
    if (u) op('W', resolve(u))
    return null
  },
  postMessage(d) {
    setTimeout(() => fire(window, new MessageEvent('message', { data: d, origin: here.origin, source: window })), 0)
  },
  queueMicrotask:
    window.queueMicrotask ||
    (f => {
      Promise.resolve().then(f)
    }),
  structuredClone: v => {
    const seen = new Map(),
      c = x => {
        if (x === null || typeof x !== 'object') return x
        if (seen.has(x)) return seen.get(x)
        if (x instanceof Date) return new Date(x)
        let r
        if (x instanceof Map) {
          r = new Map()
          seen.set(x, r)
          x.forEach((v, k) => r.set(c(k), c(v)))
          return r
        }
        if (x instanceof Set) {
          r = new Set()
          seen.set(x, r)
          x.forEach(v => r.add(c(v)))
          return r
        }
        if (ArrayBuffer.isView(x)) return x.slice()
        r = Array.isArray(x) ? [] : {}
        seen.set(x, r)
        for (const k of Object.keys(x)) r[k] = c(x[k])
        return r
      }
    return c(v)
  },
})
window.scroll = window.scrollTo
window.origin = 'null'
window.clientInformation = window.navigator
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
window.btoa = s => {
  s = String(s)
  let o = ''
  for (let i = 0; i < s.length; i += 3) {
    const a = s.charCodeAt(i),
      b = s.charCodeAt(i + 1),
      c = s.charCodeAt(i + 2)
    if (a > 255 || b > 255 || c > 255)
      throw new DOMException('The string contains characters outside of the Latin1 range.', 'InvalidCharacterError')
    const n = (a << 16) | ((b || 0) << 8) | (c || 0)
    o +=
      B64[n >> 18] +
      B64[(n >> 12) & 63] +
      (i + 1 < s.length ? B64[(n >> 6) & 63] : '=') +
      (i + 2 < s.length ? B64[n & 63] : '=')
  }
  return o
}
window.atob = s => {
  s = String(s).replace(/[\s=]/g, '')
  let o = '',
    n = 0,
    b = 0
  for (const c of s) {
    const v = B64.indexOf(c)
    if (v < 0) throw new DOMException('The string to be decoded is not correctly encoded.', 'InvalidCharacterError')
    n = (n << 6) | v
    b += 6
    if (b >= 8) {
      b -= 8
      o += String.fromCharCode((n >> b) & 255)
    }
  }
  return o
}
window.TextEncoder = class TextEncoder {
  get encoding() {
    return 'utf-8'
  }
  encode(s = '') {
    const u = unescape(
        encodeURIComponent(
          String(s).replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd'),
        ),
      ),
      a = new Uint8Array(u.length)
    for (let i = 0; i < u.length; i++) a[i] = u.charCodeAt(i)
    return a
  }
}
window.TextDecoder = class TextDecoder {
  get encoding() {
    return 'utf-8'
  }
  decode(b) {
    if (!b) return ''
    const a = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength)
    let s = ''
    for (let i = 0; i < a.length; i += 4096) s += String.fromCharCode.apply(null, a.subarray(i, i + 4096))
    try {
      return decodeURIComponent(escape(s))
    } catch (e) {
      return s
    }
  }
}
window.MessageChannel = class {
  constructor() {
    const mk = () => ({
        onmessage: null,
        start() {},
        close() {},
        addEventListener(t, f) {
          this.onmessage = f
        },
      }),
      a = mk(),
      b = mk(),
      w = (x, y) => {
        x.postMessage = d =>
          setTimeout(() => {
            if (y.onmessage) safe(y.onmessage, y, { data: d })
          }, 0)
      }
    w(a, b)
    w(b, a)
    this.port1 = a
    this.port2 = b
  }
}
window.BroadcastChannel = class extends EventTarget {
  postMessage() {}
  close() {}
}
// Intl: missing in the engine; the commonly used part
const group = (n, o = {}, loc = 'en-US') => {
  const tr = /^(tr|de|es|it|nl)/.test(Array.isArray(loc) ? loc[0] : loc || 'en')
  if (!isFinite(n)) return String(n)
  let lo = o.minimumFractionDigits,
    hi = o.maximumFractionDigits
  if (o.style === 'currency') {
    if (lo === undefined) lo = hi !== undefined ? Math.min(2, hi) : 2
    if (hi === undefined) hi = Math.max(2, lo)
  }
  if (lo === undefined) lo = 0
  if (hi === undefined) hi = Math.max(3, lo)
  if (o.style === 'percent') {
    n *= 100
    if (o.maximumFractionDigits === undefined) hi = lo
  }
  let s = Math.abs(n).toFixed(hi)
  let [a, b = ''] = s.split('.')
  while (b.length > lo && b.endsWith('0')) b = b.slice(0, -1)
  if (o.useGrouping !== false) a = a.replace(/\B(?=(\d{3})+$)/g, tr ? '.' : ',')
  s = (n < 0 ? '-' : '') + a + (b ? (tr ? ',' : '.') + b : '')
  if (o.style === 'percent') s = tr ? '%' + s : s + '%'
  if (o.style === 'currency') {
    const c = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' }[o.currency] || o.currency
    s = o.currencyDisplay === 'code' ? o.currency + ' ' + s : c + s
  }
  return s
}
const NAMES = {
    en: [
      'January February March April May June July August September October November December'.split(' '),
      'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' '),
    ],
    tr: [
      'Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık'.split(' '),
      'Pazar Pazartesi Salı Çarşamba Perşembe Cuma Cumartesi'.split(' '),
    ],
  },
  two = n => String(n).padStart(2, '0')
const tagOf = l => String((Array.isArray(l) ? l[0] : l) || 'en-US'),
  zoneOf = () => {
    const m = -new Date().getTimezoneOffset()
    return !m ? 'UTC' : m % 60 ? '' : 'Etc/GMT' + (m > 0 ? '-' : '+') + Math.abs(m) / 60
  }
const dateStr = (d, o = {}, l) => {
  d = new Date(d)
  if (isNaN(d)) return 'Invalid Date'
  const tag = tagOf(l),
    tr = /^tr/.test(tag),
    us = tag === 'en' || tag === 'en-US',
    [months, days] = tr ? NAMES.tr : NAMES.en,
    p = [],
    full = o.dateStyle && o.dateStyle !== 'short'
  if (o.dateStyle)
    o = {
      ...o,
      day: 1,
      year: 1,
      month: o.dateStyle === 'short' ? 'numeric' : o.dateStyle === 'medium' ? 'short' : 'long',
    }
  const time = o.hour || o.minute || o.timeStyle,
    named = o.month === 'long' || o.month === 'short',
    day = o.weekday && (o.weekday === 'long' ? days[d.getDay()] : days[d.getDay()].slice(0, 3))
  if (named) {
    const m = o.month === 'long' ? months[d.getMonth()] : months[d.getMonth()].slice(0, 3),
      n = o.day && d.getDate(),
      y = o.year && d.getFullYear()
    p.push(
      us ? [m, n].filter(Boolean).join(' ') + (y ? (n ? ', ' : ' ') + y : '') : [n, m, y].filter(Boolean).join(' '),
    )
  } else if (o.day || o.month || o.year || (!time && !day)) {
    const all = !o.day && !o.month && !o.year,
      f = (k, x) => (all || o[k]) && (us && o[k] !== '2-digit' ? x : two(x)),
      D = f('day', d.getDate()),
      M = f('month', d.getMonth() + 1),
      Y = (all || o.year) && d.getFullYear()
    p.push((us ? [M, D, Y] : [D, M, Y]).filter(Boolean).join(tr ? '.' : '/'))
  }
  if (day) tr ? p.push(day) : p.unshift(day)
  let s = p.join(tr ? ' ' : ', ')
  if (time) {
    const h = d.getHours(),
      half = o.hour12 !== undefined ? o.hour12 : us,
      sec = o.second || o.timeStyle === 'medium' || o.timeStyle === 'long'
    s +=
      (s ? (tr ? ' ' : full ? ' at ' : ', ') : '') +
      (half ? h % 12 || 12 : two(h)) +
      ':' +
      two(d.getMinutes()) +
      (sec ? ':' + two(d.getSeconds()) : '') +
      (half ? (h < 12 ? ' AM' : ' PM') : '')
  }
  return s
}
window.Intl = {
  NumberFormat: function (l, o) {
    return {
      format: n => group(+n, o, l),
      formatToParts: n => [{ type: 'literal', value: group(+n, o, l) }],
      resolvedOptions: () => ({ locale: tagOf(l), ...o }),
    }
  },
  DateTimeFormat: function (l, o) {
    return {
      format: d => dateStr(d === undefined ? new Date() : d, o, l),
      formatToParts: d => [{ type: 'literal', value: dateStr(d, o, l) }],
      resolvedOptions: () => ({ locale: tagOf(l), timeZone: zoneOf(), calendar: 'gregory' }),
    }
  },
  Collator: function () {
    return { compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0) }
  },
  PluralRules: function () {
    return { select: n => (n === 1 ? 'one' : 'other') }
  },
  RelativeTimeFormat: function () {
    return { format: (n, u) => n + ' ' + u }
  },
  ListFormat: function () {
    return { format: a => [...a].join(', ') }
  },
  getCanonicalLocales: l => [].concat(l || []),
}
for (const k of ['NumberFormat', 'DateTimeFormat', 'Collator', 'PluralRules'])
  window.Intl[k].supportedLocalesOf = l => [].concat(l)
hide(Number.prototype, 'toLocaleString', function (l, o) {
  return group(+this, o, l)
})
hide(Date.prototype, 'toLocaleDateString', function (l, o) {
  return dateStr(this, o, l)
})
hide(Date.prototype, 'toLocaleTimeString', function (l, o) {
  return dateStr(this, { hour: 1, second: !(o && o.minute && !o.second), ...o }, l)
})
hide(Date.prototype, 'toLocaleString', function (l, o) {
  return dateStr(this, o || { day: 1, month: 'numeric', year: 1, hour: 1, second: 1 }, l)
})
hide(String.prototype, 'toLocaleUpperCase', function (l) {
  return /^tr/.test(l || '') ? this.replace(/i/g, 'İ').toUpperCase() : this.toUpperCase()
})
hide(String.prototype, 'toLocaleLowerCase', function (l) {
  return /^tr/.test(l || '') ? this.replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase() : this.toLowerCase()
})
