// ---- attributes, class, style

const classes = e => {
  const v = e._a.get('class') || ''
  if (e._cs !== v) {
    hide(e, '_cs', v)
    hide(e, '_cl', v ? new Set(v.split(/\s+/).filter(Boolean)) : new Set())
  }
  return e._cl
}
const hasClass = (e, c) => e._a.has('class') && classes(e).has(c)
class DOMTokenList {
  constructor(e, k) {
    hide(this, '_e', e)
    hide(this, '_n', k)
  }
  get _s() {
    return new Set((attr(this._e, this._n) || '').split(/\s+/).filter(Boolean))
  }
  _w(s) {
    this._e.setAttribute(this._n, [...s].join(' '))
  }
  get length() {
    return this._s.size
  }
  get value() {
    return attr(this._e, this._n) || ''
  }
  set value(v) {
    this._e.setAttribute(this._n, v)
  }
  item(i) {
    return [...this._s][i] || null
  }
  contains(c) {
    return this._n === 'class' ? hasClass(this._e, String(c)) : this._s.has(String(c))
  }
  add(...a) {
    const s = this._s,
      n = s.size
    for (const c of a) for (const x of String(c).split(/\s+/)) if (x) s.add(x)
    if (s.size !== n) this._w(s)
  }
  remove(...a) {
    const s = this._s,
      n = s.size
    for (const c of a) s.delete(String(c))
    if (s.size !== n) this._w(s)
  }
  toggle(c, f) {
    const h = this.contains(c)
    if (f === undefined ? h : !f) {
      if (h) this.remove(c)
      return false
    }
    if (!h) this.add(c)
    return true
  }
  replace(a, b) {
    const s = [...this._s],
      i = s.indexOf(a)
    if (i < 0) return false
    s[i] = b
    this._w(new Set(s))
    return true
  }
  supports() {
    return true
  }
  forEach(f, t) {
    ;[...this._s].forEach((x, i) => f.call(t, x, i, this))
  }
  keys() {
    return [...this._s].keys()
  }
  values() {
    return this._s.values()
  }
  entries() {
    return [...this._s].entries()
  }
  [Symbol.iterator]() {
    return this._s.values()
  }
  toString() {
    return this.value
  }
}
window.DOMTokenList = DOMTokenList
const attr = (e, k) => {
  if (k === 'style' && e._sd) styleOut(e)
  const v = e._a.get(k)
  return v === undefined ? null : v
}
const styleOut = e => {
  e._sd = false
  let s = ''
  for (const [k, v] of e._st) s += (s ? ' ' : '') + k + ': ' + v + ';'
  if (s || e._a.has('style')) e._a.set('style', s)
}
const styleIn = e => {
  const m = new Map(),
    v = e._a.get('style') || ''
  for (const d of v.split(/;(?![^(]*\))/)) {
    const i = d.indexOf(':')
    if (i > 0) {
      const k = d.slice(0, i).trim()
      m.set(k.startsWith('--') ? k : k.toLowerCase(), d.slice(i + 1).trim())
    }
  }
  return m
}
class CSSStyleDeclaration {
  constructor(e) {
    hide(this, '_e', e)
  }
  get _m() {
    const e = this._e
    if (!e._st) hide(e, '_st', styleIn(e))
    return e._st
  }
  _w() {
    const e = this._e
    hide(e, '_sd', true)
    version++
    mark(e, 1)
    record('attributes', e, { attributeName: 'style' })
  }
  getPropertyValue(k) {
    const v = this._m.get(dash(k))
    return v === undefined ? sideOf(this._m, dash(k)) : v.replace(/\s*!important$/, '')
  }
  getPropertyPriority(k) {
    return /!important$/.test(this._m.get(dash(k)) || '') ? 'important' : ''
  }
  setProperty(k, v, p) {
    k = dash(String(k))
    v = v === null || v === undefined ? '' : String(v).trim()
    if (!v) {
      this.removeProperty(k)
      return
    }
    if (p) v += ' !important'
    if (this._m.get(k) === v || (NUMERIC.test(k) && /^-?[\d.]*[1-9][\d.]*$/.test(v)) || /NaN|undefined/.test(v)) return
    this._m.set(k, v)
    this._w()
  }
  removeProperty(k) {
    k = dash(k)
    const o = this.getPropertyValue(k)
    if (this._m.delete(k)) this._w()
    return o
  }
  get cssText() {
    return attr(this._e, 'style') || ''
  }
  set cssText(v) {
    this._e.setAttribute('style', v)
  }
  get length() {
    return this._m.size
  }
  item(i) {
    return [...this._m.keys()][i] || ''
  }
  get parentRule() {
    return null
  }
}
const NUMERIC = /^(width|height|top|left|right|bottom|margin.*|padding.*|(min|max)-(width|height)|font-size)$/
const sideOf = (m, k) => {
  const x = /^(margin|padding)-(top|right|bottom|left)$/.exec(k)
  if (!x || !m.has(x[1])) return ''
  const v = m.get(x[1]).split(/\s+/),
    i = ['top', 'right', 'bottom', 'left'].indexOf(x[2])
  return v[i] || (i === 3 ? v[1] : i === 2 ? v[0] : undefined) || v[0]
}
const vendor = /^(webkit|Webkit|Moz|moz|ms|O)[A-Z]|^-(webkit|moz|ms|o)-/
const styleProxy = {
  get(t, k) {
    if (typeof k === 'symbol' || k in t) {
      const v = t[k]
      return typeof v === 'function' ? v.bind(t) : v
    }
    if (/^\d+$/.test(k)) return t.item(+k)
    return vendor.test(k) && !t._m.has(dash(k)) ? undefined : t.getPropertyValue(k)
  },
  set(t, k, v) {
    if (k === 'cssText') t.cssText = v
    else if (typeof k === 'string') t.setProperty(k, v)
    return true
  },
  has(t, k) {
    return typeof k === 'string' && (k in t || !vendor.test(k))
  },
  deleteProperty(t, k) {
    t.removeProperty(k)
    return true
  },
  ownKeys(t) {
    return Reflect.ownKeys(t)
  },
}
window.CSSStyleDeclaration = CSSStyleDeclaration
const HTMLNS = 'http://www.w3.org/1999/xhtml',
  SVGNS = 'http://www.w3.org/2000/svg'
const SVG = new Set(
  'svg path g use circle rect line polygon polyline ellipse defs symbol lineargradient radialgradient stop clippath mask text tspan image pattern filter'.split(
    ' ',
  ),
)

class Attr {
  constructor(e, k) {
    hide(this, 'ownerElement', e)
    this.name = k
  }
  get localName() {
    return this.name
  }
  get nodeName() {
    return this.name
  }
  get nodeType() {
    return 2
  }
  get specified() {
    return true
  }
  get value() {
    return attr(this.ownerElement, this.name)
  }
  set value(v) {
    this.ownerElement.setAttribute(this.name, v)
  }
  get nodeValue() {
    return this.value
  }
  set nodeValue(v) {
    this.value = v
  }
  get textContent() {
    return this.value
  }
}
class NamedNodeMap extends Array {
  static get [Symbol.species]() {
    return Array
  }
  getNamedItem(k) {
    return this.find(x => x.name === lower(k)) || null
  }
  removeNamedItem(k) {
    this._e.removeAttribute(k)
  }
  setNamedItem(a) {
    this._e.setAttribute(a.name, a.value)
  }
  item(i) {
    return this[i] || null
  }
}
class Element extends Node {
  constructor(tag, ns) {
    super()
    if (tag === undefined && upgrading) return upgrading
    hide(this, 'localName', tag || ceName(new.target) || 'div')
    hide(this, '_ns', ns || (SVG.has(tag) && tag !== 'text' && tag !== 'image' && tag !== 'filter' ? SVGNS : HTMLNS))
    hide(this, '_a', new Map())
  }
  get nodeType() {
    return 1
  }
  get namespaceURI() {
    return this._ns
  }
  get prefix() {
    return null
  }
  get tagName() {
    return this._ns === HTMLNS ? this.localName.toUpperCase() : this.localName
  }
  get nodeName() {
    return this.tagName
  }
  getAttribute(k) {
    return attr(this, lower(k))
  }
  getAttributeNS(n, k) {
    return attr(this, lower(k))
  }
  hasAttribute(k) {
    return attr(this, lower(k)) !== null
  }
  hasAttributeNS(n, k) {
    return this.hasAttribute(k)
  }
  hasAttributes() {
    return this._a.size > 0
  }
  getAttributeNames() {
    return [...this._a.keys()]
  }
  get attributes() {
    // the same list is returned as long as the names stay; values are live
    let r = this._al
    if (r && r.length === this._a.size) {
      let i = 0
      for (const k of this._a.keys())
        if (r[i++].name !== k) {
          r = null
          break
        }
      if (r) return r
    }
    r = new NamedNodeMap()
    hide(r, '_e', this)
    for (const k of this._a.keys()) {
      const a = new Attr(this, k)
      r.push(a)
      if (!/^\d+$|^length$/.test(k)) hide(r, k, a)
    }
    hide(this, '_al', r)
    return r
  }
  getAttributeNode(k) {
    return this.attributes.find(x => x.name === lower(k)) || null
  }
  setAttributeNode(a) {
    this.setAttribute(a.name, a.value)
  }
  setAttribute(k, v) {
    k = String(k)
    if (!k || /[\s>\/=]/.test(k))
      throw new DOMException("'" + k + "' is not a valid attribute name.", 'InvalidCharacterError')
    k = lower(k)
    v = String(v)
    const old = attr(this, k)
    this._a.set(k, v)
    if (old === null && this._live && byAttr.has(k)) idxPut('[' + k, this)
    if (k === 'class') idxCls(this, old)
    if (k === 'style') {
      hide(this, '_st', null)
      hide(this, '_sd', false)
    }
    if (old === v) {
      if (this._ce) ceAttr(this, k, old, v)
      return
    }
    if (k === 'id' && this._live) {
      if (old) idDel(this, old)
      idAdd(this, v)
    }
    version++
    mark(this, 1)
    record('attributes', this, { attributeName: k, oldValue: old })
    this._attr(k, v)
    if (this._ce) ceAttr(this, k, old, v)
  }
  setAttributeNS(n, k, v) {
    this.setAttribute(k, v)
  }
  removeAttribute(k) {
    k = lower(k)
    const old = attr(this, k)
    if (old === null) return
    this._a.delete(k)
    if (this._live && byAttr.has(k)) idxCut('[' + k, this)
    if (k === 'class') idxCls(this, old)
    if (k === 'style') {
      hide(this, '_st', null)
      hide(this, '_sd', false)
    }
    if (k === 'id' && this._live) idDel(this, old)
    version++
    mark(this, 1)
    record('attributes', this, { attributeName: k, oldValue: old })
    this._attr(k, null)
    if (this._ce) ceAttr(this, k, old, null)
  }
  removeAttributeNS(n, k) {
    this.removeAttribute(k)
  }
  toggleAttribute(k, f) {
    const h = this.hasAttribute(k)
    if (f === undefined ? h : !f) {
      this.removeAttribute(k)
      return false
    }
    if (!h) this.setAttribute(k, '')
    return true
  }
  _attr() {}
  get id() {
    return this._a.get('id') || ''
  }
  set id(v) {
    this.setAttribute('id', v)
  }
  get className() {
    return this._a.get('class') || ''
  }
  set className(v) {
    this.setAttribute('class', v)
  }
  get classList() {
    if (!this._tl) hide(this, '_tl', new DOMTokenList(this, 'class'))
    return this._tl
  }
  set classList(v) {
    this.className = v
  }
  get slot() {
    return attr(this, 'slot') || ''
  }
  get part() {
    return new DOMTokenList(this, 'part')
  }
  matches(s) {
    return test(compile(String(s)), this, this)
  }
  closest(s) {
    const q = compile(String(s))
    let e = this
    while (e && e.nodeType === 1) {
      if (test(q, e, this)) return e
      e = e._p
    }
    return null
  }
  get innerHTML() {
    if (this._tpl) return inner(this._tpl)
    return inner(this)
  }
  set innerHTML(v) {
    v = v === null || v === undefined ? '' : String(v)
    if (this.localName === 'template') {
      this.content.replaceChildren()
      parseInto(this.content, v)
      return
    }
    if (RAW.has(this.localName)) {
      this.textContent = v
      return
    }
    const f = new DocumentFragment()
    parseInto(f, v, this.localName)
    quiet(f)
    this.replaceChildren(f)
  }
  get outerHTML() {
    return outer(this)
  }
  set outerHTML(v) {
    const f = new DocumentFragment()
    parseInto(f, String(v))
    quiet(f)
    this.replaceWith(f)
  }
  setHTMLUnsafe(v) {
    this.innerHTML = v
  }
  insertAdjacentHTML(w, v) {
    const f = new DocumentFragment()
    parseInto(f, String(v))
    quiet(f)
    this.insertAdjacentElement(w, f)
  }
  insertAdjacentElement(w, n) {
    w = lower(w)
    if (w === 'beforebegin') this._p && this._p.insertBefore(n, this)
    else if (w === 'afterbegin') this.insertBefore(n, this.firstChild)
    else if (w === 'beforeend') this.appendChild(n)
    else this._p && this._p.insertBefore(n, this.nextSibling)
    return n
  }
  insertAdjacentText(w, t) {
    this.insertAdjacentElement(w, new Text(t))
  }
  // layout: values of the last layout
  _r() {
    wantRects = true
    const i = this._n
    missed(this)
    return i >= 0 && i < known
      ? [rect(i, 0), rect(i, 1) - (rect(i, 22) ? 0 : scrollY_), rect(i, 2), rect(i, 3)]
      : [0, 0, 0, 0]
  }
  getBoundingClientRect() {
    if (this === html) return new DOMRect(0, -scrollY_, vw, Math.max(rect(0, 3), 0))
    const r = this._r()
    return new DOMRect(r[0], r[1], r[2], r[3])
  }
  getClientRects() {
    const r = this.getBoundingClientRect()
    return shown(this) ? [r] : []
  }
  get offsetWidth() {
    return Math.round(this === html ? vw : this._r()[2])
  }
  get offsetHeight() {
    return Math.round(this._r()[3])
  }
  get offsetParent() {
    if (!shown(this) || this === body) return null
    let p = this.parentElement
    while (p && p !== body && !rect(p._n, 6)) p = p.parentElement
    return p || body
  }
  get offsetTop() {
    const p = this.offsetParent,
      r = this._r()
    return Math.round(p && p !== body ? r[1] - p._r()[1] : r[1] + scrollY_)
  }
  get offsetLeft() {
    const p = this.offsetParent,
      r = this._r()
    return Math.round(p && p !== body ? r[0] - p._r()[0] : r[0])
  }
  get clientWidth() {
    if (this === html || (this === body && !document._quirk)) return vw
    const i = this._n
    return Math.max(Math.round(this._r()[2] - (i < known && i >= 0 ? rect(i, 17) + rect(i, 19) : 0)), 0)
  }
  get clientHeight() {
    if (this === html) return vh
    const i = this._n
    return Math.max(Math.round(this._r()[3] - (i < known && i >= 0 ? rect(i, 16) + rect(i, 18) : 0)), 0)
  }
  get clientTop() {
    return 0
  }
  get clientLeft() {
    return 0
  }
  get scrollWidth() {
    let w = this.clientWidth
    const x = this._r()[0]
    for (const c of this.children) {
      const r = c._r()
      if (r[2]) w = Math.max(w, Math.round(r[0] + r[2] - x))
    }
    return w
  }
  get scrollHeight() {
    if (this === html || this === body) return Math.max(Math.round(this._r()[3]), vh)
    let h = this.clientHeight
    const y = this._r()[1]
    for (const c of this.children) {
      const r = c._r()
      if (r[3]) h = Math.max(h, Math.round(r[1] + r[3] - y + (this._sy || 0)))
    }
    return h
  }
  get scrollTop() {
    return this === html || this === body ? scrollY_ : this._sy || 0
  }
  set scrollTop(v) {
    if (this === html || this === body) window.scrollTo(0, v)
    else {
      v = Math.max(Math.min(+v || 0, Math.max(this.scrollHeight - this.clientHeight, 0)), 0)
      if (v !== (this._sy || 0)) {
        hide(this, '_sy', v)
        if (this._n >= 0) op('SY', this._n, v)
      }
    }
  }
  get scrollLeft() {
    return this._sx || 0
  }
  set scrollLeft(v) {
    hide(this, '_sx', Math.max(+v || 0, 0))
  }
  scrollTo(x, y) {
    if (typeof x === 'object') {
      y = x.top
      x = x.left
    }
    if (y !== undefined) this.scrollTop = y
    if (x !== undefined) this.scrollLeft = x
  }
  scrollBy(x, y) {
    if (typeof x === 'object') {
      y = x.top
      x = x.left
    }
    this.scrollTo(this.scrollLeft + (x || 0), this.scrollTop + (y || 0))
  }
  scrollIntoView(o) {
    const block = o === false ? 'end' : (o && typeof o === 'object' && o.block) || 'start',
      r = this._r()
    reveal(this, r[1], r[3], block)
  }
  scrollIntoViewIfNeeded(center = true) {
    const r = this._r()
    reveal(this, r[1], r[3], center ? 'center' : 'nearest', true)
  }
  checkVisibility() {
    return shown(this)
  }
  animate() {
    const a = new EventTarget()
    Object.assign(a, {
      finished: Promise.resolve(),
      playState: 'finished',
      cancel() {},
      play() {},
      pause() {},
      finish() {},
      onfinish: null,
    })
    setTimeout(() => {
      if (a.onfinish) safe(a.onfinish, a, new Event('finish'))
      a.dispatchEvent(new Event('finish'))
    }, 0)
    return a
  }
  getAnimations() {
    return []
  }
  requestFullscreen() {
    return Promise.reject(new TypeError('not supported'))
  }
  setPointerCapture() {}
  releasePointerCapture() {}
  hasPointerCapture() {
    return false
  }
}
mixParent(Element.prototype)
mixChild(Element.prototype)
// Brings the part of `e` from `y` (window coordinates) with height `h` into view: first in the scrolling boxes around it, then in the window
const reveal = (e, y, h, block, needed) => {
  const move = (top, size) => {
    const out = y < top || y + h > top + size
    if (needed && !out) return 0
    if (block === 'center') return y - top - (size - h) / 2
    if (block === 'end') return y + h - top - size
    if (block === 'nearest') return !out ? 0 : y < top ? y - top : Math.min(y - top, y + h - top - size)
    return y - top
  }
  for (let p = e._p; p && p.nodeType === 1 && p !== body && p !== html; p = p._p) {
    if (p.scrollHeight <= p.clientHeight || computed(p, 'overflow') === 'visible') continue
    const was = p.scrollTop
    p.scrollTop = was + move(p._r()[1], p.clientHeight)
    y -= p.scrollTop - was
  }
  const by = move(0, vh)
  if (by) window.scrollTo(0, scrollY_ + by)
}
const quiet = f => {
  for (const s of walkEls(f, e => e.localName === 'script')) hide(s, '_ran', true)
} // a script that came with innerHTML doesn't run
const DISPLAY = [
  'none',
  'block',
  'inline',
  'inline-block',
  'flex',
  'inline-flex',
  'grid',
  'inline-grid',
  'table',
  'table-row',
  'table-cell',
  'list-item',
  'table-row-group',
  'contents',
  'table-caption',
  'inline-table',
]
const BLOCK = new Set(
  'address article aside blockquote body center dd details div dl dt fieldset figure footer form h1 h2 h3 h4 h5 h6 header hr html li main nav ol p pre section summary table ul'.split(
    ' ',
  ),
)
const displayOf = e => {
  // inline style may be newer than the last layout
  const s = e._st ? e._st.get('display') : null
  if (s) return s.replace(/\s*!important/, '')
  const i = e._n
  if (i >= 0 && i < known) {
    const d = DISPLAY[rect(i, 4)]
    if (d !== 'none' || !(e._d & 1)) return d
  }
  return /^(script|style|head|meta|link|title|template|noscript)$/.test(e.localName)
    ? 'none'
    : BLOCK.has(e.localName)
      ? 'block'
      : 'inline'
}
const shown = e => {
  if (!e._live) return false
  wantRects = true
  for (let p = e; p && p.nodeType === 1; p = p._p) if (displayOf(p) === 'none') return false
  return true
}
class DOMRect {
  constructor(x = 0, y = 0, w = 0, h = 0) {
    this.x = x
    this.y = y
    this.width = w
    this.height = h
    this.left = x
    this.top = y
    this.right = x + w
    this.bottom = y + h
  }
  toJSON() {
    return { ...this }
  }
}
window.DOMRect = window.DOMRectReadOnly = DOMRect

// ---- HTML elements

class HTMLElement extends Element {
  get style() {
    if (!this._sp) hide(this, '_sp', new Proxy(new CSSStyleDeclaration(this), styleProxy))
    return this._sp
  }
  set style(v) {
    this.setAttribute('style', v)
  }
  get dataset() {
    const e = this
    return (
      e._ds ||
      (hide(
        e,
        '_ds',
        new Proxy(
          {},
          {
            get: (t, k) => {
              if (typeof k !== 'string') return undefined
              const v = attr(e, 'data-' + dash(k))
              return v === null ? undefined : v
            },
            set: (t, k, v) => {
              e.setAttribute('data-' + dash(k), v)
              return true
            },
            has: (t, k) => typeof k === 'string' && attr(e, 'data-' + dash(k)) !== null,
            deleteProperty: (t, k) => {
              e.removeAttribute('data-' + dash(k))
              return true
            },
            ownKeys: () =>
              [...e._a.keys()]
                .filter(k => k.startsWith('data-'))
                .map(k => k.slice(5).replace(/-([a-z])/g, (m, c) => c.toUpperCase())),
            getOwnPropertyDescriptor: (t, k) => {
              const v = attr(e, 'data-' + dash(String(k)))
              return v === null ? undefined : { value: v, writable: true, enumerable: true, configurable: true }
            },
          },
        ),
      ),
      e._ds)
    )
  }
  get innerText() {
    if (this._iv === words) return this._ix
    const s = this.textContent.replace(/[ \t\n]+/g, ' ').trim()
    keep(this, '_iv', words)
    keep(this, '_ix', s)
    return s
  }
  set innerText(v) {
    this.textContent = v
  }
  get outerText() {
    return this.innerText
  }
  get hidden() {
    return this._a.has('hidden')
  }
  set hidden(v) {
    this.toggleAttribute('hidden', !!v)
  }
  get tabIndex() {
    const v = attr(this, 'tabindex')
    return v !== null ? parseInt(v) || 0 : /^(a|button|input|select|textarea)$/.test(this.localName) ? 0 : -1
  }
  set tabIndex(v) {
    this.setAttribute('tabindex', v)
  }
  get isContentEditable() {
    return attr(this, 'contenteditable') === 'true' || attr(this, 'contenteditable') === ''
  }
  get contentEditable() {
    return attr(this, 'contenteditable') || 'inherit'
  }
  set contentEditable(v) {
    this.setAttribute('contenteditable', v)
  }
  get draggable() {
    return attr(this, 'draggable') === 'true'
  }
  get offsetX() {
    return 0
  }
  get popover() {
    const v = attr(this, 'popover')
    return v === null ? null : lower(v) === 'manual' ? 'manual' : 'auto'
  }
  set popover(v) {
    if (v === null || v === undefined) this.removeAttribute('popover')
    else this.setAttribute('popover', v)
  }
  // The style sheet of the browser hides a popover without this attribute
  togglePopover(o) {
    const was = this._a.has('popover-open'),
      force = o && typeof o === 'object' ? o.force : o,
      open = force === undefined ? !was : !!force
    if (!this._a.has('popover')) throw new DOMException('The element is not a popover.', 'NotSupportedError')
    if (open === was) return open
    const about = { oldState: was ? 'open' : 'closed', newState: open ? 'open' : 'closed' }
    if (!fire(this, Object.assign(new Event('beforetoggle', { cancelable: open }), about)) && open) return was
    if (open && this.popover === 'auto')
      for (const e of walkEls(
        document,
        x => x !== this && x._a.has('popover-open') && x.popover === 'auto' && !x.contains(this),
      ))
        e.togglePopover(false)
    this.toggleAttribute('popover-open', open)
    setTimeout(() => fire(this, Object.assign(new Event('toggle'), about)), 0)
    return open
  }
  showPopover() {
    if (this._a.has('popover-open')) throw new DOMException('The popover is already open.', 'InvalidStateError')
    this.togglePopover(true)
  }
  hidePopover() {
    this.togglePopover(false)
  }
  click() {
    if (this.disabled) return
    const e = new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
    if (fire(this, e)) op('K1', this._n)
  }
  focus() {
    if (!this._live || focused === this) return
    const o = focused
    if (o) blurIt(o, this)
    focused = this
    op('O', this._n)
    fire(this, new FocusEvent('focus', { relatedTarget: o }))
    fire(this, new FocusEvent('focusin', { bubbles: true, relatedTarget: o }))
  }
  blur() {
    if (focused !== this) return
    blurIt(this, null)
    op('O', -1)
  }
}
const blurIt = (o, to) => {
  focused = null
  fire(o, new FocusEvent('blur', { relatedTarget: to }))
  fire(o, new FocusEvent('focusout', { bubbles: true, relatedTarget: to }))
}
handlers(HTMLElement.prototype)
delete HTMLElement.prototype.onreadystatechange
const reflect = (C, names, kind) => {
  for (const n of names.split(' ')) {
    const k =
      {
        htmlFor: 'for',
        httpEquiv: 'http-equiv',
        readOnly: 'readonly',
        maxLength: 'maxlength',
        defaultValue: 'value',
        defaultChecked: 'checked',
        noValidate: 'novalidate',
        crossOrigin: 'crossorigin',
        ariaLabel: 'aria-label',
        ariaExpanded: 'aria-expanded',
        ariaHidden: 'aria-hidden',
      }[n] || n.toLowerCase()
    Object.defineProperty(C.prototype, n, {
      configurable: true,
      enumerable: true,
      get() {
        const v = attr(this, k)
        return kind === 'b'
          ? v !== null
          : kind === 'n'
            ? parseInt(v) || 0
            : kind === 'u'
              ? v === null
                ? ''
                : resolve(v)
              : v || ''
      },
      set(v) {
        if (kind === 'b') this.toggleAttribute(k, !!v)
        else this.setAttribute(k, v)
      },
    })
  }
}
reflect(HTMLElement, 'title lang dir accessKey role ariaLabel ariaExpanded ariaHidden nonce')
const T = {}
const kindOf = (name, tags, base = HTMLElement) => {
  const C = { [name]: class extends base {} }[name]
  for (const t of tags.split(' ')) if (t) T[t] = C
  return (window[name] = C)
}
class SVGElement extends Element {
  get style() {
    return Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'style').get.call(this)
  }
  get dataset() {
    return Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'dataset').get.call(this)
  }
  get className() {
    const e = this
    return {
      get baseVal() {
        return attr(e, 'class') || ''
      },
      set baseVal(v) {
        e.setAttribute('class', v)
      },
      toString() {
        return attr(e, 'class') || ''
      },
    }
  }
  set className(v) {
    this.setAttribute('class', v)
  }
  focus() {}
  blur() {}
  getBBox() {
    const r = this._r()
    return new DOMRect(0, 0, r[2], r[3])
  }
  getTotalLength() {
    return 0
  }
  createSVGRect() {
    return new DOMRect()
  }
}
handlers(SVGElement.prototype)
delete SVGElement.prototype.onreadystatechange
class HyperLink extends HTMLElement {
  toString() {
    return this.href
  }
}
for (const k of ['protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash', 'origin'])
  Object.defineProperty(HyperLink.prototype, k, {
    configurable: true,
    get() {
      try {
        return new URL(this.href)[k]
      } catch (e) {
        return k === 'protocol' ? ':' : ''
      }
    },
    set(v) {
      try {
        const u = new URL(this.href)
        u[k] = v
        this.setAttribute('href', u.href)
      } catch (e) {}
    },
  })
reflect(HyperLink, 'href', 'u')
reflect(HyperLink, 'target rel download type hreflang ping referrerPolicy')
Object.defineProperty(HyperLink.prototype, 'text', {
  get() {
    return this.textContent
  },
})
kindOf('HTMLAnchorElement', 'a', HyperLink)
kindOf('HTMLAreaElement', 'area', HyperLink)
for (const [n, t] of [
  ['HTMLDivElement', 'div'],
  ['HTMLSpanElement', 'span'],
  ['HTMLParagraphElement', 'p'],
  ['HTMLHeadingElement', 'h1 h2 h3 h4 h5 h6'],
  ['HTMLUListElement', 'ul'],
  ['HTMLOListElement', 'ol'],
  ['HTMLLIElement', 'li'],
  ['HTMLHtmlElement', 'html'],
  ['HTMLHeadElement', 'head'],
  ['HTMLBodyElement', 'body'],
  ['HTMLTableElement', 'table'],
  ['HTMLTableRowElement', 'tr'],
  ['HTMLTableCellElement', 'td th'],
  ['HTMLTableSectionElement', 'tbody thead tfoot'],
  ['HTMLPictureElement', 'picture'],
  ['HTMLHRElement', 'hr'],
  ['HTMLBRElement', 'br'],
  ['HTMLPreElement', 'pre'],
  ['HTMLDetailsElement', 'details'],
  ['HTMLSlotElement', 'slot'],
  ['HTMLObjectElement', 'object'],
  ['HTMLEmbedElement', 'embed'],
  ['HTMLMapElement', 'map'],
  ['HTMLFieldSetElement', 'fieldset'],
  ['HTMLLegendElement', 'legend'],
  ['HTMLOptGroupElement', 'optgroup'],
  ['HTMLDataListElement', 'datalist'],
  ['HTMLProgressElement', 'progress'],
  ['HTMLSourceElement', 'source'],
  ['HTMLTrackElement', 'track'],
  ['HTMLTitleElement', 'title'],
  ['HTMLBaseElement', 'base'],
  ['HTMLUnknownElement', ''],
])
  kindOf(n, t)
reflect(HTMLDetailsElement, 'open', 'b')
reflect(HTMLFieldSetElement, 'disabled', 'b')
reflect(HTMLSourceElement, 'src', 'u')
reflect(HTMLSourceElement, 'srcset type media sizes')
reflect(HTMLBaseElement, 'href', 'u')
reflect(HTMLOListElement, 'start', 'n')
reflect(HTMLTableCellElement, 'colSpan rowSpan', 'n')
Object.defineProperty(HTMLTitleElement.prototype, 'text', {
  get() {
    return this.textContent
  },
  set(v) {
    this.textContent = v
  },
})
Object.defineProperty(HTMLTableElement.prototype, 'rows', {
  get() {
    return this.getElementsByTagName('tr')
  },
})
Object.defineProperty(HTMLTableElement.prototype, 'tBodies', {
  get() {
    return this.getElementsByTagName('tbody')
  },
})
Object.defineProperty(HTMLTableRowElement.prototype, 'cells', {
  get() {
    return this.children
  },
})
kindOf('HTMLLabelElement', 'label')
reflect(HTMLLabelElement, 'htmlFor')
Object.defineProperty(HTMLLabelElement.prototype, 'control', {
  get() {
    return this.htmlFor ? document.getElementById(this.htmlFor) : this.querySelector('input,select,textarea,button')
  },
})
kindOf('HTMLMetaElement', 'meta')
reflect(HTMLMetaElement, 'name content httpEquiv charset')
kindOf('HTMLIFrameElement', 'iframe')
reflect(HTMLIFrameElement, 'src', 'u')
reflect(HTMLIFrameElement, 'name width height allow loading srcdoc')
Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
  get() {
    return (
      this._cw ||
      (hide(this, '_cw', { postMessage() {}, document: null, location: { href: 'about:blank', replace() {} } }),
      this._cw)
    )
  },
})
Object.defineProperty(HTMLIFrameElement.prototype, 'contentDocument', {
  get() {
    return null
  },
})
const fakeLoad = e => setTimeout(() => fire(e, new Event('load')), 1)
kindOf('HTMLImageElement', 'img')
reflect(HTMLImageElement, 'src', 'u')
reflect(HTMLImageElement, 'alt srcset sizes loading decoding crossOrigin useMap fetchPriority')
HTMLImageElement.prototype._attr = function (k, v) {
  if (k === 'src' && v) fakeLoad(this)
}
HTMLImageElement.prototype.decode = function () {
  return Promise.resolve()
}
for (const [k, i] of [
  ['width', 2],
  ['height', 3],
])
  Object.defineProperty(HTMLImageElement.prototype, k, {
    get() {
      return Math.round(this._r()[i]) || parseInt(attr(this, k)) || 0
    },
    set(v) {
      this.setAttribute(k, v)
    },
  })
for (const [k, i] of [
  ['naturalWidth', 2],
  ['naturalHeight', 3],
])
  Object.defineProperty(HTMLImageElement.prototype, k, {
    get() {
      return attr(this, 'src') ? Math.round(this._r()[i]) || 1 : 0
    },
  })
Object.defineProperty(HTMLImageElement.prototype, 'complete', {
  get() {
    return true
  },
})
Object.defineProperty(HTMLImageElement.prototype, 'currentSrc', {
  get() {
    return this.src
  },
})
window.Image = function (w, h) {
  const i = make('img')
  if (w) i.setAttribute('width', w)
  if (h) i.setAttribute('height', h)
  return i
}
window.Image.prototype = HTMLImageElement.prototype
class HTMLMediaElement extends HTMLElement {
  play() {
    if (this.localName !== 'video')
      return Promise.reject(new DOMException('This media cannot be played', 'NotSupportedError'))
    if (this.paused || attr(this, 'data-crimson-play') === null) {
      this.setAttribute('data-crimson-play', '1')
      setTimeout(() => {
        fire(this, new Event('play'))
        fire(this, new Event('playing'))
      }, 0)
    }
    return Promise.resolve()
  }
  pause() {
    if (!this.paused) {
      this.setAttribute('data-crimson-play', '0')
      setTimeout(() => fire(this, new Event('pause')), 0)
    }
  }
  load() {
    setTimeout(() => {
      for (const k of ['loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough'])
        fire(this, new Event(k))
    }, 0)
  }
  canPlayType(t) {
    return this.localName === 'video' && /mp4/.test(t) && !/hev|hvc|av01|vp0?9/.test(t) ? 'maybe' : ''
  }
  get paused() {
    const v = attr(this, 'data-crimson-play')
    return v === null ? !this.hasAttribute('autoplay') : v !== '1'
  }
  get currentTime() {
    return 0
  }
  set currentTime(v) {}
  get duration() {
    return NaN
  }
  get readyState() {
    return this.localName === 'video' ? 4 : 0
  }
  get volume() {
    return 1
  }
  set volume(v) {}
  get ended() {
    return false
  }
  get buffered() {
    return { length: 0 }
  }
  addTextTrack() {
    return {}
  }
}
window.HTMLMediaElement = HTMLMediaElement
reflect(HTMLMediaElement, 'src', 'u')
reflect(HTMLMediaElement, 'muted autoplay loop controls playsInline', 'b')
reflect(HTMLMediaElement, 'preload')
kindOf('HTMLVideoElement', 'video', HTMLMediaElement)
reflect(HTMLVideoElement, 'poster', 'u')
kindOf('HTMLAudioElement', 'audio', HTMLMediaElement)
window.Audio = function (s) {
  const a = make('audio')
  if (s) a.src = s
  return a
}
kindOf('HTMLCanvasElement', 'canvas')
HTMLCanvasElement.prototype.getContext = () => null
HTMLCanvasElement.prototype.toDataURL = () => 'data:,'
reflect(HTMLCanvasElement, 'width height', 'n')
kindOf('HTMLScriptElement', 'script')
reflect(HTMLScriptElement, 'src', 'u')
reflect(HTMLScriptElement, 'type charset crossOrigin integrity event')
reflect(HTMLScriptElement, 'async defer noModule', 'b')
Object.defineProperty(HTMLScriptElement.prototype, 'text', {
  get() {
    return this.textContent
  },
  set(v) {
    this.textContent = v
  },
})
HTMLScriptElement.prototype._attr = function (k, v) {
  if (k === 'src' && v && this._live && !this._ran) runScript(this)
}
HTMLScriptElement.supports = t => t === 'classic' || t === 'module'
kindOf('HTMLLinkElement', 'link')
reflect(HTMLLinkElement, 'href', 'u')
reflect(HTMLLinkElement, 'rel media type as crossOrigin')
reflect(HTMLLinkElement, 'disabled', 'b')
Object.defineProperty(HTMLLinkElement.prototype, 'relList', {
  get() {
    return new DOMTokenList(this, 'rel')
  },
})
Object.defineProperty(HTMLLinkElement.prototype, 'sheet', {
  get() {
    return { cssRules: [], ownerNode: this }
  },
})
HTMLLinkElement.prototype._attr = function (k) {
  if ((k === 'href' || k === 'rel' || k === 'media') && this._live) sheetLink(this)
}
kindOf('HTMLStyleElement', 'style')
reflect(HTMLStyleElement, 'media type')
Object.defineProperty(HTMLStyleElement.prototype, 'sheet', {
  get() {
    const e = this
    if (!e._sh) {
      const rules = []
      hide(e, '_sh', {
        ownerNode: e,
        rules,
        cssRules: rules,
        disabled: false,
        insertRule(r, i = 0) {
          rules.splice(i, 0, { cssText: r, selectorText: r.split('{')[0].trim(), type: 1 })
          mark(e, 8)
          return i
        },
        deleteRule(i) {
          rules.splice(i, 1)
          mark(e, 8)
        },
        addRule(s, r) {
          this.insertRule(s + '{' + r + '}', rules.length)
        },
      })
    }
    return e._sh
  },
})
kindOf('HTMLTemplateElement', 'template')
Object.defineProperty(HTMLTemplateElement.prototype, 'content', {
  get() {
    if (!this._tpl) hide(this, '_tpl', new DocumentFragment())
    return this._tpl
  },
})
kindOf('HTMLDialogElement', 'dialog')
reflect(HTMLDialogElement, 'open', 'b')
Object.assign(HTMLDialogElement.prototype, {
  show() {
    this.open = true
  },
  showModal() {
    this.open = true
  },
  close(v) {
    if (!this.open) return
    this.returnValue = v
    this.open = false
    fire(this, new Event('close'))
  },
})
// form
const formOf = e => {
  const f = attr(e, 'form')
  return f ? document.getElementById(f) : e.closest('form')
}
const control = (name, tag) => {
  const C = kindOf(name, tag)
  Object.defineProperty(C.prototype, 'form', {
    get() {
      return formOf(this)
    },
  })
  Object.defineProperty(C.prototype, 'labels', {
    get() {
      const id = this.id
      return document.querySelectorAll('label').filter(l => l.contains(this) || (id && l.htmlFor === id))
    },
  })
  reflect(C, 'name')
  reflect(C, 'disabled required readOnly autofocus', 'b')
  Object.assign(C.prototype, {
    checkValidity() {
      return this.validity.valid
    },
    reportValidity() {
      return this.checkValidity()
    },
    setCustomValidity(m) {
      hide(this, '_cv2', String(m))
    },
  })
  Object.defineProperty(C.prototype, 'validity', {
    get() {
      const miss = this.required && !(this.type === 'checkbox' || this.type === 'radio' ? this.checked : this.value),
        p = attr(this, 'pattern')
      let bad = false
      try {
        bad = !!p && !!this.value && !new RegExp('^(?:' + p + ')$', 'u').test(this.value)
      } catch (e) {}
      const mail = this.type === 'email' && !!this.value && !/^[^\s@]+@[^\s@]+$/.test(this.value)
      return {
        valid: !miss && !bad && !mail && !this._cv2,
        valueMissing: miss,
        patternMismatch: bad,
        typeMismatch: mail,
        customError: !!this._cv2,
        badInput: false,
        tooShort: false,
        tooLong: false,
      }
    },
  })
  Object.defineProperty(C.prototype, 'validationMessage', {
    get() {
      return this._cv2 || (this.validity.valid ? '' : 'Please fill in this field.')
    },
  })
  Object.defineProperty(C.prototype, 'willValidate', {
    get() {
      return !this.disabled
    },
  })
  return C
}
const typing = C =>
  Object.assign(C.prototype, {
    select() {},
    setSelectionRange(a, b) {
      hide(this, '_ss', a)
      hide(this, '_se', b)
    },
    setRangeText(t) {
      this.value = t
    },
  })
control('HTMLInputElement', 'input')
typing(HTMLInputElement)
reflect(HTMLInputElement, 'placeholder autocomplete accept pattern min max step inputMode defaultValue alt')
reflect(HTMLInputElement, 'multiple defaultChecked', 'b')
reflect(HTMLInputElement, 'src', 'u')
reflect(HTMLInputElement, 'maxLength size', 'n')
Object.defineProperties(HTMLInputElement.prototype, {
  type: {
    configurable: true,
    enumerable: true,
    get() {
      return lower(attr(this, 'type') || 'text')
    },
    set(v) {
      this.setAttribute('type', v)
    },
  },
  value: {
    configurable: true,
    enumerable: true,
    get() {
      return this._v !== undefined
        ? this._v
        : attr(this, 'value') !== null
          ? attr(this, 'value')
          : /^(checkbox|radio)$/.test(this.type)
            ? 'on'
            : ''
    },
    set(v) {
      v = v === null || v === undefined ? '' : String(v)
      if (this._v === v) return
      hide(this, '_v', v)
      mark(this, 1)
    },
  },
  checked: {
    configurable: true,
    enumerable: true,
    get() {
      return this._c !== undefined ? this._c : this._a.has('checked')
    },
    set(v) {
      v = !!v
      if (v && this.type === 'radio') soleRadio(this)
      hide(this, '_c', v)
      version++
      mark(this, 1)
    },
  },
  valueAsNumber: {
    get() {
      return parseFloat(this.value)
    },
    set(v) {
      this.value = v
    },
  },
  list: {
    get() {
      return document.getElementById(attr(this, 'list'))
    },
  },
  selectionStart: {
    get() {
      return this._ss === undefined ? this.value.length : this._ss
    },
    set(v) {
      hide(this, '_ss', v)
    },
  },
  selectionEnd: {
    get() {
      return this._se === undefined ? this.value.length : this._se
    },
    set(v) {
      hide(this, '_se', v)
    },
  },
})
const soleRadio = r => {
  const n = r.name
  if (!n) return
  const f = formOf(r)
  for (const x of (f || document).querySelectorAll('input[type=radio]'))
    if (x !== r && x.name === n && formOf(x) === f && x.checked) {
      hide(x, '_c', false)
      mark(x, 1)
    }
}
control('HTMLTextAreaElement', 'textarea')
typing(HTMLTextAreaElement)
reflect(HTMLTextAreaElement, 'placeholder')
reflect(HTMLTextAreaElement, 'rows cols maxLength', 'n')
Object.defineProperties(HTMLTextAreaElement.prototype, {
  type: {
    get() {
      return 'textarea'
    },
  },
  value: {
    configurable: true,
    enumerable: true,
    get() {
      return this._v !== undefined ? this._v : this.textContent
    },
    set(v) {
      hide(this, '_v', v === null || v === undefined ? '' : String(v))
      mark(this, 1)
    },
  },
  defaultValue: {
    get() {
      return this.textContent
    },
    set(v) {
      this.textContent = v
    },
  },
  selectionStart: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'selectionStart'),
  selectionEnd: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'selectionEnd'),
})
control('HTMLButtonElement', 'button')
reflect(HTMLButtonElement, 'value')
Object.defineProperty(HTMLButtonElement.prototype, 'type', {
  get() {
    return lower(attr(this, 'type') || 'submit')
  },
  set(v) {
    this.setAttribute('type', v)
  },
})
kindOf('HTMLOptionElement', 'option')
reflect(HTMLOptionElement, 'disabled defaultSelected', 'b')
Object.defineProperties(HTMLOptionElement.prototype, {
  value: {
    configurable: true,
    enumerable: true,
    get() {
      const v = attr(this, 'value')
      return v === null ? this.text : v
    },
    set(v) {
      this.setAttribute('value', v)
    },
  },
  text: {
    get() {
      return this.textContent.replace(/\s+/g, ' ').trim()
    },
    set(v) {
      this.textContent = v
    },
  },
  label: {
    get() {
      return attr(this, 'label') || this.text
    },
    set(v) {
      this.setAttribute('label', v)
    },
  },
  index: {
    get() {
      const s = this.closest('select')
      return s ? s.options.indexOf(this) : 0
    },
  },
  form: {
    get() {
      return formOf(this)
    },
  },
  selected: {
    configurable: true,
    enumerable: true,
    get() {
      const s = this.closest('select')
      if (!s || s.multiple) return this._c !== undefined ? this._c : this._a.has('selected')
      return s.options[s.selectedIndex] === this
    },
    set(v) {
      const s = this.closest('select')
      if (s && !s.multiple)
        for (const o of s.options) {
          hide(o, '_c', v ? o === this : o === this ? false : o._c)
          mark(o, 1)
        }
      hide(this, '_c', !!v)
      version++
      mark(this, 1)
    },
  },
})
window.Option = function (t, v, d, s) {
  const o = make('option')
  if (t !== undefined) o.text = t
  if (v !== undefined) o.value = v
  if (s) o.selected = true
  return o
}
control('HTMLSelectElement', 'select')
reflect(HTMLSelectElement, 'multiple', 'b')
reflect(HTMLSelectElement, 'size', 'n')
Object.defineProperties(HTMLSelectElement.prototype, {
  type: {
    get() {
      return this.multiple ? 'select-multiple' : 'select-one'
    },
  },
  options: {
    get() {
      const o = this.getElementsByTagName('option')
      const s = this
      hide(o, 'add', (x, b) => s.add(x, b))
      hide(o, 'remove', i => s.remove(i))
      return o
    },
  },
  length: {
    get() {
      return this.options.length
    },
    set(v) {
      const o = this.options
      for (let i = o.length - 1; i >= v; i--) o[i].remove()
    },
  },
  selectedOptions: {
    get() {
      return this.options.filter(o => o.selected)
    },
  },
  selectedIndex: {
    configurable: true,
    get() {
      const o = this.options
      for (let i = o.length - 1; i >= 0; i--) if (o[i]._c === true) return i
      for (let i = o.length - 1; i >= 0; i--) if (o[i]._c === undefined && o[i]._a.has('selected')) return i
      return o.length && !this.multiple ? 0 : -1
    },
    set(i) {
      const o = this.options
      for (let k = 0; k < o.length; k++) {
        hide(o[k], '_c', k === +i)
        mark(o[k], 1)
      }
      version++
    },
  },
  value: {
    configurable: true,
    enumerable: true,
    get() {
      const o = this.options[this.selectedIndex]
      return o ? o.value : ''
    },
    set(v) {
      this.selectedIndex = this.options.findIndex(o => o.value === String(v))
    },
  },
})
Object.assign(HTMLSelectElement.prototype, {
  add(o, b) {
    if (typeof b === 'number') b = this.options[b]
    if (b) b._p.insertBefore(o, b)
    else this.appendChild(o)
  },
  item(i) {
    return this.options[i] || null
  },
})
HTMLSelectElement.prototype.remove = function (i) {
  if (i === undefined) childish.remove.call(this)
  else if (this.options[i]) this.options[i].remove()
}
kindOf('HTMLFormElement', 'form')
reflect(HTMLFormElement, 'name method target enctype autocomplete')
reflect(HTMLFormElement, 'noValidate', 'b')
reflect(HTMLFormElement, 'action', 'u')
Object.defineProperties(HTMLFormElement.prototype, {
  elements: {
    get() {
      const f = this,
        r = walkEls(document, e => /^(input|select|textarea|button|fieldset)$/.test(e.localName) && formOf(e) === f)
      for (const e of r) for (const k of [e.id, e._a.get('name')]) if (k && !(k in r)) hide(r, k, e)
      return r
    },
  },
  length: {
    get() {
      return this.elements.length
    },
  },
})
Object.assign(HTMLFormElement.prototype, {
  submit() {
    op('U', this._n)
  },
  requestSubmit(b) {
    const e = new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: b || null })
    if (fire(this, e)) op('U', this._n)
  },
  reset() {
    for (const e of this.elements) {
      delete e._v
      delete e._c
      hide(e, '_v', undefined)
      hide(e, '_c', undefined)
      mark(e, 1)
    }
    fire(this, new Event('reset', { bubbles: true }))
  },
  checkValidity() {
    return this.elements.every(e => !e.checkValidity || e.checkValidity())
  },
  reportValidity() {
    return this.checkValidity()
  },
})

// ---- custom elements

const defs = new Map()
let upgrading = null
const ceName = C => {
  for (const [k, v] of defs) if (v === C) return k
  return null
}
const upgrade = e => {
  const C = defs.get(e.localName)
  if (!C) return
  if (!e._ce) {
    hide(e, '_ce', true)
    Object.setPrototypeOf(e, C.prototype)
    upgrading = e
    try {
      new C()
    } catch (x) {
      report(x)
    } finally {
      upgrading = null
    }
    for (const k of C.observedAttributes || []) {
      const v = attr(e, lower(k))
      if (v !== null) ceAttr(e, lower(k), null, v)
    }
  }
  if (e._live && e.connectedCallback) safe(e.connectedCallback, e)
}
const ceAttr = (e, k, o, v) => {
  const l = e.constructor.observedAttributes
  if (l && e.attributeChangedCallback && l.some(x => lower(x) === k)) safe(e.attributeChangedCallback, e, k, o, v, null)
}
const waits = new Map()
window.customElements = {
  define(n, C) {
    if (defs.has(n)) throw new DOMException("'" + n + "' has already been used", 'NotSupportedError')
    defs.set(n, C)
    for (const e of walkEls(document, x => x.localName === n)) upgrade(e)
    const w = waits.get(n)
    if (w) w.f(C)
  },
  get: n => defs.get(n),
  whenDefined(n) {
    if (defs.has(n)) return Promise.resolve(defs.get(n))
    let w = waits.get(n)
    if (!w) {
      w = {}
      w.p = new Promise(f => {
        w.f = f
      })
      waits.set(n, w)
    }
    return w.p
  },
  upgrade() {},
}
function make(tag, ns) {
  tag = String(tag)
  if (!ns || ns === HTMLNS) tag = tag.toLowerCase()
  if (!/^[a-z_:][^\s\/>]*$/i.test(tag))
    throw new DOMException("The tag name provided ('" + tag + "') is not a valid name.", 'InvalidCharacterError')
  const C = defs.get(tag)
  if (C) {
    const e = new HTMLElement(tag)
    hide(e, '_ce', false)
    upgrade(e)
    return e
  }
  if (
    ns === SVGNS ||
    (!ns &&
      SVG.has(tag) &&
      !T[tag] &&
      !/^(text|image|filter|mask|pattern|symbol|line|rect|circle|g|use|stop|defs)$/.test(tag))
  )
    return new SVGElement(tag, SVGNS)
  return new (T[tag] || HTMLElement)(tag, ns)
}
