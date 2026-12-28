// The DOM Crimson offers to page scripts. The tree lives here; changes go to Blood through flush().
// Record separator \x1e, field separator \x1f.
(function (window) {
'use strict'
const RS = '\x1e', US = '\x1f', rect = __rect, STRIDE = 24, sysRandom = __random, kit = __kit, { hide, below: gather, order, inside, drain } = kit; delete globalThis.__random; delete globalThis.__kit
/* The engine is warmed up beforehand: the clock is set when the page starts (init) */
let now0 = __now(), date0 = Date.now()
const N = []                       // Blood node number -> node
  // Sites (jQuery etc.) recognize built-in functions by their source text; those in this file must look built in
  { const old = Function.prototype.toString, file = Object.getOwnPropertyDescriptor(Function.prototype, 'fileName').get
    const f = { toString() { let n; try { n = file.call(this) } catch (e) {} return n === 'crimson:dom.js' ? 'function ' + (this.name || '') + '() { [native code] }' : old.call(this) } }.toString
    Object.defineProperty(Function.prototype, 'toString', { value: f, writable: true, configurable: true }) }
// Elements whose height was read as 0 before layout: once laid out, 'resize' has them measured again
let laid = 0, blind = new Set(), blindN = 0, blindAt = 0
const missed = e => { if (version !== laid && blind.size < 200 && e._live && (e._n >= known || !rect(e._n, 2))) blind.add(e) }
let out = [], dirty = [], version = 1, tree = 1, known = 0, wantRects = false
let vw = 1000, vh = 700, scrollY_ = 0, hovered = null, focused = null, prevented = false
let running = null                 // document.currentScript
const tidy = x => { x = String(x); return x.includes(RS) || x.includes(US) ? x.replace(/[\x1e\x1f]/g, ' ') : x }
const op = (...a) => out.push(a.map(tidy).join(US))
const keep = (o, k, v) => { if (o[k] === undefined) hide(o, k, v); else o[k] = v }   // hidden cache field
const lower = s => String(s).toLowerCase()
const dash = s => s.startsWith('--') ? s : s === 'cssFloat' ? 'float' : s.replace(/[A-Z]/g, c => '-' + c.toLowerCase()).replace(/^(webkit|moz|ms|o)-/, '-$1-')

// ---- errors, console
const show = (v, deep) => {
  if (typeof v === 'string') return deep ? JSON.stringify(v) : v
  if (typeof v === 'function') return 'ƒ ' + (v.name || '') + '()'
  if (v === null || typeof v !== 'object') return typeof v === 'bigint' ? v + 'n' : String(v)
  if (v instanceof Error) return String(v) + (v.stack ? ' ' + String(v.stack).split('\n')[0].trim() : '')
  if (v instanceof Node) return v.nodeType === 1 ? '<' + v.localName + (v.id ? ' id="' + v.id + '"' : '') + (v.className ? ' class="' + v.className + '"' : '') + '>' : v.nodeType === 3 ? '#text ' + JSON.stringify(v.data.slice(0, 60)) : v.nodeName
  if (deep > 2) return Array.isArray(v) ? '[…]' : '{…}'
  const d = (deep || 0) + 1
  if (Array.isArray(v)) return '(' + v.length + ') [' + v.slice(0, 20).map(x => show(x, d)).join(', ') + (v.length > 20 ? ', …' : '') + ']'
  if (v instanceof Map || v instanceof Set) return v.constructor.name + '(' + v.size + ')'
  let k = []; try { k = Object.keys(v) } catch (e) { return '[nesne]' }
  const n = v.constructor && v.constructor.name
  return (n && n !== 'Object' ? n + ' ' : '') + '{' + k.slice(0, 12).map(x => { try { return x + ': ' + show(v[x], d) } catch (e) { return x + ': ?' } }).join(', ') + (k.length > 12 ? ', …' : '') + '}'
}
const say = (lv, a) => {
  if (typeof a[0] === 'string' && /%[sdifoOc]/.test(a[0])) { let i = 1; a = [a[0].replace(/%([sdifoOc%])/g, (m, c) => c === '%' ? '%' : c === 'c' ? (i++, '') : i < a.length ? show(a[i++]) : m), ...a.slice(i)] }
  op('C', lv, a.map(x => show(x)).join(' ').replace(/\s+/g, ' ').slice(0, 2000))
}
let tap = null                     // remote inspection (inspect.js), if a client is connected
const con = {}
for (const [k, l] of [['log', 0], ['info', 0], ['debug', 0], ['warn', 1], ['error', 2], ['dir', 0], ['table', 0], ['trace', 0]]) con[k] = (...a) => say(l, a)
for (const k of ['group', 'groupCollapsed', 'groupEnd', 'time', 'timeEnd', 'timeLog', 'count', 'clear', 'profile', 'profileEnd']) con[k] = () => {}
con.assert = (c, ...a) => { if (!c) say(2, ['Assertion failed:', ...a]) }
window.console = con
const report = e => {
  const m = e instanceof Error ? show(e) : 'Uncaught ' + show(e)
  let stop = false
  try { const ev = new ErrorEvent('error', { message: String(e), error: e, cancelable: true }); if (typeof window.onerror === 'function') stop = window.onerror(String(e), location.href, 0, 0, e) === true; fire(window, ev); stop = stop || ev.defaultPrevented } catch (x) {}
  if (!stop) { say(2, [m]); if (tap) tap.fail(e) }
}
const safe = (f, t, ...a) => { try { return f.apply(t, a) } catch (e) { if (e && e.message === 'interrupted') throw e; report(e) } }
const unhandled = new Map()
hide(window, '__rejected', (p, r, handled) => { if (handled) unhandled.delete(p); else unhandled.set(p, r) })

// ---- events
class Event {
  constructor(type, o = {}) {
    this.type = String(type); this.bubbles = !!o.bubbles; this.cancelable = !!o.cancelable; this.composed = !!o.composed
    this.target = this.currentTarget = this.srcElement = null; this.eventPhase = 0; this.timeStamp = __now() - now0; this.isTrusted = false; this._p = false; this._s = 0
  }
  get defaultPrevented() { return this._p }
  get returnValue() { return !this._p } set returnValue(v) { if (!v) this.preventDefault() }
  get cancelBubble() { return this._s > 0 } set cancelBubble(v) { if (v) this.stopPropagation() }
  preventDefault() { if (this.cancelable) this._p = true }
  stopPropagation() { if (!this._s) this._s = 1 }
  stopImmediatePropagation() { this._s = 2 }
  composedPath() { return this._path ? this._path.slice() : [] }
  initEvent(t, b, c) { this.type = t; this.bubbles = !!b; this.cancelable = !!c }
}
Object.assign(Event, { NONE: 0, CAPTURING_PHASE: 1, AT_TARGET: 2, BUBBLING_PHASE: 3 })
const evClass = (name, base, fields) => {
  const C = { [name]: class extends base { constructor(t, o = {}) { super(t, o); for (const k in fields) this[k] = o[k] !== undefined ? o[k] : fields[k] } } }[name]
  return window[name] = C
}
window.Event = Event
const CustomEvent = evClass('CustomEvent', Event, { detail: null }); CustomEvent.prototype.initCustomEvent = function (t, b, c, d) { this.initEvent(t, b, c); this.detail = d }
const UIEvent = evClass('UIEvent', Event, { view: null, detail: 0, which: 0 })
const mods = { ctrlKey: false, shiftKey: false, altKey: false, metaKey: false }
const MouseEvent = evClass('MouseEvent', UIEvent, { ...mods, clientX: 0, clientY: 0, pageX: 0, pageY: 0, screenX: 0, screenY: 0, offsetX: 0, offsetY: 0, x: 0, y: 0, movementX: 0, movementY: 0, button: 0, buttons: 0, relatedTarget: null })
for (const k of Object.keys(mods)) MouseEvent.prototype.getModifierState = function (m) { return !!this[m.toLowerCase() + 'Key'] }
const PointerEvent = evClass('PointerEvent', MouseEvent, { pointerId: 1, pointerType: 'mouse', isPrimary: true, width: 1, height: 1, pressure: 0 })
evClass('WheelEvent', MouseEvent, { deltaX: 0, deltaY: 0, deltaMode: 0 })
const KeyboardEvent = evClass('KeyboardEvent', UIEvent, { ...mods, key: '', code: '', keyCode: 0, charCode: 0, location: 0, repeat: false, isComposing: false })
const FocusEvent = evClass('FocusEvent', UIEvent, { relatedTarget: null })
const InputEvent = evClass('InputEvent', UIEvent, { data: null, inputType: 'insertText', isComposing: false })
const ErrorEvent = evClass('ErrorEvent', Event, { message: '', error: null, filename: '', lineno: 0, colno: 0 })
evClass('SubmitEvent', Event, { submitter: null }); evClass('MessageEvent', Event, { data: null, origin: '', source: null, ports: [] }); evClass('ProgressEvent', Event, { lengthComputable: false, loaded: 0, total: 0 })
evClass('PopStateEvent', Event, { state: null }); evClass('HashChangeEvent', Event, { oldURL: '', newURL: '' }); evClass('StorageEvent', Event, { key: null, oldValue: null, newValue: null, url: '' }); evClass('PageTransitionEvent', Event, { persisted: false })
evClass('TransitionEvent', Event, { propertyName: '', elapsedTime: 0 }); evClass('AnimationEvent', Event, { animationName: '', elapsedTime: 0 }); evClass('TouchEvent', UIEvent, { touches: [], targetTouches: [], changedTouches: [] }); evClass('PromiseRejectionEvent', Event, { promise: null, reason: null }); evClass('BeforeUnloadEvent', Event, {}); evClass('ClipboardEvent', Event, { clipboardData: null }); evClass('DragEvent', MouseEvent, { dataTransfer: null })

class EventTarget {
  addEventListener(type, f, o) {
    // A listener that can stop scrolling: only on these pages does the wheel wait for the script's answer (those at window level are passive, as in Chrome)
    if ((type === 'wheel' || type === 'mousewheel') && f && !(o && o.passive) && ((o && o.passive === false) || (this instanceof Element && this !== body))) op('WH')
    const t = this || window
    if (!f) return
    const c = typeof o === 'boolean' ? o : !!(o && o.capture)
    if (o && o.signal) { if (o.signal.aborted) return; o.signal.addEventListener('abort', () => t.removeEventListener(type, f, c)) }
    if (!t._l) hide(t, '_l', new Map())
    let v = t._l.get(type); if (!v) t._l.set(type, v = [])
    if (!v.some(x => x.f === f && x.c === c)) v.push({ f, c, once: !!(o && o.once), dead: false })
  }
  removeEventListener(type, f, o) {
    const t = this || window, v = t._l && t._l.get(type); if (!v) return
    const c = typeof o === 'boolean' ? o : !!(o && o.capture), i = v.findIndex(x => x.f === f && x.c === c)
    if (i >= 0) { v[i].dead = true; t._l.set(type, v.filter((_, k) => k !== i)) }
  }
  dispatchEvent(e) { return fire(this || window, e) }
}
window.EventTarget = EventTarget
const inline = (t, type) => {
  const p = t._on && t._on[type]; if (p) return p
  if (!t._a) return null
  const src = t._a.get('on' + type); if (src === undefined) return null
  if (!t._oc) hide(t, '_oc', {})
  const c = t._oc[type]; if (c && c.src === src) return c.f
  let f = null; try { f = new Function('event', 'with(document){with(this){' + src + '\n}}') } catch (e) { report(e) }
  t._oc[type] = { src, f }; return f
}
const callOn = (t, e, phase) => {
  e.currentTarget = t; e.eventPhase = phase
  if (phase !== 1 && !(t === window && e.type === 'error')) { const h = inline(t, e.type); if (h) { const r = safe(h, t, e); if (r === false) e.preventDefault() } }
  const v = t._l && t._l.get(e.type); if (!v || e._s > 1) return
  for (const x of v) {
    if (x.dead || (phase === 1 && !x.c) || (phase === 3 && x.c)) continue
    if (x.once) t.removeEventListener(e.type, x.f, x.c)
    if (typeof x.f === 'function') safe(x.f, t, e); else if (x.f && x.f.handleEvent) safe(x.f.handleEvent, x.f, e)
    if (e._s > 1) return
  }
}
function fire(t, e) {
  e.target = e.srcElement = t; e._s = 0
  const path = [t]
  if (t instanceof Node) { let p = t; while ((p = p.parentNode || p._host)) path.push(p); if (path[path.length - 1] === document && e.type !== 'load') path.push(window) }
  hide(e, '_path', path)
  for (let i = path.length - 1; i > 0 && !e._s; i--) callOn(path[i], e, 1)
  if (!e._s) callOn(t, e, 2)
  if (e.bubbles) for (let i = 1; i < path.length && !e._s; i++) callOn(path[i], e, 3)
  e.currentTarget = null; e.eventPhase = 0
  return !e._p
}
const ONS = 'click dblclick mousedown mouseup mousemove mouseover mouseout mouseenter mouseleave keydown keyup keypress focus blur change input submit reset load error scroll resize wheel touchstart touchend touchmove contextmenu pointerdown pointerup pointermove select beforeunload unload hashchange popstate message storage pageshow pagehide readystatechange transitionend animationend abort loadend loadstart progress timeout play pause ended canplay DOMContentLoaded'.split(' ')
const handlers = C => { for (const n of ONS) Object.defineProperty(C, 'on' + n, { configurable: true, enumerable: true, get() { const t = this || window; return inline(t, n) || null }, set(f) { const t = this || window; if (!t._on) hide(t, '_on', {}); t._on[n] = typeof f === 'function' ? f : null } }) }

// ---- tree
class NodeList extends Array { static get [Symbol.species]() { return Array } item(i) { return this[i] || null } namedItem(n) { return this.find(x => x.id === n || x.getAttribute('name') === n) || null } }
class HTMLCollection extends NodeList {}
window.NodeList = NodeList; window.HTMLCollection = HTMLCollection
const list = a => { const l = new NodeList(); for (let i = 0; i < a.length; i++) l.push(a[i]); return l }
const mark = (n, f) => { n._d |= f; if (!n._q && n._live) { n._q = true; dirty.push(n) } }
const ids = new Map()              // id -> connected elements
// Scripts can reach an element with an id directly by name: <div id=box> -> box
const named = v => { if (/^[A-Za-z_$][\w$]*$/.test(v) && !(v in window)) Object.defineProperty(Object.getPrototypeOf(window), v, { configurable: true, enumerable: false, get() { const l = ids.get(v); return l && l[0] || undefined }, set(x) { Object.defineProperty(window, v, { value: x, writable: true, enumerable: true, configurable: true }) } }) }
const idAdd = (e, v) => { if (!v) return; if (!ids.has(v)) named(v); const l = ids.get(v); if (l) l.push(e); else ids.set(v, [e]) }
const idDel = (e, v) => { const l = ids.get(v); if (!l) return; const i = l.indexOf(e); if (i >= 0) l.splice(i, 1); if (!l.length) ids.delete(v) }
const born = []                    // newly connected scripts, custom elements
const enter = n => {
  const st = [n]
  while (st.length) {
    const x = st.pop(); if (x._live) continue
    x._live = true
    if (x._n < 0 || x._d) { x._q = true; dirty.push(x) }
    if (x._a) {
      const id = x._a.get('id'); if (id) idAdd(x, id)
      idxAdd(x)
      if (x.localName === 'script' ? !x._ran : (x.localName === 'link' || x.localName === 'style' || x.localName.includes('-') || x._ce)) born.push(x)
    }
    if (x._k) for (let i = x._k.length - 1; i >= 0; i--) st.push(x._k[i])
  }
}
const leave = n => {
  const st = [n]
  while (st.length) {
    const x = st.pop(); if (!x._live) continue
    x._live = false; x._q = false
    if (x._a) { const id = x._a.get('id'); if (id) idDel(x, id); idxDel(x); if (x._ce && x.disconnectedCallback) safe(x.disconnectedCallback, x); if (x.localName === 'style') op('V', x._n, '') }
    if (x === focused) focused = null
    if (x._k) for (const k of x._k) st.push(k)
  }
}
const settle = () => {             // runs the connected scripts
  while (born.length) {
    const x = born.shift(); if (!x._live) continue
    if (x.localName === 'script') runScript(x)
    else if (x.localName === 'link') sheetLink(x)
    else if (x.localName === 'style') { x._css = true; fakeLoad(x) }
    else upgrade(x)
  }
}
const observers = new Set()
const record = (type, target, o) => {
  if (!observers.size) return
  for (const m of observers) for (const w of m._t) {
    const opt = w.o
    if (w.n !== target && !(opt.subtree && w.n.contains(target))) continue
    if (type === 'childList' ? !opt.childList : type === 'attributes' ? !(opt.attributes || (opt.attributes === undefined && (opt.attributeFilter || opt.attributeOldValue))) || (opt.attributeFilter && !opt.attributeFilter.includes(o.attributeName)) : !opt.characterData) continue
    m._r.push({ type, target, addedNodes: new NodeList(), removedNodes: new NodeList(), previousSibling: null, nextSibling: null, attributeName: null, oldValue: null, ...o })
    if (!m._w) { m._w = true; queueMicrotask(() => { m._w = false; const r = m._r; m._r = []; if (r.length) safe(m._f, m, r, m) }) }
    break
  }
}
class MutationObserver { constructor(f) { this._f = f; this._t = []; this._r = [] } observe(n, o) { this._t = this._t.filter(x => x.n !== n); this._t.push({ n, o: o || {} }); observers.add(this) } disconnect() { this._t = []; this._r = []; observers.delete(this) } takeRecords() { const r = this._r; this._r = []; return r } }
window.MutationObserver = window.WebKitMutationObserver = MutationObserver

class Node extends EventTarget {
  constructor() { super(); hide(this, '_n', -1); hide(this, '_d', 0); hide(this, '_q', false); hide(this, '_live', false); hide(this, '_p', null); hide(this, '_i', 0); hide(this, '_l', null) }
  get parentNode() { return this._p }
  get parentElement() { return this._p && this._p.nodeType === 1 ? this._p : null }
  get childNodes() { return this._k || (hide(this, '_k', new NodeList()), this._k) }
  get firstChild() { return (this._k && this._k[0]) || null }
  get lastChild() { return (this._k && this._k[this._k.length - 1]) || null }
  get _at() { const k = this._p._k; if (k[this._i] !== this) this._i = k.indexOf(this); return this._i }
  get nextSibling() { return (this._p && this._p._k[this._at + 1]) || null }
  get previousSibling() { return (this._p && this._p._k[this._at - 1]) || null }
  get isConnected() { return this._live }
  get ownerDocument() { return this === document ? null : document }
  get baseURI() { return base() }
  get nodeValue() { return null } set nodeValue(v) {}
  get textContent() { if (this._tv === words) return this._tx; const s = this._text(); if (this._k && this._k.length) { keep(this, '_tv', words); keep(this, '_tx', s) } return s }
  _text() { let s = ''; const st = [this]; while (st.length) { const x = st.pop(); if (x.nodeType === 3) s += x._t; else if (x._k) for (let i = x._k.length - 1; i >= 0; i--) st.push(x._k[i]) } return s }
  set textContent(v) { this.replaceChildren(...(v === null || v === undefined || v === '' ? [] : [new Text(v)])) }
  hasChildNodes() { return !!(this._k && this._k.length) }
  contains(n) { while (n) { if (n === this) return true; n = n._p } return false }
  getRootNode() { let n = this; while (n._p) n = n._p; return n }
  isSameNode(n) { return n === this }
  isEqualNode(n) { return n === this || (!!n && n.nodeType === this.nodeType && (this.outerHTML || this._t) === (n.outerHTML || n._t)) }
  normalize() {}
  compareDocumentPosition(b) {
    if (b === this) return 0
    const up = n => { const r = []; while (n) { r.unshift(n); n = n._p } return r }, x = up(this), y = up(b)
    if (x[0] !== y[0]) return 1 | 32 | 4
    let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++
    if (i === x.length) return 20; if (i === y.length) return 10
    return x[i]._at < y[i]._at ? 4 : 2
  }
  _put(n, at) {
    if (!(n instanceof Node)) throw new TypeError('Failed to insert: parameter is not a Node')
    const add = n.nodeType === 11 ? n._k ? n._k.slice() : [] : [n]
    if (n.contains(this)) throw new DOMException('The new child element contains the parent.', 'HierarchyRequestError')
    let before = at || null
    if (before && before._p !== this) throw new DOMException('The node before which the new node is to be inserted is not a child of this node.', 'NotFoundError')
    if (before === n) before = n.nextSibling
    for (const x of add) if (x._p) x._p._cut(x)
    const k = this.childNodes; let i = before ? before._at : k.length
    if (i === k.length) for (const x of add) { x._i = k.length; k.push(x) } else k.splice(i, 0, ...add)
    for (const x of add) x._p = this
    version++; tree++; words++; mark(this, 2)
    if (this._live) for (const x of add) enter(x)
    if (add.length) record('childList', this, { addedNodes: list(add), previousSibling: k[i - 1] || null, nextSibling: before })
    if (this.localName === 'style' && this._live) mark(this, 8)
    if (this._live && !settling) { settling = true; try { settle() } finally { settling = false } }
    return n
  }
  _cut(n) {
    const i = n._at, k = this._k; k.splice(i, 1); n._p = null; version++; tree++; words++; mark(this, 2)
    if (n._live) leave(n)
    record('childList', this, { removedNodes: list([n]), previousSibling: k[i - 1] || null, nextSibling: k[i] || null })
  }
  appendChild(n) { return this._put(n, null) }
  insertBefore(n, b) { return this._put(n, b) }
  removeChild(n) { if (!n || n._p !== this) throw new DOMException('The node to be removed is not a child of this node.', 'NotFoundError'); this._cut(n); return n }
  replaceChild(n, o) { const b = o.nextSibling; this.removeChild(o); this._put(n, b === n ? n.nextSibling : b); return o }
  cloneNode(deep) {
    let c
    if (this.nodeType === 3) return new Text(this._t)
    if (this.nodeType === 8) return new Comment(this._t)
    if (this.nodeType === 11) c = new DocumentFragment(); else { c = make(this.localName, this._ns); for (const [k, v] of this._a) c._a.set(k, v); if (this._v !== undefined) c._v = this._v; if (this._c !== undefined) c._c = this._c; if (this._ran) c._ran = true; if (this._tpl && deep) c._tpl = this._tpl.cloneNode(true) }
    if (deep && this._k) for (const x of this._k) c.appendChild(x.cloneNode(true))
    return c
  }
}
let settling = false
/* Grows whenever text or the tree changes: version of the textContent cache */
let words = 0
Object.assign(Node, { ELEMENT_NODE: 1, TEXT_NODE: 3, COMMENT_NODE: 8, DOCUMENT_NODE: 9, DOCUMENT_FRAGMENT_NODE: 11, DOCUMENT_POSITION_DISCONNECTED: 1, DOCUMENT_POSITION_PRECEDING: 2, DOCUMENT_POSITION_FOLLOWING: 4, DOCUMENT_POSITION_CONTAINS: 8, DOCUMENT_POSITION_CONTAINED_BY: 16 }); Object.assign(Node.prototype, { ELEMENT_NODE: 1, TEXT_NODE: 3, COMMENT_NODE: 8, DOCUMENT_NODE: 9, DOCUMENT_FRAGMENT_NODE: 11 })
class CharacterData extends Node {
  constructor(t) { super(); hide(this, '_t', t === undefined ? '' : String(t)) }
  get data() { return this._t } set data(v) { const old = this._t; this._t = v === null ? '' : String(v); version++; words++; mark(this, 4); if (this._p && this._p.localName === 'style') mark(this._p, 8); record('characterData', this, { oldValue: old }) }
  get nodeValue() { return this._t } set nodeValue(v) { this.data = v }
  get textContent() { return this._t } set textContent(v) { this.data = v }
  get length() { return this._t.length }
  appendData(s) { this.data += s } deleteData(o, c) { this.data = this._t.slice(0, o) + this._t.slice(o + c) } insertData(o, s) { this.data = this._t.slice(0, o) + s + this._t.slice(o) } replaceData(o, c, s) { this.data = this._t.slice(0, o) + s + this._t.slice(o + c) } substringData(o, c) { return this._t.substr(o, c) }
  splitText(o) { const t = new Text(this._t.slice(o)); this.data = this._t.slice(0, o); if (this._p) this._p.insertBefore(t, this.nextSibling); return t }
}
class Text extends CharacterData { get nodeType() { return 3 } get nodeName() { return '#text' } get wholeText() { return this._t } }
class Comment extends CharacterData { get nodeType() { return 8 } get nodeName() { return '#comment' } }

// ---- selectors
const esc = s => s.replace(/\\([0-9a-f]{1,6} ?|.)/gi, (m, c) => /^[0-9a-f]/i.test(c) ? String.fromCodePoint(parseInt(c, 16)) : c)
const selCache = new Map()
const elIndex = (e, last, tag) => { const k = e._p && e._p._k; if (!k) return 1; let n = 0; if (last) for (let i = k.length - 1; i >= 0; i--) { const x = k[i]; if (x.nodeType === 1 && (!tag || x.localName === tag)) { n++; if (x === e) return n } } else for (const x of k) if (x.nodeType === 1 && (!tag || x.localName === tag)) { n++; if (x === e) return n } return n }
const nth = s => { s = s.trim().toLowerCase(); if (s === 'odd') return [2, 1]; if (s === 'even') return [2, 0]; const m = /^([+-]?\d*)n\s*(?:([+-])\s*(\d+))?$/.exec(s); if (m) return [m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : +m[1], m[3] ? +(m[2] + m[3]) : 0]; if (!/^[+-]?\d+$/.test(s)) throw 0; return [0, +s] }
const nthOk = ([a, b], i) => a === 0 ? i === b : (i - b) / a >= 0 && (i - b) % a === 0
const visibleParts = s => { const r = []; let d = 0, q = '', a = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = '' } else if (c === '\\') i++; else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (c === ',' && !d) { r.push(s.slice(a, i)); a = i + 1 } } r.push(s.slice(a)); return r }
function compile(sel) {
  let c = selCache.get(sel); if (c) return c
  try { c = visibleParts(sel).map(one) } catch (e) { if (e && e.message === 'interrupted') throw e; throw new DOMException("'" + sel + "' is not a valid selector.", 'SyntaxError') }
  if (selCache.size > 800) selCache.clear()
  selCache.set(sel, c); return c
}
function one(s) {                  // [{tests, comb}] right to left
  s = s.trim(); if (!s) throw 0
  const seq = []; let cur = { t: [], comb: '' }, i = 0
  const name = () => { const m = /^(?:\\[0-9a-f]{1,6} ?|\\.|[\w\u0080-\uffff-])+/i.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return esc(m[0]) }
  const args = () => { let d = 1, a = ++i, q = ''; for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = '' } else if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')' && !--d) return s.slice(a, i++) } throw 0 }
  while (i < s.length) {
    const c = s[i]
    if (/[\s>+~]/.test(c)) { const m = /^\s*([>+~]?)\s*/.exec(s.slice(i)); i += m[0].length; if (i >= s.length) throw 0; if (!cur.t.length && !(seq.length === 0 && m[1])) throw 0; seq.push(cur); cur = { t: [], comb: m[1] || ' ' }; continue }
    if (c === '*') { i++; cur.t.push(() => true) }
    else if (c === '#') { i++; const v = name(); cur.id = v; cur.t.push(e => e._a.get('id') === v) }
    else if (c === '.') { i++; const v = name(); cur.cls = v; cur.t.push(e => hasClass(e, v)) }
    else if (c === '[') {
      const m = /^\[\s*([\w:|\u0080-\uffff-]+)\s*(?:([~|^$*]?=)\s*(?:"((?:\\.|[^"])*)"|'((?:\\.|[^'])*)'|((?:\\.|[^\]\s])+))\s*([is])?\s*)?\]/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length
      const k = m[1].toLowerCase(), o = m[2]; if (k !== 'style' && k !== 'class' && k !== 'id') cur.at = k; let v = m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : m[5]; if (v !== undefined) v = esc(v)
      const ci = m[6] === 'i' || (o === '=' && k === 'type'); if (ci && v) v = v.toLowerCase()
      const g = e => { const x = attr(e, k); return x === null ? null : ci ? x.toLowerCase() : x }
      cur.t.push(!o ? e => attr(e, k) !== null : o === '=' ? e => g(e) === v : o === '~=' ? e => { const x = g(e); return x !== null && x.split(/\s+/).includes(v) } : o === '|=' ? e => { const x = g(e); return x !== null && (x === v || x.startsWith(v + '-')) } : o === '^=' ? e => { const x = g(e); return !!v && x !== null && x.startsWith(v) } : o === '$=' ? e => { const x = g(e); return !!v && x !== null && x.endsWith(v) } : e => { const x = g(e); return !!v && x !== null && x.includes(v) })
    } else if (c === ':') {
      i++; if (s[i] === ':') { i++; name(); cur.t.push(() => false); continue }
      const p = name().toLowerCase(), a = s[i] === '(' ? args() : null
      const fn = ['checked', 'disabled', 'enabled']
      if (p === 'not' || p === 'is' || p === 'where' || p === 'matches' || p === '-webkit-any') { const q = compile(a); cur.t.push(p === 'not' ? (e, r) => !test(q, e, r) : (e, r) => test(q, e, r)) }
      else if (p === 'has') { const q = visibleParts(a).map(x => one(/^\s*[>+~]/.test(x) ? ':scope ' + x : ':scope ' + x)); cur.t.push(e => { const w = /^\s*[+~]/.test(a) ? e._p : e; return w && find(q, w, true, e).length > 0 }) }
      else if (p.startsWith('nth-')) { const of = p.endsWith('of-type'), last = p.includes('last'), f = nth(a.split(/\sof\s/)[0]); cur.t.push(e => nthOk(f, elIndex(e, last, of && e.localName))) }
      else if (a !== null && p !== 'lang' && p !== 'dir') throw 0
      else cur.t.push(({
        'first-child': e => elIndex(e) === 1, 'last-child': e => elIndex(e, true) === 1, 'only-child': e => elIndex(e) === 1 && elIndex(e, true) === 1,
        'first-of-type': e => elIndex(e, false, e.localName) === 1, 'last-of-type': e => elIndex(e, true, e.localName) === 1, 'only-of-type': e => elIndex(e, false, e.localName) === 1 && elIndex(e, true, e.localName) === 1,
        checked: e => e.localName === 'option' ? e.selected : !!e.checked, disabled: e => e._a.has('disabled'), enabled: e => /^(input|button|select|textarea|option|fieldset)$/.test(e.localName) && !e._a.has('disabled'), required: e => e._a.has('required'), optional: e => !e._a.has('required'),
        empty: e => !e._k || !e._k.some(x => x.nodeType !== 8), root: e => e === html, scope: (e, r) => e === (r || html), hover: e => !!hovered && e.contains(hovered), active: () => false, focus: e => e === focused, 'focus-within': e => !!focused && e.contains(focused), 'focus-visible': e => e === focused, target: e => !!location.hash && e.id === location.hash.slice(1),
        link: e => e.localName === 'a' && e._a.has('href'), 'any-link': e => e.localName === 'a' && e._a.has('href'), visited: () => false, 'placeholder-shown': e => e._a.has('placeholder') && !e.value, valid: () => true, invalid: () => false, 'read-only': e => e._a.has('readonly'), defined: e => !e.localName.includes('-') || !!e._ce, lang: () => true, dir: () => true, fullscreen: () => false, open: e => e._a.has('open'), indeterminate: e => !!e.indeterminate, autofill: () => false, before: () => false, after: () => false,
      })[p] || (() => { throw 0 })())
    } else { const v = name().toLowerCase(); cur.tag = v; cur.t.unshift(e => e.localName === v) }
  }
  if (!cur.t.length) throw 0
  seq.push(cur); return seq
}
const okOne = (c, e, r) => { for (const t of c.t) if (!t(e, r)) return false; return true }
function back(seq, i, e, r) {
  if (i < 0) return true
  const comb = seq[i + 1].comb, c = seq[i]
  if (!c.t.length) return comb === '>' ? e._p === r : true
  if (comb === '>') { const p = e.parentElement; return !!p && okOne(c, p, r) && back(seq, i - 1, p, r) }
  if (comb === '+') { const p = e.previousElementSibling; return !!p && okOne(c, p, r) && back(seq, i - 1, p, r) }
  if (comb === '~') { let p = e; while ((p = p.previousElementSibling)) if (okOne(c, p, r) && back(seq, i - 1, p, r)) return true; return false }
  let p = e; while ((p = p.parentElement)) if (okOne(c, p, r) && back(seq, i - 1, p, r)) return true; return false
}
const test = (q, e, r) => { for (const s of q) { const l = s.length - 1; if (okOne(s[l], e, r) && back(s, l - 1, e, r)) return true } return false }
// The unit's index key with the fewest candidates; '' if none
const keyOf = l => {
  let k = '', n = Infinity
  const see = x => { const m = listOf(x).length; if (m < n) { n = m; k = x } }
  if (l.cls) see('.' + l.cls); if (l.tag) see(l.tag)
  if (l.at && n > 8 && idxAttr(l.at)) see('[' + l.at)
  return k
}
function find(q, root, first, scope) {
  const res = new NodeList(), sc = scope || (root === document ? null : root)
  if (q.length === 1) { const l = q[0][q[0].length - 1]; if (l.id && root._live) { const c = ids.get(l.id) || []; for (const e of c) if (e !== root && root.contains(e) && test(q, e, sc)) { res.push(e); if (first) break } return res } }
  if (root._live) {
    const keys = []; for (const p of q) { const l = p[p.length - 1], k = keyOf(l); if (!k) break; keys.push(k) }
    if (keys.length === q.length) {
      if (q.length === 1) {
        const p = q[0], bare = p.length === 1 && p[0].t.length === 1 && (p[0].cls || p[0].tag), a = listOf(keys[0]), all = root === document
        // If a part required above doesn't exist the result is empty; if there is one, only what is below it is looked at
        if (p.length > 1 && a.length > 4) {
          let only = null
          for (let i = p.length - 2; i >= 0; i--) {
            const cb = p[i + 1].comb; if (cb !== ' ' && cb !== '>') break
            const l = p[i], o = l.id ? ids.get(l.id) || NONE : l.cls || l.tag ? listOf(l.cls ? '.' + l.cls : l.tag) : null
            if (!o) continue
            if (!o.length) return res
            if (o.length === 1) { only = o[0]; break }
          }
          if (only) {
            const top = all || inside(root, only) ? only : root === only || inside(only, root) ? root : null; if (!top) return res
            for (let i = spot(a, top), m = a.length; i < m; i++) { const e = a[i]; if (!inside(top, e)) break; if (test(q, e, sc)) { res.push(e); if (first) return res } }
            return res
          }
        }
        // ".sidebar .icon" on the document: goes from the few outer ones inward instead of walking every candidate's ancestors
        if (all && p.length === 2 && p[1].comb === ' ' && p[0].t.length && (p[0].cls || p[0].tag)) {
          const o = listOf(p[0].cls ? '.' + p[0].cls : p[0].tag)
          if (o.length * 4 < a.length) {
            let was = null
            for (const d of o) {
              if (was && inside(was, d) || !okOne(p[0], d, sc)) continue
              was = d
              for (let i = spot(a, d), m = a.length; i < m && inside(d, a[i]); i++) if (p[1].t.length === 1 || okOne(p[1], a[i], sc)) { res.push(a[i]); if (first) return res }
            }
            return res
          }
        }
        for (let i = all ? 0 : spot(a, root), m = a.length; i < m; i++) { const e = a[i]; if (!all && !inside(root, e)) break; if (bare || test(q, e, sc)) { res.push(e); if (first) return res } }
        return res
      }
      let total = 0; const lists = keys.map(k => under(root, k)); for (const x of lists) total += x.length
      if (total < 600) {
        const hit = new Set(); for (let j = 0; j < q.length; j++) { const one = [q[j]], a = lists[j]; for (let i = 0, m = a.length; i < m; i++) if (!hit.has(a[i]) && test(one, a[i], sc)) hit.add(a[i]) }
        const v = [...hit]; if (v.length > 1) v.sort(order); for (const e of v) { res.push(e); if (first) break } return res
      }
    }
  }
  const a = below(root)
  for (let i = 0, m = a.length; i < m; i++) if (test(q, a[i], sc)) { res.push(a[i]); if (first) return res }
  return res
}
const parentish = {
  querySelector(s) { return find(compile(String(s)), this, true)[0] || null },
  querySelectorAll(s) { return find(compile(String(s)), this, false) },
  getElementsByTagName(t) { return byTag(this, lower(t)) },
  getElementsByTagNameNS(ns, t) { return this.getElementsByTagName(t) },
  getElementsByClassName(c) { const v = String(c).trim().split(/\s+/); if (v.length === 1) return byClass(this, v[0]); return walkEls(this, e => v.every(x => hasClass(e, x))) },
  append(...a) { for (const x of a) this.appendChild(x instanceof Node ? x : new Text(x)) },
  prepend(...a) { const f = this.firstChild; for (const x of a) this.insertBefore(x instanceof Node ? x : new Text(x), f) },
  replaceChildren(...a) { while (this._k && this._k.length) this._cut(this._k[this._k.length - 1]); this.append(...a) },
}
const parentGet = {
  children() { if (this._cv !== version) { hide(this, '_cv', version); const c = new HTMLCollection(); if (this._k) for (const x of this._k) if (x.nodeType === 1) c.push(x); hide(this, '_cc', c) } return this._cc },
  childElementCount() { return this.children.length }, firstElementChild() { return this.children[0] || null }, lastElementChild() { const c = this.children; return c[c.length - 1] || null },
}
const mixParent = P => { for (const k in parentish) hide(P, k, parentish[k]); for (const k in parentGet) Object.defineProperty(P, k, { get: parentGet[k], configurable: true, enumerable: true }) }
// Elements below the root in document order; kept until the tree changes
const below = r => {
  if (r._bv === tree && r._live) return r._bl
  const res = new HTMLCollection()
  if (r._k) gather(r._k, res)
  if (r._live) { hide(r, '_bv', tree); hide(r, '_bl', res) }
  return res
}
const walkEls = (r, f) => { const res = new HTMLCollection(), a = below(r); for (let i = 0, m = a.length; i < m; i++) if (f(a[i])) res.push(a[i]); return res }
// Tag and class index: elements of the document in document order. When the tree changes only the changed elements are processed.
// a: sorted list, n: new ones not placed yet, x: ones to remove, v: document-wide result
const idx = new Map(), NONE = []
const idxPut = (k, e) => { let L = idx.get(k); if (!L) idx.set(k, L = { a: [], n: new Set(), x: new Set(), v: null }); L.n.add(e); L.v = null }
const idxCut = (k, e) => { const L = idx.get(k); if (!L) return; if (!L.n.delete(e)) L.x.add(e); L.v = null }
// Class text -> index keys; the same texts repeat a lot
const keyMemo = new Map()
const keysOf = v => { if (!v) return NONE; let k = keyMemo.get(v); if (!k) { if (keyMemo.size > 5000) keyMemo.clear(); keyMemo.set(v, k = [...new Set(v.split(/\s+/).filter(Boolean))].map(x => '.' + x)) } return k }
// An attribute index is kept only for names that are searched (with the key '[name')
const byAttr = new Set()
const idxAttr = k => {
  if (byAttr.has(k)) return true
  if (byAttr.size >= 60) return false
  if (!indexed) idxAll()
  byAttr.add(k); const L = { a: [], n: new Set(), x: new Set(), v: null }, a = below(document)
  for (let i = 0, m = a.length; i < m; i++) if (a[i]._a.has(k)) L.a.push(a[i])
  idx.set('[' + k, L); return true
}
// The index is built at the first search
let indexed = false
const idxAdd = e => { if (!indexed) return; idxPut(e.localName, e); for (const k of keysOf(e._a.get('class'))) idxPut(k, e); for (const k of byAttr) if (e._a.has(k)) idxPut('[' + k, e) }
const idxDel = e => { if (!indexed) return; idxCut(e.localName, e); for (const k of keysOf(e._a.get('class'))) idxCut(k, e); for (const k of byAttr) if (e._a.has(k)) idxCut('[' + k, e) }
const idxCls = (e, old) => { if (!indexed || !e._live) return; const o = keysOf(old), c = keysOf(e._a.get('class')); if (o === c) return; for (const k of o) if (!c.includes(k)) idxCut(k, e); for (const k of c) if (!o.includes(k)) idxPut(k, e) }
const idxAll = () => {
  indexed = true
  const put = (k, e) => { const L = idx.get(k); if (L) L.a.push(e); else idx.set(k, { a: [e], n: new Set(), x: new Set(), v: null }) }
  const a = below(document)
  for (let i = 0, m = a.length; i < m; i++) { const e = a[i]; put(e.localName, e); for (const k of keysOf(e._a.get('class'))) put(k, e) }
}
// The first place in order after e
const spot = (a, e) => { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; if (order(a[m], e) > 0) h = m; else l = m + 1 } return l }
const listOf = k => {
  if (!indexed) idxAll()
  const L = idx.get(k); if (!L) return NONE
  if (L.x.size) { const x = L.x; L.a = L.a.filter(e => !x.has(e)); L.x = new Set() }
  if (L.n.size) {
    const n = [...L.n]; L.n = new Set()
    for (let i = 1; i < n.length; i++) if (order(n[i - 1], n[i]) > 0) { n.sort(order); break }
    const a = L.a
    if (!a.length) L.a = n
    else if (order(a[a.length - 1], n[0]) < 0) for (const e of n) a.push(e)
    else if (n.length < 8) for (const e of n) a.splice(spot(a, e), 0, e)
    else { const m = []; let i = 0, j = 0; while (i < a.length && j < n.length) m.push(order(a[i], n[j]) < 0 ? a[i++] : n[j++]); while (i < a.length) m.push(a[i++]); while (j < n.length) m.push(n[j++]); L.a = m }
  }
  return L.a
}
// those below r are adjacent in the array
const under = (r, k) => {
  const a = listOf(k)
  if (r === document) { const L = idx.get(k); if (!L) return new HTMLCollection(); if (!L.v) { L.v = new HTMLCollection(); for (let i = 0, m = a.length; i < m; i++) L.v[i] = a[i] } return L.v }
  const res = new HTMLCollection(); let n = 0
  for (let i = spot(a, r), m = a.length; i < m && inside(r, a[i]); i++) res[n++] = a[i]
  return res
}
const byClass = (r, c) => r._live ? under(r, '.' + c) : walkEls(r, e => hasClass(e, c))
const byTag = (r, t) => t === '*' ? below(r) : r._live ? under(r, t) : walkEls(r, e => e.localName === t)
const childish = {
  remove() { if (this._p) this._p._cut(this) },
  before(...a) { for (const x of a) this._p.insertBefore(x instanceof Node ? x : new Text(x), this) },
  after(...a) { const n = this.nextSibling; for (const x of a) this._p.insertBefore(x instanceof Node ? x : new Text(x), n) },
  replaceWith(...a) { const p = this._p; if (!p) return; const n = this.nextSibling; p._cut(this); for (const x of a) p.insertBefore(x instanceof Node ? x : new Text(x), n) },
}
const sib = (e, d) => { if (!e._p) return null; const k = e._p._k; let i = e._at + d; while (k[i]) { if (k[i].nodeType === 1) return k[i]; i += d } return null }
const mixChild = P => { for (const k in childish) hide(P, k, childish[k]); Object.defineProperty(P, 'nextElementSibling', { get() { return sib(this, 1) }, configurable: true }); Object.defineProperty(P, 'previousElementSibling', { get() { return sib(this, -1) }, configurable: true }) }
mixChild(CharacterData.prototype)
class DocumentFragment extends Node { get nodeType() { return 11 } get nodeName() { return '#document-fragment' } getElementById(i) { return walkEls(this, e => e.id === i)[0] || null } }
mixParent(DocumentFragment.prototype)

// ---- attributes, class, style
const classes = e => { const v = e._a.get('class') || ''; if (e._cs !== v) { hide(e, '_cs', v); hide(e, '_cl', v ? new Set(v.split(/\s+/).filter(Boolean)) : new Set()) } return e._cl }
const hasClass = (e, c) => e._a.has('class') && classes(e).has(c)
class DOMTokenList {
  constructor(e, k) { hide(this, '_e', e); hide(this, '_n', k) }
  get _s() { return new Set((attr(this._e, this._n) || '').split(/\s+/).filter(Boolean)) }
  _w(s) { this._e.setAttribute(this._n, [...s].join(' ')) }
  get length() { return this._s.size } get value() { return attr(this._e, this._n) || '' } set value(v) { this._e.setAttribute(this._n, v) }
  item(i) { return [...this._s][i] || null } contains(c) { return this._n === 'class' ? hasClass(this._e, String(c)) : this._s.has(String(c)) }
  add(...a) { const s = this._s, n = s.size; for (const c of a) for (const x of String(c).split(/\s+/)) if (x) s.add(x); if (s.size !== n) this._w(s) }
  remove(...a) { const s = this._s, n = s.size; for (const c of a) s.delete(String(c)); if (s.size !== n) this._w(s) }
  toggle(c, f) { const h = this.contains(c); if (f === undefined ? h : !f) { if (h) this.remove(c); return false } if (!h) this.add(c); return true }
  replace(a, b) { const s = [...this._s], i = s.indexOf(a); if (i < 0) return false; s[i] = b; this._w(new Set(s)); return true }
  supports() { return true } forEach(f, t) { [...this._s].forEach((x, i) => f.call(t, x, i, this)) } keys() { return [...this._s].keys() } values() { return this._s.values() } entries() { return [...this._s].entries() } [Symbol.iterator]() { return this._s.values() } toString() { return this.value }
}
window.DOMTokenList = DOMTokenList
const attr = (e, k) => { if (k === 'style' && e._sd) styleOut(e); const v = e._a.get(k); return v === undefined ? null : v }
const styleOut = e => { e._sd = false; let s = ''; for (const [k, v] of e._st) s += (s ? ' ' : '') + k + ': ' + v + ';'; if (s || e._a.has('style')) e._a.set('style', s) }
const styleIn = e => { const m = new Map(), v = e._a.get('style') || ''; for (const d of v.split(/;(?![^(]*\))/)) { const i = d.indexOf(':'); if (i > 0) { const k = d.slice(0, i).trim(); m.set(k.startsWith('--') ? k : k.toLowerCase(), d.slice(i + 1).trim()) } } return m }
class CSSStyleDeclaration {
  constructor(e) { hide(this, '_e', e) }
  get _m() { const e = this._e; if (!e._st) hide(e, '_st', styleIn(e)); return e._st }
  _w() { const e = this._e; hide(e, '_sd', true); version++; mark(e, 1); record('attributes', e, { attributeName: 'style' }) }
  getPropertyValue(k) { const v = this._m.get(dash(k)); return v === undefined ? sideOf(this._m, dash(k)) : v.replace(/\s*!important$/, '') }
  getPropertyPriority(k) { return /!important$/.test(this._m.get(dash(k)) || '') ? 'important' : '' }
  setProperty(k, v, p) { k = dash(String(k)); v = v === null || v === undefined ? '' : String(v).trim(); if (!v) { this.removeProperty(k); return } if (p) v += ' !important'; if (this._m.get(k) === v || (NUMERIC.test(k) && /^-?[\d.]*[1-9][\d.]*$/.test(v)) || /NaN|undefined/.test(v)) return; this._m.set(k, v); this._w() }
  removeProperty(k) { k = dash(k); const o = this.getPropertyValue(k); if (this._m.delete(k)) this._w(); return o }
  get cssText() { return attr(this._e, 'style') || '' } set cssText(v) { this._e.setAttribute('style', v) }
  get length() { return this._m.size } item(i) { return [...this._m.keys()][i] || '' } get parentRule() { return null }
}
const NUMERIC = /^(width|height|top|left|right|bottom|margin.*|padding.*|(min|max)-(width|height)|font-size)$/
const sideOf = (m, k) => { const x = /^(margin|padding)-(top|right|bottom|left)$/.exec(k); if (!x || !m.has(x[1])) return ''; const v = m.get(x[1]).split(/\s+/), i = ['top', 'right', 'bottom', 'left'].indexOf(x[2]); return v[i] || (i === 3 ? v[1] : i === 2 ? v[0] : undefined) || v[0] }
const vendor = /^(webkit|Webkit|Moz|moz|ms|O)[A-Z]|^-(webkit|moz|ms|o)-/
const styleProxy = {
  get(t, k) { if (typeof k === 'symbol' || k in t) { const v = t[k]; return typeof v === 'function' ? v.bind(t) : v } if (/^\d+$/.test(k)) return t.item(+k); return vendor.test(k) && !t._m.has(dash(k)) ? undefined : t.getPropertyValue(k) },
  set(t, k, v) { if (k === 'cssText') t.cssText = v; else if (typeof k === 'string') t.setProperty(k, v); return true },
  has(t, k) { return typeof k === 'string' && (k in t || !vendor.test(k)) }, deleteProperty(t, k) { t.removeProperty(k); return true }, ownKeys(t) { return Reflect.ownKeys(t) },
}
window.CSSStyleDeclaration = CSSStyleDeclaration
const HTMLNS = 'http://www.w3.org/1999/xhtml', SVGNS = 'http://www.w3.org/2000/svg'
const SVG = new Set('svg path g use circle rect line polygon polyline ellipse defs symbol lineargradient radialgradient stop clippath mask text tspan image pattern filter'.split(' '))

class Attr { constructor(e, k) { hide(this, 'ownerElement', e); this.name = k } get localName() { return this.name } get nodeName() { return this.name } get nodeType() { return 2 } get specified() { return true } get value() { return attr(this.ownerElement, this.name) } set value(v) { this.ownerElement.setAttribute(this.name, v) } get nodeValue() { return this.value } set nodeValue(v) { this.value = v } get textContent() { return this.value } }
class NamedNodeMap extends Array { static get [Symbol.species]() { return Array } getNamedItem(k) { return this.find(x => x.name === lower(k)) || null } removeNamedItem(k) { this._e.removeAttribute(k) } setNamedItem(a) { this._e.setAttribute(a.name, a.value) } item(i) { return this[i] || null } }
class Element extends Node {
  constructor(tag, ns) { super(); if (tag === undefined && upgrading) return upgrading; hide(this, 'localName', tag || ceName(new.target) || 'div'); hide(this, '_ns', ns || (SVG.has(tag) && tag !== 'text' && tag !== 'image' && tag !== 'filter' ? SVGNS : HTMLNS)); hide(this, '_a', new Map()) }
  get nodeType() { return 1 } get namespaceURI() { return this._ns } get prefix() { return null }
  get tagName() { return this._ns === HTMLNS ? this.localName.toUpperCase() : this.localName } get nodeName() { return this.tagName }
  getAttribute(k) { return attr(this, lower(k)) }
  getAttributeNS(n, k) { return attr(this, lower(k)) }
  hasAttribute(k) { return attr(this, lower(k)) !== null } hasAttributeNS(n, k) { return this.hasAttribute(k) } hasAttributes() { return this._a.size > 0 }
  getAttributeNames() { return [...this._a.keys()] }
  get attributes() {   // the same list is returned as long as the names stay; values are live
    let r = this._al; if (r && r.length === this._a.size) { let i = 0; for (const k of this._a.keys()) if (r[i++].name !== k) { r = null; break } if (r) return r }
    r = new NamedNodeMap(); hide(r, '_e', this); for (const k of this._a.keys()) { const a = new Attr(this, k); r.push(a); if (!/^\d+$|^length$/.test(k)) hide(r, k, a) }
    hide(this, '_al', r); return r
  }
  getAttributeNode(k) { return this.attributes.find(x => x.name === lower(k)) || null } setAttributeNode(a) { this.setAttribute(a.name, a.value) }
  setAttribute(k, v) {
    k = String(k); if (!k || /[\s>\/=]/.test(k)) throw new DOMException("'" + k + "' is not a valid attribute name.", 'InvalidCharacterError')
    k = lower(k); v = String(v); const old = attr(this, k)
    this._a.set(k, v); if (old === null && this._live && byAttr.has(k)) idxPut('[' + k, this); if (k === 'class') idxCls(this, old)
    if (k === 'style') { hide(this, '_st', null); hide(this, '_sd', false) }
    if (old === v) { if (this._ce) ceAttr(this, k, old, v); return }
    if (k === 'id' && this._live) { if (old) idDel(this, old); idAdd(this, v) }
    version++; mark(this, 1); record('attributes', this, { attributeName: k, oldValue: old }); this._attr(k, v); if (this._ce) ceAttr(this, k, old, v)
  }
  setAttributeNS(n, k, v) { this.setAttribute(k, v) }
  removeAttribute(k) { k = lower(k); const old = attr(this, k); if (old === null) return; this._a.delete(k); if (this._live && byAttr.has(k)) idxCut('[' + k, this); if (k === 'class') idxCls(this, old); if (k === 'style') { hide(this, '_st', null); hide(this, '_sd', false) } if (k === 'id' && this._live) idDel(this, old); version++; mark(this, 1); record('attributes', this, { attributeName: k, oldValue: old }); this._attr(k, null); if (this._ce) ceAttr(this, k, old, null) }
  removeAttributeNS(n, k) { this.removeAttribute(k) }
  toggleAttribute(k, f) { const h = this.hasAttribute(k); if (f === undefined ? h : !f) { this.removeAttribute(k); return false } if (!h) this.setAttribute(k, ''); return true }
  _attr() {}
  get id() { return this._a.get('id') || '' } set id(v) { this.setAttribute('id', v) }
  get className() { return this._a.get('class') || '' } set className(v) { this.setAttribute('class', v) }
  get classList() { if (!this._tl) hide(this, '_tl', new DOMTokenList(this, 'class')); return this._tl } set classList(v) { this.className = v }
  get slot() { return attr(this, 'slot') || '' } get part() { return new DOMTokenList(this, 'part') }
  matches(s) { return test(compile(String(s)), this, this) }
  closest(s) { const q = compile(String(s)); let e = this; while (e && e.nodeType === 1) { if (test(q, e, this)) return e; e = e._p } return null }
  get innerHTML() { if (this._tpl) return inner(this._tpl); return inner(this) }
  set innerHTML(v) { v = v === null || v === undefined ? '' : String(v); if (this.localName === 'template') { this.content.replaceChildren(); parseInto(this.content, v); return } if (RAW.has(this.localName)) { this.textContent = v; return } const f = new DocumentFragment(); parseInto(f, v, this.localName); quiet(f); this.replaceChildren(f) }
  get outerHTML() { return outer(this) } set outerHTML(v) { const f = new DocumentFragment(); parseInto(f, String(v)); quiet(f); this.replaceWith(f) }
  setHTMLUnsafe(v) { this.innerHTML = v }
  insertAdjacentHTML(w, v) { const f = new DocumentFragment(); parseInto(f, String(v)); quiet(f); this.insertAdjacentElement(w, f) }
  insertAdjacentElement(w, n) { w = lower(w); if (w === 'beforebegin') this._p && this._p.insertBefore(n, this); else if (w === 'afterbegin') this.insertBefore(n, this.firstChild); else if (w === 'beforeend') this.appendChild(n); else this._p && this._p.insertBefore(n, this.nextSibling); return n }
  insertAdjacentText(w, t) { this.insertAdjacentElement(w, new Text(t)) }
  // layout: values of the last layout
  _r() { wantRects = true; const i = this._n; missed(this); return i >= 0 && i < known ? [rect(i, 0), rect(i, 1) - (rect(i, 22) ? 0 : scrollY_), rect(i, 2), rect(i, 3)] : [0, 0, 0, 0] }
  getBoundingClientRect() { if (this === html) return new DOMRect(0, -scrollY_, vw, Math.max(rect(0, 3), 0)); const r = this._r(); return new DOMRect(r[0], r[1], r[2], r[3]) }
  getClientRects() { const r = this.getBoundingClientRect(); return shown(this) ? [r] : [] }
  get offsetWidth() { return Math.round(this === html ? vw : this._r()[2]) } get offsetHeight() { return Math.round(this._r()[3]) }
  get offsetParent() { if (!shown(this) || this === body) return null; let p = this.parentElement; while (p && p !== body && !rect(p._n, 6)) p = p.parentElement; return p || body }
  get offsetTop() { const p = this.offsetParent, r = this._r(); return Math.round(p && p !== body ? r[1] - p._r()[1] : r[1] + scrollY_) } get offsetLeft() { const p = this.offsetParent, r = this._r(); return Math.round(p && p !== body ? r[0] - p._r()[0] : r[0]) }
  get clientWidth() { if (this === html || (this === body && !document._quirk)) return vw; const i = this._n; return Math.max(Math.round(this._r()[2] - (i < known && i >= 0 ? rect(i, 17) + rect(i, 19) : 0)), 0) }
  get clientHeight() { if (this === html) return vh; const i = this._n; return Math.max(Math.round(this._r()[3] - (i < known && i >= 0 ? rect(i, 16) + rect(i, 18) : 0)), 0) }
  get clientTop() { return 0 } get clientLeft() { return 0 }
  get scrollWidth() { let w = this.clientWidth; const x = this._r()[0]; for (const c of this.children) { const r = c._r(); if (r[2]) w = Math.max(w, Math.round(r[0] + r[2] - x)) } return w }
  get scrollHeight() { if (this === html || this === body) return Math.max(Math.round(this._r()[3]), vh); let h = this.clientHeight; const y = this._r()[1]; for (const c of this.children) { const r = c._r(); if (r[3]) h = Math.max(h, Math.round(r[1] + r[3] - y + (this._sy || 0))) } return h }
  get scrollTop() { return this === html || this === body ? scrollY_ : this._sy || 0 } set scrollTop(v) { if (this === html || this === body) window.scrollTo(0, v); else { v = Math.max(Math.min(+v || 0, Math.max(this.scrollHeight - this.clientHeight, 0)), 0); if (v !== (this._sy || 0)) { hide(this, '_sy', v); if (this._n >= 0) op('SY', this._n, v) } } }
  get scrollLeft() { return this._sx || 0 } set scrollLeft(v) { hide(this, '_sx', Math.max(+v || 0, 0)) }
  scrollTo(x, y) { if (typeof x === 'object') { y = x.top; x = x.left } if (y !== undefined) this.scrollTop = y; if (x !== undefined) this.scrollLeft = x } scrollBy(x, y) { if (typeof x === 'object') { y = x.top; x = x.left } this.scrollTo(this.scrollLeft + (x || 0), this.scrollTop + (y || 0)) }
  scrollIntoView(o) { const r = this._r(); window.scrollTo(0, scrollY_ + r[1] - (o && o.block === 'center' ? (vh - r[3]) / 2 : 0)) } scrollIntoViewIfNeeded() { const r = this._r(); if (r[1] < 0 || r[1] + r[3] > vh) this.scrollIntoView() }
  checkVisibility() { return shown(this) }
  animate() { const a = new EventTarget(); Object.assign(a, { finished: Promise.resolve(), playState: 'finished', cancel() {}, play() {}, pause() {}, finish() {}, onfinish: null }); setTimeout(() => { if (a.onfinish) safe(a.onfinish, a, new Event('finish')); a.dispatchEvent(new Event('finish')) }, 0); return a } getAnimations() { return [] }
  attachShadow() { const f = this; hide(this, 'shadowRoot', f); return f }
  requestFullscreen() { return Promise.reject(new TypeError('not supported')) } setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return false }
}
mixParent(Element.prototype); mixChild(Element.prototype)
const quiet = f => { for (const s of walkEls(f, e => e.localName === 'script')) hide(s, '_ran', true) }   // a script that came with innerHTML doesn't run
const DISPLAY = ['none', 'block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'table', 'table-row', 'table-cell', 'list-item', 'table-row-group', 'contents', 'table-caption', 'inline-table']
const BLOCK = new Set('address article aside blockquote body center dd details div dl dt fieldset figure footer form h1 h2 h3 h4 h5 h6 header hr html li main nav ol p pre section summary table ul'.split(' '))
const displayOf = e => {           // inline style may be newer than the last layout
  const s = e._st ? e._st.get('display') : null
  if (s) return s.replace(/\s*!important/, '')
  const i = e._n; if (i >= 0 && i < known) { const d = DISPLAY[rect(i, 4)]; if (d !== 'none' || !(e._d & 1)) return d }
  return /^(script|style|head|meta|link|title|template|noscript)$/.test(e.localName) ? 'none' : BLOCK.has(e.localName) ? 'block' : 'inline'
}
const shown = e => { if (!e._live) return false; wantRects = true; for (let p = e; p && p.nodeType === 1; p = p._p) if (displayOf(p) === 'none') return false; return true }
class DOMRect { constructor(x = 0, y = 0, w = 0, h = 0) { this.x = x; this.y = y; this.width = w; this.height = h; this.left = x; this.top = y; this.right = x + w; this.bottom = y + h } toJSON() { return { ...this } } }
window.DOMRect = window.DOMRectReadOnly = DOMRect

// ---- HTML elements
class HTMLElement extends Element {
  get style() { if (!this._sp) hide(this, '_sp', new Proxy(new CSSStyleDeclaration(this), styleProxy)); return this._sp } set style(v) { this.setAttribute('style', v) }
  get dataset() { const e = this; return e._ds || (hide(e, '_ds', new Proxy({}, { get: (t, k) => { if (typeof k !== 'string') return undefined; const v = attr(e, 'data-' + dash(k)); return v === null ? undefined : v }, set: (t, k, v) => { e.setAttribute('data-' + dash(k), v); return true }, has: (t, k) => typeof k === 'string' && attr(e, 'data-' + dash(k)) !== null, deleteProperty: (t, k) => { e.removeAttribute('data-' + dash(k)); return true }, ownKeys: () => [...e._a.keys()].filter(k => k.startsWith('data-')).map(k => k.slice(5).replace(/-([a-z])/g, (m, c) => c.toUpperCase())), getOwnPropertyDescriptor: (t, k) => { const v = attr(e, 'data-' + dash(String(k))); return v === null ? undefined : { value: v, writable: true, enumerable: true, configurable: true } } })), e._ds) }
  get innerText() { if (this._iv === words) return this._ix; const s = this.textContent.replace(/[ \t\n]+/g, ' ').trim(); keep(this, '_iv', words); keep(this, '_ix', s); return s } set innerText(v) { this.textContent = v } get outerText() { return this.innerText }
  get hidden() { return this._a.has('hidden') } set hidden(v) { this.toggleAttribute('hidden', !!v) }
  get tabIndex() { const v = attr(this, 'tabindex'); return v !== null ? parseInt(v) || 0 : /^(a|button|input|select|textarea)$/.test(this.localName) ? 0 : -1 } set tabIndex(v) { this.setAttribute('tabindex', v) }
  get isContentEditable() { return attr(this, 'contenteditable') === 'true' || attr(this, 'contenteditable') === '' } get contentEditable() { return attr(this, 'contenteditable') || 'inherit' } set contentEditable(v) { this.setAttribute('contenteditable', v) }
  get draggable() { return attr(this, 'draggable') === 'true' } get offsetX() { return 0 }
  click() { if (this.disabled) return; const e = new MouseEvent('click', { bubbles: true, cancelable: true, view: window }); if (fire(this, e)) op('K1', this._n) }
  focus() { if (!this._live || focused === this) return; const o = focused; if (o) blurIt(o, this); focused = this; op('O', this._n); fire(this, new FocusEvent('focus', { relatedTarget: o })); fire(this, new FocusEvent('focusin', { bubbles: true, relatedTarget: o })) }
  blur() { if (focused !== this) return; blurIt(this, null); op('O', -1) }
}
const blurIt = (o, to) => { focused = null; fire(o, new FocusEvent('blur', { relatedTarget: to })); fire(o, new FocusEvent('focusout', { bubbles: true, relatedTarget: to })) }
handlers(HTMLElement.prototype); delete HTMLElement.prototype.onreadystatechange
const reflect = (C, names, kind) => { for (const n of names.split(' ')) { const k = { htmlFor: 'for', httpEquiv: 'http-equiv', readOnly: 'readonly', maxLength: 'maxlength', defaultValue: 'value', defaultChecked: 'checked', noValidate: 'novalidate', crossOrigin: 'crossorigin', ariaLabel: 'aria-label', ariaExpanded: 'aria-expanded', ariaHidden: 'aria-hidden' }[n] || n.toLowerCase(); Object.defineProperty(C.prototype, n, { configurable: true, enumerable: true, get() { const v = attr(this, k); return kind === 'b' ? v !== null : kind === 'n' ? parseInt(v) || 0 : kind === 'u' ? v === null ? '' : resolve(v) : v || '' }, set(v) { if (kind === 'b') this.toggleAttribute(k, !!v); else this.setAttribute(k, v) } }) } }
reflect(HTMLElement, 'title lang dir accessKey role ariaLabel ariaExpanded ariaHidden nonce')
const T = {}
const kindOf = (name, tags, base = HTMLElement) => { const C = { [name]: class extends base {} }[name]; for (const t of tags.split(' ')) if (t) T[t] = C; return window[name] = C }
class SVGElement extends Element { get style() { return Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'style').get.call(this) } get dataset() { return Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'dataset').get.call(this) } get className() { const e = this; return { get baseVal() { return attr(e, 'class') || '' }, set baseVal(v) { e.setAttribute('class', v) }, toString() { return attr(e, 'class') || '' } } } set className(v) { this.setAttribute('class', v) } focus() {} blur() {} getBBox() { const r = this._r(); return new DOMRect(0, 0, r[2], r[3]) } getTotalLength() { return 0 } createSVGRect() { return new DOMRect() } }
handlers(SVGElement.prototype); delete SVGElement.prototype.onreadystatechange
class HyperLink extends HTMLElement { toString() { return this.href } }
for (const k of ['protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash', 'origin']) Object.defineProperty(HyperLink.prototype, k, { configurable: true, get() { try { return new URL(this.href)[k] } catch (e) { return k === 'protocol' ? ':' : '' } }, set(v) { try { const u = new URL(this.href); u[k] = v; this.setAttribute('href', u.href) } catch (e) {} } })
reflect(HyperLink, 'href', 'u'); reflect(HyperLink, 'target rel download type hreflang ping referrerPolicy')
Object.defineProperty(HyperLink.prototype, 'text', { get() { return this.textContent } })
kindOf('HTMLAnchorElement', 'a', HyperLink); kindOf('HTMLAreaElement', 'area', HyperLink)
for (const [n, t] of [['HTMLDivElement', 'div'], ['HTMLSpanElement', 'span'], ['HTMLParagraphElement', 'p'], ['HTMLHeadingElement', 'h1 h2 h3 h4 h5 h6'], ['HTMLUListElement', 'ul'], ['HTMLOListElement', 'ol'], ['HTMLLIElement', 'li'], ['HTMLHtmlElement', 'html'], ['HTMLHeadElement', 'head'], ['HTMLBodyElement', 'body'], ['HTMLTableElement', 'table'], ['HTMLTableRowElement', 'tr'], ['HTMLTableCellElement', 'td th'], ['HTMLTableSectionElement', 'tbody thead tfoot'], ['HTMLPictureElement', 'picture'], ['HTMLHRElement', 'hr'], ['HTMLBRElement', 'br'], ['HTMLPreElement', 'pre'], ['HTMLDetailsElement', 'details'], ['HTMLSlotElement', 'slot'], ['HTMLObjectElement', 'object'], ['HTMLEmbedElement', 'embed'], ['HTMLMapElement', 'map'], ['HTMLFieldSetElement', 'fieldset'], ['HTMLLegendElement', 'legend'], ['HTMLOptGroupElement', 'optgroup'], ['HTMLDataListElement', 'datalist'], ['HTMLProgressElement', 'progress'], ['HTMLSourceElement', 'source'], ['HTMLTrackElement', 'track'], ['HTMLTitleElement', 'title'], ['HTMLBaseElement', 'base'], ['HTMLUnknownElement', '']]) kindOf(n, t)
reflect(HTMLDetailsElement, 'open', 'b'); reflect(HTMLFieldSetElement, 'disabled', 'b'); reflect(HTMLSourceElement, 'src', 'u'); reflect(HTMLSourceElement, 'srcset type media sizes'); reflect(HTMLBaseElement, 'href', 'u'); reflect(HTMLOListElement, 'start', 'n'); reflect(HTMLTableCellElement, 'colSpan rowSpan', 'n')
Object.defineProperty(HTMLTitleElement.prototype, 'text', { get() { return this.textContent }, set(v) { this.textContent = v } })
Object.defineProperty(HTMLTableElement.prototype, 'rows', { get() { return this.getElementsByTagName('tr') } }); Object.defineProperty(HTMLTableElement.prototype, 'tBodies', { get() { return this.getElementsByTagName('tbody') } }); Object.defineProperty(HTMLTableRowElement.prototype, 'cells', { get() { return this.children } })
kindOf('HTMLLabelElement', 'label'); reflect(HTMLLabelElement, 'htmlFor'); Object.defineProperty(HTMLLabelElement.prototype, 'control', { get() { return this.htmlFor ? document.getElementById(this.htmlFor) : this.querySelector('input,select,textarea,button') } })
kindOf('HTMLMetaElement', 'meta'); reflect(HTMLMetaElement, 'name content httpEquiv charset')
kindOf('HTMLIFrameElement', 'iframe'); reflect(HTMLIFrameElement, 'src', 'u'); reflect(HTMLIFrameElement, 'name width height allow loading srcdoc'); Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { get() { return this._cw || (hide(this, '_cw', { postMessage() {}, document: null, location: { href: 'about:blank', replace() {} } }), this._cw) } }); Object.defineProperty(HTMLIFrameElement.prototype, 'contentDocument', { get() { return null } })
const fakeLoad = e => setTimeout(() => fire(e, new Event('load')), 1)
kindOf('HTMLImageElement', 'img'); reflect(HTMLImageElement, 'src', 'u'); reflect(HTMLImageElement, 'alt srcset sizes loading decoding crossOrigin useMap fetchPriority')
HTMLImageElement.prototype._attr = function (k, v) { if (k === 'src' && v) fakeLoad(this) }
HTMLImageElement.prototype.decode = function () { return Promise.resolve() }
for (const [k, i] of [['width', 2], ['height', 3]]) Object.defineProperty(HTMLImageElement.prototype, k, { get() { return Math.round(this._r()[i]) || parseInt(attr(this, k)) || 0 }, set(v) { this.setAttribute(k, v) } })
for (const [k, i] of [['naturalWidth', 2], ['naturalHeight', 3]]) Object.defineProperty(HTMLImageElement.prototype, k, { get() { return attr(this, 'src') ? Math.round(this._r()[i]) || 1 : 0 } })
Object.defineProperty(HTMLImageElement.prototype, 'complete', { get() { return true } }); Object.defineProperty(HTMLImageElement.prototype, 'currentSrc', { get() { return this.src } })
window.Image = function (w, h) { const i = make('img'); if (w) i.setAttribute('width', w); if (h) i.setAttribute('height', h); return i }; window.Image.prototype = HTMLImageElement.prototype
class HTMLMediaElement extends HTMLElement {
  play() { if (this.localName !== 'video') return Promise.reject(new DOMException('This media cannot be played', 'NotSupportedError')); if (this.paused || attr(this, 'data-crimson-play') === null) { this.setAttribute('data-crimson-play', '1'); setTimeout(() => { fire(this, new Event('play')); fire(this, new Event('playing')) }, 0) } return Promise.resolve() }
  pause() { if (!this.paused) { this.setAttribute('data-crimson-play', '0'); setTimeout(() => fire(this, new Event('pause')), 0) } }
  load() { setTimeout(() => { for (const k of ['loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough']) fire(this, new Event(k)) }, 0) }
  canPlayType(t) { return this.localName === 'video' && /mp4/.test(t) && !/hev|hvc|av01|vp0?9/.test(t) ? 'maybe' : '' }
  get paused() { const v = attr(this, 'data-crimson-play'); return v === null ? !this.hasAttribute('autoplay') : v !== '1' }
  get currentTime() { return 0 } set currentTime(v) {} get duration() { return NaN } get readyState() { return this.localName === 'video' ? 4 : 0 } get volume() { return 1 } set volume(v) {} get ended() { return false } get buffered() { return { length: 0 } } addTextTrack() { return {} }
}
window.HTMLMediaElement = HTMLMediaElement; reflect(HTMLMediaElement, 'src', 'u'); reflect(HTMLMediaElement, 'muted autoplay loop controls playsInline', 'b'); reflect(HTMLMediaElement, 'preload'); kindOf('HTMLVideoElement', 'video', HTMLMediaElement); reflect(HTMLVideoElement, 'poster', 'u'); kindOf('HTMLAudioElement', 'audio', HTMLMediaElement); window.Audio = function (s) { const a = make('audio'); if (s) a.src = s; return a }
kindOf('HTMLCanvasElement', 'canvas'); HTMLCanvasElement.prototype.getContext = () => null; HTMLCanvasElement.prototype.toDataURL = () => 'data:,'; reflect(HTMLCanvasElement, 'width height', 'n')
kindOf('HTMLScriptElement', 'script'); reflect(HTMLScriptElement, 'src', 'u'); reflect(HTMLScriptElement, 'type charset crossOrigin integrity event'); reflect(HTMLScriptElement, 'async defer noModule', 'b'); Object.defineProperty(HTMLScriptElement.prototype, 'text', { get() { return this.textContent }, set(v) { this.textContent = v } }); HTMLScriptElement.prototype._attr = function (k, v) { if (k === 'src' && v && this._live && !this._ran) runScript(this) }; HTMLScriptElement.supports = t => t === 'classic' || t === 'module'
kindOf('HTMLLinkElement', 'link'); reflect(HTMLLinkElement, 'href', 'u'); reflect(HTMLLinkElement, 'rel media type as crossOrigin'); reflect(HTMLLinkElement, 'disabled', 'b'); Object.defineProperty(HTMLLinkElement.prototype, 'relList', { get() { return new DOMTokenList(this, 'rel') } }); Object.defineProperty(HTMLLinkElement.prototype, 'sheet', { get() { return { cssRules: [], ownerNode: this } } }); HTMLLinkElement.prototype._attr = function (k) { if ((k === 'href' || k === 'rel' || k === 'media') && this._live) sheetLink(this) }
kindOf('HTMLStyleElement', 'style'); reflect(HTMLStyleElement, 'media type'); Object.defineProperty(HTMLStyleElement.prototype, 'sheet', { get() { const e = this; if (!e._sh) { const rules = []; hide(e, '_sh', { ownerNode: e, rules, cssRules: rules, disabled: false, insertRule(r, i = 0) { rules.splice(i, 0, { cssText: r, selectorText: r.split('{')[0].trim(), type: 1 }); mark(e, 8); return i }, deleteRule(i) { rules.splice(i, 1); mark(e, 8) }, addRule(s, r) { this.insertRule(s + '{' + r + '}', rules.length) } }) } return e._sh } })
kindOf('HTMLTemplateElement', 'template'); Object.defineProperty(HTMLTemplateElement.prototype, 'content', { get() { if (!this._tpl) hide(this, '_tpl', new DocumentFragment()); return this._tpl } })
kindOf('HTMLDialogElement', 'dialog'); reflect(HTMLDialogElement, 'open', 'b'); Object.assign(HTMLDialogElement.prototype, { show() { this.open = true }, showModal() { this.open = true }, close(v) { if (!this.open) return; this.returnValue = v; this.open = false; fire(this, new Event('close')) } })
// form
const formOf = e => { const f = attr(e, 'form'); return f ? document.getElementById(f) : e.closest('form') }
const control = (name, tag) => { const C = kindOf(name, tag); Object.defineProperty(C.prototype, 'form', { get() { return formOf(this) } }); Object.defineProperty(C.prototype, 'labels', { get() { const id = this.id; return document.querySelectorAll('label').filter(l => l.contains(this) || (id && l.htmlFor === id)) } }); reflect(C, 'name'); reflect(C, 'disabled required readOnly autofocus', 'b'); Object.assign(C.prototype, { checkValidity() { return this.validity.valid }, reportValidity() { return this.checkValidity() }, setCustomValidity(m) { hide(this, '_cv2', String(m)) } }); Object.defineProperty(C.prototype, 'validity', { get() { const miss = this.required && !(this.type === 'checkbox' || this.type === 'radio' ? this.checked : this.value), p = attr(this, 'pattern'); let bad = false; try { bad = !!p && !!this.value && !new RegExp('^(?:' + p + ')$', 'u').test(this.value) } catch (e) {} const mail = this.type === 'email' && !!this.value && !/^[^\s@]+@[^\s@]+$/.test(this.value); return { valid: !miss && !bad && !mail && !this._cv2, valueMissing: miss, patternMismatch: bad, typeMismatch: mail, customError: !!this._cv2, badInput: false, tooShort: false, tooLong: false } } }); Object.defineProperty(C.prototype, 'validationMessage', { get() { return this._cv2 || (this.validity.valid ? '' : 'Please fill in this field.') } }); Object.defineProperty(C.prototype, 'willValidate', { get() { return !this.disabled } }); return C }
const typing = C => Object.assign(C.prototype, { select() {}, setSelectionRange(a, b) { hide(this, '_ss', a); hide(this, '_se', b) }, setRangeText(t) { this.value = t } })
control('HTMLInputElement', 'input'); typing(HTMLInputElement); reflect(HTMLInputElement, 'placeholder autocomplete accept pattern min max step inputMode defaultValue alt'); reflect(HTMLInputElement, 'multiple defaultChecked', 'b'); reflect(HTMLInputElement, 'src', 'u'); reflect(HTMLInputElement, 'maxLength size', 'n')
Object.defineProperties(HTMLInputElement.prototype, {
  type: { configurable: true, enumerable: true, get() { return lower(attr(this, 'type') || 'text') }, set(v) { this.setAttribute('type', v) } },
  value: { configurable: true, enumerable: true, get() { return this._v !== undefined ? this._v : attr(this, 'value') !== null ? attr(this, 'value') : /^(checkbox|radio)$/.test(this.type) ? 'on' : '' }, set(v) { v = v === null || v === undefined ? '' : String(v); if (this._v === v) return; hide(this, '_v', v); mark(this, 1) } },
  checked: { configurable: true, enumerable: true, get() { return this._c !== undefined ? this._c : this._a.has('checked') }, set(v) { v = !!v; if (v && this.type === 'radio') soleRadio(this); hide(this, '_c', v); version++; mark(this, 1) } },
  valueAsNumber: { get() { return parseFloat(this.value) }, set(v) { this.value = v } }, files: { get() { return [] } }, list: { get() { return document.getElementById(attr(this, 'list')) } },
  selectionStart: { get() { return this._ss === undefined ? this.value.length : this._ss }, set(v) { hide(this, '_ss', v) } }, selectionEnd: { get() { return this._se === undefined ? this.value.length : this._se }, set(v) { hide(this, '_se', v) } },
})
const soleRadio = r => { const n = r.name; if (!n) return; const f = formOf(r); for (const x of (f || document).querySelectorAll('input[type=radio]')) if (x !== r && x.name === n && formOf(x) === f && x.checked) { hide(x, '_c', false); mark(x, 1) } }
control('HTMLTextAreaElement', 'textarea'); typing(HTMLTextAreaElement); reflect(HTMLTextAreaElement, 'placeholder'); reflect(HTMLTextAreaElement, 'rows cols maxLength', 'n')
Object.defineProperties(HTMLTextAreaElement.prototype, { type: { get() { return 'textarea' } }, value: { configurable: true, enumerable: true, get() { return this._v !== undefined ? this._v : this.textContent }, set(v) { hide(this, '_v', v === null || v === undefined ? '' : String(v)); mark(this, 1) } }, defaultValue: { get() { return this.textContent }, set(v) { this.textContent = v } }, selectionStart: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'selectionStart'), selectionEnd: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'selectionEnd') })
control('HTMLButtonElement', 'button'); reflect(HTMLButtonElement, 'value'); Object.defineProperty(HTMLButtonElement.prototype, 'type', { get() { return lower(attr(this, 'type') || 'submit') }, set(v) { this.setAttribute('type', v) } })
kindOf('HTMLOptionElement', 'option'); reflect(HTMLOptionElement, 'disabled defaultSelected', 'b')
Object.defineProperties(HTMLOptionElement.prototype, { value: { configurable: true, enumerable: true, get() { const v = attr(this, 'value'); return v === null ? this.text : v }, set(v) { this.setAttribute('value', v) } }, text: { get() { return this.textContent.replace(/\s+/g, ' ').trim() }, set(v) { this.textContent = v } }, label: { get() { return attr(this, 'label') || this.text }, set(v) { this.setAttribute('label', v) } }, index: { get() { const s = this.closest('select'); return s ? s.options.indexOf(this) : 0 } }, form: { get() { return formOf(this) } },
  selected: { configurable: true, enumerable: true, get() { const s = this.closest('select'); if (!s || s.multiple) return this._c !== undefined ? this._c : this._a.has('selected'); return s.options[s.selectedIndex] === this }, set(v) { const s = this.closest('select'); if (s && !s.multiple) for (const o of s.options) { hide(o, '_c', v ? o === this : o === this ? false : o._c); mark(o, 1) } hide(this, '_c', !!v); version++; mark(this, 1) } } })
window.Option = function (t, v, d, s) { const o = make('option'); if (t !== undefined) o.text = t; if (v !== undefined) o.value = v; if (s) o.selected = true; return o }
control('HTMLSelectElement', 'select'); reflect(HTMLSelectElement, 'multiple', 'b'); reflect(HTMLSelectElement, 'size', 'n')
Object.defineProperties(HTMLSelectElement.prototype, { type: { get() { return this.multiple ? 'select-multiple' : 'select-one' } }, options: { get() { const o = this.getElementsByTagName('option'); const s = this; hide(o, 'add', (x, b) => s.add(x, b)); hide(o, 'remove', i => s.remove(i)); return o } }, length: { get() { return this.options.length }, set(v) { const o = this.options; for (let i = o.length - 1; i >= v; i--) o[i].remove() } }, selectedOptions: { get() { return this.options.filter(o => o.selected) } },
  selectedIndex: { configurable: true, get() { const o = this.options; for (let i = o.length - 1; i >= 0; i--) if (o[i]._c === true) return i; for (let i = o.length - 1; i >= 0; i--) if (o[i]._c === undefined && o[i]._a.has('selected')) return i; return o.length && !this.multiple ? 0 : -1 }, set(i) { const o = this.options; for (let k = 0; k < o.length; k++) { hide(o[k], '_c', k === +i); mark(o[k], 1) } version++ } },
  value: { configurable: true, enumerable: true, get() { const o = this.options[this.selectedIndex]; return o ? o.value : '' }, set(v) { this.selectedIndex = this.options.findIndex(o => o.value === String(v)) } } })
Object.assign(HTMLSelectElement.prototype, { add(o, b) { if (typeof b === 'number') b = this.options[b]; if (b) b._p.insertBefore(o, b); else this.appendChild(o) }, item(i) { return this.options[i] || null } }); HTMLSelectElement.prototype.remove = function (i) { if (i === undefined) childish.remove.call(this); else if (this.options[i]) this.options[i].remove() }
kindOf('HTMLFormElement', 'form'); reflect(HTMLFormElement, 'name method target enctype autocomplete'); reflect(HTMLFormElement, 'noValidate', 'b'); reflect(HTMLFormElement, 'action', 'u')
Object.defineProperties(HTMLFormElement.prototype, { elements: { get() { const f = this, r = walkEls(document, e => /^(input|select|textarea|button|fieldset)$/.test(e.localName) && formOf(e) === f); for (const e of r) for (const k of [e.id, e._a.get('name')]) if (k && !(k in r)) hide(r, k, e); return r } }, length: { get() { return this.elements.length } } })
Object.assign(HTMLFormElement.prototype, { submit() { op('U', this._n) }, requestSubmit(b) { const e = new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: b || null }); if (fire(this, e)) op('U', this._n) }, reset() { for (const e of this.elements) { delete e._v; delete e._c; hide(e, '_v', undefined); hide(e, '_c', undefined); mark(e, 1) } fire(this, new Event('reset', { bubbles: true })) }, checkValidity() { return this.elements.every(e => !e.checkValidity || e.checkValidity()) }, reportValidity() { return this.checkValidity() } })

// ---- custom elements
const defs = new Map(); let upgrading = null
const ceName = C => { for (const [k, v] of defs) if (v === C) return k; return null }
const upgrade = e => { const C = defs.get(e.localName); if (!C) return; if (!e._ce) { hide(e, '_ce', true); Object.setPrototypeOf(e, C.prototype); upgrading = e; try { new C() } catch (x) { report(x) } finally { upgrading = null } for (const k of C.observedAttributes || []) { const v = attr(e, lower(k)); if (v !== null) ceAttr(e, lower(k), null, v) } } if (e._live && e.connectedCallback) safe(e.connectedCallback, e) }
const ceAttr = (e, k, o, v) => { const l = e.constructor.observedAttributes; if (l && e.attributeChangedCallback && l.some(x => lower(x) === k)) safe(e.attributeChangedCallback, e, k, o, v, null) }
const waits = new Map()
window.customElements = { define(n, C) { if (defs.has(n)) throw new DOMException("'" + n + "' has already been used", 'NotSupportedError'); defs.set(n, C); for (const e of walkEls(document, x => x.localName === n)) upgrade(e); const w = waits.get(n); if (w) w.f(C) }, get: n => defs.get(n), whenDefined(n) { if (defs.has(n)) return Promise.resolve(defs.get(n)); let w = waits.get(n); if (!w) { w = {}; w.p = new Promise(f => { w.f = f }); waits.set(n, w) } return w.p }, upgrade() {} }
function make(tag, ns) {
  tag = String(tag); if (!ns || ns === HTMLNS) tag = tag.toLowerCase()
  if (!/^[a-z_:][^\s\/>]*$/i.test(tag)) throw new DOMException("The tag name provided ('" + tag + "') is not a valid name.", 'InvalidCharacterError')
  const C = defs.get(tag); if (C) { const e = new HTMLElement(tag); hide(e, '_ce', false); upgrade(e); return e }
  if (ns === SVGNS || (!ns && SVG.has(tag) && !T[tag] && !/^(text|image|filter|mask|pattern|symbol|line|rect|circle|g|use|stop|defs)$/.test(tag))) return new SVGElement(tag, SVGNS)
  return new (T[tag] || HTMLElement)(tag, ns)
}

// ---- parsing and writing HTML
const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' ')), RAW = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript'])
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\xa0', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·', times: '×', euro: '€', pound: '£', yen: '¥', cent: '¢', deg: '°', larr: '←', rarr: '→', uarr: '↑', darr: '↓', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', ccedil: 'ç', Ccedil: 'Ç', acirc: 'â', icirc: 'î', ucirc: 'û', auml: 'ä', Auml: 'Ä', szlig: 'ß', eacute: 'é', egrave: 'è', agrave: 'à', check: '✓', zwnj: '\u200c', zwj: '\u200d', shy: '\xad', ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', frac12: '½', plusmn: '±', sect: '§' }
const unesc = s => s.indexOf('&') < 0 ? s : s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));?/gi, (m, h, d, n) => { if (n) return n in ENT ? ENT[n] : m; const c = h ? parseInt(h, 16) : +d; return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : '\ufffd' })
const CLOSES = { li: ['li'], dt: ['dt', 'dd'], dd: ['dt', 'dd'], option: ['option'], optgroup: ['option', 'optgroup'], tr: ['tr', 'td', 'th'], td: ['td', 'th'], th: ['td', 'th'], tbody: ['tbody', 'thead', 'tfoot', 'tr', 'td', 'th'], thead: ['tbody'], tfoot: ['tbody', 'thead', 'tr', 'td', 'th'] }
const STOP = { li: /^(ul|ol)$/, dt: /^dl$/, dd: /^dl$/, tr: /^(table|tbody|thead|tfoot)$/, td: /^(tr|table)$/, th: /^(tr|table)$/, tbody: /^table$/, thead: /^table$/, tfoot: /^table$/, option: /^(select|datalist|optgroup)$/, optgroup: /^select$/ }
function parseInto(root, s, ctx) {
  const st = [root]; let i = 0
  const top = () => st[st.length - 1], add = n => { const p = top(), t = p.localName === 'template' ? p.content : p, k = t.childNodes; n._p = t; n._i = k.length; k.push(n) }
  const re = /([^\s=\/>][^\s=\/>]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?|\/(?=>)|>/g
  while (i < s.length) {
    let j = s.indexOf('<', i); if (j < 0) j = s.length
    if (j > i) { add(new Text(unesc(s.slice(i, j)))); i = j; continue }
    const c = s[i + 1]
    if (c === '!') { if (s.startsWith('<!--', i)) { let e = s.indexOf('-->', i + 4); if (e < 0) e = s.length; add(new Comment(s.slice(i + 4, e))); i = e + 3 } else { const e = s.indexOf('>', i); i = e < 0 ? s.length : e + 1 } continue }
    if (c === '/') { const e = s.indexOf('>', i), t = s.slice(i + 2, e < 0 ? s.length : e).trim().toLowerCase(); i = e < 0 ? s.length : e + 1; for (let k = st.length - 1; k > 0; k--) if (st[k].localName === t || lower(st[k].localName) === t) { st.length = k; break } continue }
    if (!c || !/[a-z]/i.test(c)) { add(new Text('<')); i++; continue }
    const m = /^[^\s\/>]+/.exec(s.slice(i + 1, i + 80)), raw = m[0], t = raw.toLowerCase(); re.lastIndex = i + 1 + raw.length
    const at = []; let self = false, a
    while ((a = re.exec(s))) { if (a[0] === '>') break; if (a[0] === '/') { self = true; continue } at.push([a[1].toLowerCase(), unesc(a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] || '')]) }
    i = a ? re.lastIndex : s.length
    if (t === 'html' || t === 'body' || t === 'head') continue
    const cl = CLOSES[t]; if (cl) for (let k = st.length - 1; k > 0; k--) { if (cl.includes(st[k].localName)) { st.length = k; continue } if (STOP[t].test(st[k].localName)) break }
    if (BLOCK.has(t) && top().localName === 'p') st.pop()
    const svg = t === 'svg' || (top()._ns === SVGNS && top().localName !== 'foreignobject'), el = make(t, svg ? SVGNS : undefined)
    for (const [k, v] of at) if (!el._a.has(k)) el._a.set(k, v)
    add(el)
    if (RAW.has(t) && !svg) { const e = new RegExp('</' + t + '\\s*>', 'i').exec(s.slice(i)); const x = e ? s.slice(i, i + e.index) : s.slice(i); if (x) { const n = new Text(t === 'textarea' || t === 'title' ? unesc(x) : x); n._p = el; el.childNodes.push(n) } i = e ? i + e.index + e[0].length : s.length; continue }
    if (!VOID.has(t) && !(self && svg)) st.push(el)
  }
}
const escT = s => s.replace(/&/g, '&amp;').replace(/\xa0/g, '&nbsp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), escA = s => s.replace(/&/g, '&amp;').replace(/\xa0/g, '&nbsp;').replace(/"/g, '&quot;')
const inner = n => { let s = ''; if (n._k) for (const x of n._k) s += outer(x); return s }
const outer = x => { if (x.nodeType === 3) return x._p && RAW.has(x._p.localName) && x._p.localName !== 'textarea' && x._p.localName !== 'title' ? x._t : escT(x._t); if (x.nodeType === 8) return '<!--' + x._t + '-->'; if (x.nodeType !== 1) return inner(x); attr(x, 'style'); let s = '<' + x.localName; for (const [k, v] of x._a) s += ' ' + k + '="' + escA(v) + '"'; s += '>'; return VOID.has(x.localName) ? s : s + (x._tpl ? inner(x._tpl) : inner(x)) + '</' + x.localName + '>' }

// ---- document
class Document extends Node {
  get nodeType() { return 9 } get nodeName() { return '#document' }
  get documentElement() { return this === document ? html : this.children[0] || null } get head() { return this === document ? head : this.querySelector('head') } get body() { return this === document ? body : this.querySelector('body') || this._b || null } set body(v) {}
  get title() { const t = this.querySelector('title'); return t ? t.textContent.replace(/\s+/g, ' ').trim() : '' } set title(v) { let t = this.querySelector('title'); if (!t) { t = make('title'); (this.head || html).appendChild(t) } t.textContent = v; if (this === document) op('Y', v) }
  getElementById(i) { if (this !== document) return walkEls(this, e => e.id === i)[0] || null; const l = ids.get(String(i)); if (!l) return null; if (l.length > 1) return walkEls(document, e => e.id === String(i))[0] || null; return l[0] }
  getElementsByName(n) { return walkEls(this, e => attr(e, 'name') === n) }
  createElement(t) { return make(t) } createElementNS(ns, t) { return make(String(t).replace(/^.*:/, ''), ns) } createTextNode(t) { return new Text(t) } createComment(t) { return new Comment(t) } createDocumentFragment() { return new DocumentFragment() } createAttribute(n) { return { name: n, value: '' } }
  createEvent(t) { const C = window[{ HTMLEvents: 'Event', Events: 'Event', MouseEvents: 'MouseEvent', UIEvents: 'UIEvent' }[t] || t]; return new (C || Event)('') }
  createRange() { return new Range() } createTreeWalker(r, w = 0xffffffff, f) { return new TreeWalker(r, w, f) } createNodeIterator(r, w, f) { return new TreeWalker(r, w, f) }
  importNode(n, d) { return n.cloneNode(d) } adoptNode(n) { if (n._p) n._p._cut(n); return n }
  get activeElement() { return focused || body } get scrollingElement() { return html } get currentScript() { return running } get defaultView() { return window } get location() { return location } set location(v) { location.href = v }
  get URL() { return location.href } get documentURI() { return location.href } get domain() { return location.hostname } set domain(v) {} get compatMode() { return this._quirk ? 'BackCompat' : 'CSS1Compat' } get characterSet() { return 'UTF-8' } get charset() { return 'UTF-8' } get inputEncoding() { return 'UTF-8' } get contentType() { return 'text/html' } get doctype() { return { name: 'html', nodeType: 10 } }
  get visibilityState() { return hiddenTab ? 'hidden' : 'visible' } get hidden() { return hiddenTab } hasFocus() { return !hiddenTab }
  get forms() { return this.getElementsByTagName('form') } get images() { return this.getElementsByTagName('img') } get links() { return walkEls(this, e => e.localName === 'a' && e._a.has('href')) } get scripts() { return this.getElementsByTagName('script') } get styleSheets() { return walkEls(this, e => e.localName === 'style').map(e => e.sheet) } get all() { return walkEls(this, () => true) }
  get cookie() { return [...jar].map(([k, v]) => k + '=' + v).join('; ') }
  set cookie(s) { const p = String(s).split(';'), i = p[0].indexOf('='), k = i < 0 ? '' : p[0].slice(0, i).trim(), v = p[0].slice(i + 1).trim(); let dead = false; for (const a of p.slice(1)) { const [n, x] = a.split('='), t = lower(n.trim()); if (t === 'max-age' && +x <= 0) dead = true; if (t === 'expires' && Date.parse(x) < Date.now()) dead = true } if (dead) jar.delete(k); else jar.set(k, v) }
  write(...a) { if (this._w !== undefined) { hide(this, '_w', this._w + a.join('')); return } const f = new DocumentFragment(); parseInto(f, a.join('')); if (running && running._p) running._p.insertBefore(f, running.nextSibling); else body.appendChild(f) } writeln(...a) { this.write(...a, '\n') } open() { if (!running && this.readyState !== 'loading') { hide(this, '_w', ''); body.replaceChildren(); head.replaceChildren() } return this } close() { const w = this._w; if (w !== undefined) { hide(this, '_w', undefined); rewrite(w) } }
  execCommand() { return false } queryCommandSupported() { return false } elementFromPoint(x, y) { wantRects = true; let r = body; for (;;) { const k = r.children; let f = null; for (const c of k) { const q = c._r(); if (x >= q[0] && x < q[0] + q[2] && y >= q[1] && y < q[1] + q[3]) f = c } if (!f) return r; r = f } } elementsFromPoint(x, y) { const r = []; let e = this.elementFromPoint(x, y); while (e) { r.push(e); e = e.parentElement } return r } getSelection() { return selection }
  get fonts() { return { ready: Promise.resolve(), load: () => Promise.resolve([]), check: () => true, addEventListener() {}, forEach() {} } } get implementation() { return { createHTMLDocument(t) { return newDoc('<title>' + (t || '') + '</title>') }, hasFeature: () => true } } get referrer() { return referrer } get lastModified() { return new Date().toString() } get fullscreenElement() { return null } get dir() { return html.dir }
}
mixParent(Document.prototype); handlers(Document.prototype)
// Replaces the whole document's contents (document.close after open and write): it loads again as a new page would
const HEADY = new Set(['title', 'meta', 'link', 'style', 'script', 'base', 'noscript', 'template'])
const rewrite = s => {
  hide(document, 'readyState', 'loading'); fire(document, new Event('readystatechange'))
  s = String(s)
  const h = [], b = [], bodyAt = /<body\b(?:"[^"]*"|'[^']*'|[^>"'])*>/i.exec(s), htmlAt = /<html\b(?:"[^"]*"|'[^']*'|[^>"'])*>/i.exec(s)
  const parts = t => { const f = new DocumentFragment(); parseInto(f, t); return Array.from(f.childNodes) }
  // The parser skips html and body tags: their attributes are read from a stand-in
  const same = (to, m) => { for (const a of Array.from(to.attributes)) to.removeAttribute(a.name); if (m) { const e = parts('<div' + m[0].slice(5))[0]; if (e && e.attributes) for (const a of Array.from(e.attributes)) to.setAttribute(a.name, a.value) } }
  same(html, htmlAt); same(body, bodyAt)
  for (const n of parts(bodyAt ? s.slice(0, bodyAt.index) : s)) if (!b.length && (HEADY.has(n.localName) || n.nodeType !== 1 && !String(n.nodeValue || '').trim())) h.push(n); else b.push(n)
  if (bodyAt) b.push(...parts(s.slice(bodyAt.index + bodyAt[0].length)))
  head.replaceChildren(...h); body.replaceChildren(...b); op('DW')
}
const newDoc = s => { const d = new Document(), h = make('html'), hd = make('head'), b = make('body'), k = (p, c) => { c._p = p; p.childNodes.push(c) }; k(d, h); k(h, hd); k(h, b); parseInto(b, String(s)); return d }
window.DOMParser = class { parseFromString(s) { return newDoc(s) } }; window.XMLSerializer = class { serializeToString(n) { return outer(n) } }
class TreeWalker { constructor(r, w, f) { this.root = this.currentNode = r; this._w = w || 0xffffffff; this._f = f ? typeof f === 'function' ? f : f.acceptNode.bind(f) : null } _ok(n) { return !!(this._w & (1 << (n.nodeType - 1))) && (!this._f || this._f(n) === 1) } nextNode() { let n = this.currentNode; for (;;) { if (n.firstChild) n = n.firstChild; else { while (n && n !== this.root && !n.nextSibling) n = n._p; if (!n || n === this.root) return null; n = n.nextSibling } if (this._ok(n)) return this.currentNode = n } } }
class Range { constructor() { this.startContainer = this.endContainer = document; this.startOffset = this.endOffset = 0; this.collapsed = true } get commonAncestorContainer() { return this.startContainer } setStart(n, o) { this.startContainer = n; this.startOffset = o } setEnd(n, o) { this.endContainer = n; this.endOffset = o } setStartBefore() {} setEndAfter() {} selectNode(n) { this.startContainer = n } selectNodeContents(n) { this.startContainer = this.endContainer = n } collapse() {} cloneRange() { return new Range() } detach() {} deleteContents() {} createContextualFragment(s) { const f = new DocumentFragment(); parseInto(f, s); return f } getBoundingClientRect() { return this.startContainer._r ? this.startContainer.getBoundingClientRect() : new DOMRect() } getClientRects() { return [] } insertNode(n) { this.startContainer.appendChild(n) } toString() { return this.startContainer.textContent } }
window.Range = Range
const selection = { rangeCount: 0, isCollapsed: true, type: 'None', anchorNode: null, focusNode: null, getRangeAt: () => new Range(), removeAllRanges() {}, addRange() {}, collapse() {}, selectAllChildren() {}, toString: () => '' }
window.NodeFilter = { FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3, SHOW_ALL: 0xffffffff, SHOW_ELEMENT: 1, SHOW_TEXT: 4, SHOW_COMMENT: 128 }
Object.assign(window, { Attr, NamedNodeMap, Node, Element, HTMLElement, SVGElement, Text, Comment, CharacterData, Document, HTMLDocument: Document, DocumentFragment, ShadowRoot: class ShadowRoot extends DocumentFragment {}, SVGSVGElement: class extends SVGElement {}, Attr: class Attr {}, CSSStyleSheet: class { constructor() { this.cssRules = [] } replaceSync() {} insertRule() {} }, StyleSheet: class {} })
class DOMException extends Error { constructor(m, n) { super(m); this.name = n || 'Error'; this.code = { NotFoundError: 8, SyntaxError: 12, AbortError: 20, HierarchyRequestError: 3 }[n] || 0 } }
Object.defineProperty(DOMException.prototype, 'name', { value: 'Error', writable: true, configurable: true })
window.DOMException = DOMException

const document = new Document(); document._live = true
let html = null, head = null, body = null, hiddenTab = false, referrer = ''
const jar = new Map()
window.document = document

// ---- addresses
const pct = (s, re) => String(s).replace(re, c => encodeURIComponent(c)).replace(/%25([0-9a-f]{2})/gi, '%$1')
function split(u) { const m = /^([a-z][a-z0-9+.-]*:)(?:\/\/(?:([^\/?#@]*)@)?(\[[^\]]*\]|[^\/?#:]*)(?::(\d*))?)?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(u); if (!m) return null; const p = m[1].toLowerCase(), special = /^(https?|ftp|wss?|file):$/.test(p); return { p, special, user: m[2] || '', h: (m[3] || '').toLowerCase(), port: m[4] && m[4] !== ({ 'http:': '80', 'https:': '443', 'ws:': '80', 'wss:': '443' })[p] ? m[4] : '', path: special ? dots(m[5] || '/') : m[5], q: m[6] && m[6] !== '?' ? m[6] : '', f: m[7] && m[7] !== '#' ? m[7] : '', slashes: /^[^:]+:\/\//.test(u) } }
const dots = p => { const o = []; const v = p.split('/'); v.forEach((x, i) => { if (x === '..') { if (o.length > 1) o.pop(); if (i === v.length - 1) o.push('') } else if (x === '.') { if (i === v.length - 1) o.push('') } else o.push(x) }); return o.join('/') || '/' }
const join = (u, b) => {
  u = String(u).trim().replace(/[\t\n\r]/g, ''); if (/^[a-z][a-z0-9+.-]*:/i.test(u)) { if (/^(https?|wss?):\/*/i.test(u)) u = u.replace(/^([a-z]+:)[\/\\]*/i, '$1//'); return split(u) }
  const c = b && split(b); if (!c) return null
  if (u.startsWith('//')) return split(c.p + u)
  if (!c.special) return u.startsWith('#') || !u ? { ...c, f: u } : null
  if (!u) return { ...c, f: '' }
  if (u[0] === '#') return { ...c, f: u === '#' ? '' : u }
  const m = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(u); let path = m[1], q = m[2] || ''
  if (!path) { path = c.path } else { if (path[0] !== '/') path = c.path.replace(/[^\/]*$/, '') + path; path = dots(path) }
  return { ...c, path, q: q === '?' ? '' : q, f: m[3] && m[3] !== '#' ? m[3] : '' }
}
class URL {
  constructor(u, b) { const r = join(u, b === undefined ? undefined : String(b)); if (!r || (r.special && r.p !== 'file:' && !r.h)) throw new TypeError('Invalid URL: ' + u); hide(this, '_u', r); r.path = r.special ? pct(r.path, /[^\x21\x24-\x3b\x3d\x40-\x5f\x61-\x7a\x7c\x7e%]/gu) : r.path; r.q = pct(r.q, /[^\x21\x24-\x26\x28-\x3b\x3d\x3f-\x7e%]/gu); r.f = pct(r.f, /[^\x21\x23-\x3b\x3d\x3f-\x5f\x61-\x7e%]/gu); hide(this, '_sp', null) }
  get protocol() { return this._u.p } set protocol(v) { this._u.p = String(v).replace(/:?$/, ':') } get hostname() { return this._u.h } set hostname(v) { this._u.h = lower(v) } get port() { return this._u.port } set port(v) { this._u.port = String(v) } get host() { return this._u.h + (this._u.port ? ':' + this._u.port : '') } set host(v) { const [h, p] = String(v).split(':'); this._u.h = h; this._u.port = p || '' }
  get origin() { return /^(https?|wss?|ftp):$/.test(this._u.p) ? this._u.p + '//' + this.host : 'null' } get pathname() { return this._u.path } set pathname(v) { v = String(v); this._u.path = dots(v[0] === '/' ? v : '/' + v) } get search() { return this._u.q } set search(v) { v = String(v); this._u.q = !v || v === '?' ? '' : v[0] === '?' ? v : '?' + v; this._sp = null } get hash() { return this._u.f } set hash(v) { v = String(v); this._u.f = !v || v === '#' ? '' : v[0] === '#' ? v : '#' + v } get username() { return this._u.user.split(':')[0] } get password() { return this._u.user.split(':')[1] || '' }
  get searchParams() { if (!this._sp) { this._sp = new URLSearchParams(this._u.q); hide(this._sp, '_o', this) } return this._sp }
  get href() { const r = this._u; return r.p + (r.special || r.slashes ? '//' + (r.user ? r.user + '@' : '') + this.host : '') + r.path + r.q + r.f } set href(v) { const u = new URL(v); this._u = u._u; this._sp = null } toString() { return this.href } toJSON() { return this.href }
  static canParse(u, b) { try { new URL(u, b); return true } catch (e) { return false } } static parse(u, b) { try { return new URL(u, b) } catch (e) { return null } } static createObjectURL() { return 'blob:null/0' } static revokeObjectURL() {}
}
const formEnc = s => encodeURIComponent(s).replace(/%20/g, '+').replace(/[!'()~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()), formDec = s => { try { return decodeURIComponent(s.replace(/\+/g, ' ')) } catch (e) { return s } }
class URLSearchParams {
  constructor(i = '') { hide(this, '_v', []); hide(this, '_o', null); if (typeof i === 'string') { if (i[0] === '?') i = i.slice(1); for (const p of i.split('&')) if (p) { const k = p.indexOf('='); this._v.push(k < 0 ? [formDec(p), ''] : [formDec(p.slice(0, k)), formDec(p.slice(k + 1))]) } } else if (i && typeof i[Symbol.iterator] === 'function') for (const [k, v] of i) this._v.push([String(k), String(v)]); else if (i) for (const k of Object.keys(i)) this._v.push([k, String(i[k])]) }
  _w() { if (this._o) { const s = this.toString(); this._o._u.q = s ? '?' + s : '' } }
  get(k) { const x = this._v.find(p => p[0] === String(k)); return x ? x[1] : null } getAll(k) { return this._v.filter(p => p[0] === String(k)).map(p => p[1]) } has(k) { return this._v.some(p => p[0] === String(k)) } get size() { return this._v.length }
  set(k, v) { k = String(k); const i = this._v.findIndex(p => p[0] === k); if (i < 0) this._v.push([k, String(v)]); else { this._v[i] = [k, String(v)]; hide(this, '_v', this._v.filter((p, j) => j <= i || p[0] !== k)) } this._w() } append(k, v) { this._v.push([String(k), String(v)]); this._w() } delete(k) { hide(this, '_v', this._v.filter(p => p[0] !== String(k))); this._w() } sort() { this._v.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); this._w() }
  forEach(f, t) { for (const [k, v] of this._v.slice()) f.call(t, v, k, this) } *keys() { for (const p of this._v) yield p[0] } *values() { for (const p of this._v) yield p[1] } *entries() { for (const p of this._v) yield p.slice() } [Symbol.iterator]() { return this.entries() } toString() { return this._v.map(p => formEnc(p[0]) + '=' + formEnc(p[1])).join('&') }
}
window.URL = window.webkitURL = URL; window.URLSearchParams = URLSearchParams
let here = new URL('about:blank')
const base = () => { const b = head && head._k && head._k.find(x => x.localName === 'base' && x._a.has('href')); return b ? new URL(attr(b, 'href'), here.href).href : here.href }
const resolve = u => { try { return new URL(u, base()).href } catch (e) { return String(u) } }
hide(window, '__resolve', (b, n) => { try { return new URL(n, /^[a-z]+:/i.test(b) ? b : base()).href } catch (e) { return n } })
const location = {
  assign(u) { op('G', resolve(u), 0) }, replace(u) { op('G', resolve(u), 1) }, reload() { op('G', here.href, 2) }, toString() { return here.href }, get href() { return here.href }, set href(u) { go(u) }, get origin() { return here.origin }, get ancestorOrigins() { return [] },
}
const go = u => { const t = new URL(u, base()); if (t.href !== here.href && t.href.split('#')[0] === here.href.split('#')[0]) { const old = here.href; here = t; op('H', t.href, 0); op('Z', t.hash.slice(1)); setTimeout(() => fire(window, new HashChangeEvent('hashchange', { oldURL: old, newURL: t.href })), 0) } else op('G', t.href, 0) }
for (const k of ['protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash']) Object.defineProperty(location, k, { enumerable: true, get: () => here[k], set: v => { const t = new URL(here.href); t[k] = v; go(t.href) } })
Object.defineProperty(window, 'location', { get: () => location, set: v => go(v), enumerable: true })
let state = null
const history = { get length() { return 1 }, get state() { return state }, scrollRestoration: 'auto', pushState(s, t, u) { move(s, u, 0) }, replaceState(s, t, u) { move(s, u, 1) }, back() { op('B', -1) }, forward() { op('B', 1) }, go(n) { if (n) op('B', n < 0 ? -1 : 1); else location.reload() } }
const move = (s, u, r) => { state = s === undefined ? null : s; if (u === undefined || u === null) return; const t = new URL(u, base()); if (t.origin !== here.origin) throw new DOMException('Cannot go to another origin', 'SecurityError'); here = t; op('H', t.href, r) }
window.history = history

// ---- timers
// Short timers born from a user's event (opening a menu etc.) go before other waiting jobs
let byUser = null
const runTimer = (id, x) => { if (x.rep) x.at = Math.max(x.at + x.ms, __now()); else timers.delete(id); if (typeof x.f === 'function') safe(x.f, window, ...x.a); else safe(() => (0, eval)(String(x.f))) }
const asUser = f => {
  const mine = byUser = []; try { f() } finally { byUser = null }
  const t = __now(); for (const id of mine) { const x = timers.get(id); if (x) runTimer(id, x); if (__now() - t > 12) break }
}
let seq = 1; const timers = new Map(); let frames = [], frameAt = 0, idle = []
const later = (f, ms, rep, a) => { const id = seq++; ms = Math.max(+ms || 0, rep ? 10 : 0); timers.set(id, { f, at: __now() + ms, ms, rep, a }); if (byUser && ms <= 10 && !rep) byUser.push(id); return id }
window.setTimeout = (f, ms, ...a) => later(f, ms, false, a); window.setInterval = (f, ms, ...a) => later(f, ms, true, a)
window.clearTimeout = window.clearInterval = id => { timers.delete(id) }
window.setImmediate = (f, ...a) => later(f, 0, false, a); window.clearImmediate = window.clearTimeout
window.requestAnimationFrame = f => { const id = seq++; if (!frames.length) frameAt = Math.max(__now(), frameAt + 16); frames.push({ id, f }); return id }; window.cancelAnimationFrame = id => { frames = frames.filter(x => x.id !== id) }
window.requestIdleCallback = f => later(() => f({ didTimeout: false, timeRemaining: () => 10 }), 1, false, []); window.cancelIdleCallback = window.clearTimeout
const tick = () => {
  const t = __now(), due = [...timers].filter(x => x[1].at <= t).sort((a, b) => a[1].at - b[1].at)
  for (const [id, x] of due) { if (!timers.has(id)) continue; runTimer(id, x); if (__now() - t > 6) break }
  if (frames.length && frameAt <= __now()) { const v = frames; frames = []; frameAt = __now(); const s = __now() - now0; for (const x of v) safe(x.f, window, s) }
}
const nextWake = () => { let n = Infinity; for (const x of timers.values()) n = Math.min(n, x.at); if (frames.length) n = Math.min(n, frameAt); return n === Infinity ? -1 : Math.max(Math.ceil(n - __now()), 0) }

// ---- network
const nets = new Map(); let netSeq = 1
const send = (m, url, h, body, cred, done) => { const id = netSeq++; nets.set(id, done); op('F', id, m, url, h.map(p => p[0] + ':' + String(p[1]).replace(/[\r\n]/g, ' ')).join('\n'), body === null || body === undefined ? '' : body, body === null || body === undefined ? 0 : 1, cred ? 1 : 0); return id }
const bodyOf = (b, h) => { const set = t => { if (!h.some(p => lower(p[0]) === 'content-type')) h.push(['Content-Type', t]) }; if (b === null || b === undefined) return null; if (typeof b === 'string') { set('text/plain;charset=UTF-8'); return b } if (b instanceof URLSearchParams) { set('application/x-www-form-urlencoded;charset=UTF-8'); return b.toString() } if (b instanceof FormData) { const d = '----CrimsonForm' + Math.random().toString(36).slice(2); set('multipart/form-data; boundary=' + d); return b._v.map(([k, v]) => '--' + d + '\r\nContent-Disposition: form-data; name="' + k + '"\r\n\r\n' + v + '\r\n').join('') + '--' + d + '--\r\n' } if (b instanceof Blob) return b._t; if (b instanceof ArrayBuffer || ArrayBuffer.isView(b)) return new TextDecoder().decode(b); return String(b) }
class XMLHttpRequest extends EventTarget {
  constructor() { super(); this.readyState = 0; this.status = 0; this.statusText = ''; this.responseText = ''; this.responseType = ''; this.responseURL = ''; this.timeout = 0; this.withCredentials = false; this.upload = new EventTarget(); hide(this, '_h', []); hide(this, '_rh', '') }
  open(m, u, a) { this._m = String(m).toUpperCase(); this._u = resolve(u); if (a === false) say(1, ['Synchronous XMLHttpRequest is not supported, sending asynchronously:', this._u]); this._h = []; this._st(1) }
  setRequestHeader(k, v) { const e = this._h.find(p => lower(p[0]) === lower(k)); if (e) e[1] += ', ' + v; else this._h.push([String(k), String(v)]) }
  _st(n) { this.readyState = n; fire(this, new Event('readystatechange')) }
  send(b) { if (this._m === 'GET' || this._m === 'HEAD') b = null; const body = bodyOf(b, this._h); fire(this, new ProgressEvent('loadstart')); this._id = send(this._m, this._u, this._h, body, this.withCredentials, r => { this._id = 0; this.responseURL = r.url; this.status = r.status; this.statusText = r.status === 200 ? 'OK' : ''; this._rh = r.type ? 'content-type: ' + r.type + '\r\n' : ''; this.responseText = r.body; if (r.error) { this.status = 0; this._st(4); fire(this, new ProgressEvent('error')) } else { this._st(2); this._st(3); this._st(4); fire(this, new ProgressEvent('load', { loaded: r.body.length, total: r.body.length })) } fire(this, new ProgressEvent('loadend')) }) }
  get response() { const t = this.responseType; if (this.readyState !== 4) return t ? null : ''; if (t === 'json') { try { return JSON.parse(this.responseText) } catch (e) { return null } } if (t === 'arraybuffer') return new TextEncoder().encode(this.responseText).buffer; if (t === 'blob') return new Blob([this.responseText]); if (t === 'document') return newDoc(this.responseText); return this.responseText }
  get responseXML() { return null } getAllResponseHeaders() { return this._rh } getResponseHeader(k) { const m = new RegExp('^' + k + ': (.*)$', 'im').exec(this._rh); return m ? m[1].trim() : null } overrideMimeType() {}
  abort() { if (this._id) { nets.delete(this._id); this._id = 0; this.status = 0; this._st(4); fire(this, new ProgressEvent('abort')); fire(this, new ProgressEvent('loadend')) } }
}
Object.assign(XMLHttpRequest, { UNSENT: 0, OPENED: 1, HEADERS_RECEIVED: 2, LOADING: 3, DONE: 4 }); Object.assign(XMLHttpRequest.prototype, { UNSENT: 0, OPENED: 1, HEADERS_RECEIVED: 2, LOADING: 3, DONE: 4 }); handlers(XMLHttpRequest.prototype); window.XMLHttpRequest = XMLHttpRequest
class Headers { constructor(i) { hide(this, '_v', []); if (i) for (const [k, v] of i instanceof Headers ? i._v : typeof i[Symbol.iterator] === 'function' ? i : Object.entries(i)) this.append(k, v) } append(k, v) { const e = this._v.find(p => p[0] === lower(k)); if (e) e[1] += ', ' + v; else this._v.push([lower(k), String(v)]) } set(k, v) { this.delete(k); this.append(k, v) } get(k) { const e = this._v.find(p => p[0] === lower(k)); return e ? e[1] : null } has(k) { return this.get(k) !== null } delete(k) { hide(this, '_v', this._v.filter(p => p[0] !== lower(k))) } forEach(f, t) { for (const [k, v] of this._v) f.call(t, v, k, this) } entries() { return this._v.map(p => p.slice())[Symbol.iterator]() } keys() { return this._v.map(p => p[0])[Symbol.iterator]() } values() { return this._v.map(p => p[1])[Symbol.iterator]() } [Symbol.iterator]() { return this.entries() } }
class Body { get bodyUsed() { return !!this._used } get body() { return null } text() { this._used = true; return Promise.resolve(this._b || '') } json() { return this.text().then(JSON.parse) } arrayBuffer() { return this.text().then(t => new TextEncoder().encode(t).buffer) } blob() { return this.text().then(t => new Blob([t], { type: this.headers.get('content-type') || '' })) } formData() { return this.text().then(t => { const f = new FormData(); new URLSearchParams(t).forEach((v, k) => f.append(k, v)); return f }) } }
class Response extends Body { constructor(b, o = {}) { super(); const h = o.headers ? [...new Headers(o.headers)] : []; hide(this, '_b', bodyOf(b, h) || ''); this.status = o.status === undefined ? 200 : o.status; this.statusText = o.statusText || ''; this.ok = this.status >= 200 && this.status < 300; this.headers = new Headers(h); this.url = o.url || ''; this.type = 'basic'; this.redirected = false } clone() { return new Response(this._b, this) } static json(d, o) { return new Response(JSON.stringify(d), o) } static error() { return new Response('', { status: 0 }) } }
class Request extends Body { constructor(u, o = {}) { super(); const r = u instanceof Request ? u : null; this.url = r ? r.url : resolve(u); this.method = String(o.method || (r && r.method) || 'GET').toUpperCase(); const h = [...new Headers(o.headers || (r && r.headers))]; hide(this, '_b', o.body !== undefined ? bodyOf(o.body, h) : r ? r._b : null); this.headers = new Headers(h); this.signal = o.signal || (r && r.signal) || null; this.credentials = o.credentials || (r && r.credentials) || 'same-origin'; this.mode = o.mode || 'cors'; this.cache = o.cache || 'default' } clone() { return new Request(this) } }
window.fetch = (u, o) => new Promise((ok, no) => { const r = new Request(u, o); const bad = () => no(new DOMException('The operation was aborted.', 'AbortError')); if (r.signal && r.signal.aborted) return bad(); const id = send(r.method, r.url, [...r.headers], r._b, r.credentials === 'include', x => { if (x.error) no(new TypeError('Failed to fetch')); else ok(new Response(x.body, { status: x.status, url: x.url, headers: x.type ? { 'content-type': x.type } : {} })) }); if (r.signal) r.signal.addEventListener('abort', () => { if (nets.delete(id)) bad() }) })
class FormData { constructor(f) { hide(this, '_v', []); if (f) for (const e of f.elements) { const n = e._a.get('name'); if (!n || e.disabled || /^(button|submit|reset|file|image)$/.test(e.type) || (/^(checkbox|radio)$/.test(e.type) && !e.checked)) continue; if (e.localName === 'select') { for (const o of e.selectedOptions) this._v.push([n, o.value]) } else this._v.push([n, e.value]) } } append(k, v) { this._v.push([String(k), v instanceof Blob ? v : String(v)]) } set(k, v) { this.delete(k); this.append(k, v) } get(k) { const e = this._v.find(p => p[0] === k); return e ? e[1] : null } getAll(k) { return this._v.filter(p => p[0] === k).map(p => p[1]) } has(k) { return this._v.some(p => p[0] === k) } delete(k) { hide(this, '_v', this._v.filter(p => p[0] !== k)) } forEach(f, t) { for (const [k, v] of this._v) f.call(t, v, k, this) } entries() { return this._v.map(p => p.slice())[Symbol.iterator]() } keys() { return this._v.map(p => p[0])[Symbol.iterator]() } values() { return this._v.map(p => p[1])[Symbol.iterator]() } [Symbol.iterator]() { return this.entries() } }
class Blob { constructor(p = [], o = {}) { hide(this, '_t', p.map(x => typeof x === 'string' ? x : x instanceof Blob ? x._t : ArrayBuffer.isView(x) || x instanceof ArrayBuffer ? new TextDecoder().decode(x) : String(x)).join('')); this.type = o.type || '' } get size() { return new TextEncoder().encode(this._t).length } text() { return Promise.resolve(this._t) } arrayBuffer() { return Promise.resolve(new TextEncoder().encode(this._t).buffer) } slice(a, b, t) { return new Blob([this._t.slice(a, b)], { type: t }) } }
class AbortSignal extends EventTarget { constructor() { super(); this.aborted = false; this.reason = undefined } throwIfAborted() { if (this.aborted) throw this.reason } static abort(r) { const s = new AbortSignal(); s.aborted = true; s.reason = r; return s } static timeout(ms) { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal } }
handlers(AbortSignal.prototype)
class AbortController { constructor() { this.signal = new AbortSignal() } abort(r) { const s = this.signal; if (s.aborted) return; s.aborted = true; s.reason = r === undefined ? new DOMException('signal is aborted without reason', 'AbortError') : r; fire(s, new Event('abort')) } }
Object.assign(window, { Headers, Request, Response, FormData, Blob, File: class File extends Blob { constructor(p, n, o) { super(p, o); this.name = n; this.lastModified = Date.now() } }, FileReader: class FileReader extends EventTarget { readAsText(b) { b.text().then(t => { this.result = t; if (this.onload) this.onload({ target: this }) }) } readAsDataURL() {} }, AbortSignal, AbortController })
class WebSocket extends EventTarget { constructor(u) { super(); this.url = String(u); this.readyState = 3; setTimeout(() => { fire(this, new Event('error')); fire(this, new Event('close')) }, 0) } send() {} close() {} }
handlers(WebSocket.prototype); Object.defineProperty(WebSocket.prototype, 'onclose', { writable: true, value: null }); Object.assign(WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = WebSocket

// ---- storage
const storage = (m, save) => new Proxy({}, { get(t, k) { if (k === 'getItem') return x => { const v = m.get(String(x)); return v === undefined ? null : v }; if (k === 'setItem') return (x, v) => { m.set(String(x), String(v)); save() }; if (k === 'removeItem') return x => { if (m.delete(String(x))) save() }; if (k === 'clear') return () => { m.clear(); save() }; if (k === 'key') return i => [...m.keys()][i] || null; if (k === 'length') return m.size; return typeof k === 'string' ? m.get(k) : undefined }, set(t, k, v) { m.set(String(k), String(v)); save(); return true }, has: (t, k) => m.has(k), deleteProperty(t, k) { m.delete(k); save(); return true }, ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: (t, k) => m.has(k) ? { value: m.get(k), writable: true, enumerable: true, configurable: true } : undefined })
const local = new Map(), session = new Map(); let stored = false
window.localStorage = storage(local, () => { stored = true }); window.sessionStorage = storage(session, () => { stored = true }); window.Storage = class Storage {}

// ---- visibility and size observers
const inter = new Set(), sizes = new Set()
class IntersectionObserver {
  constructor(f, o = {}) { this._f = f; this.root = o.root || null; this.rootMargin = o.rootMargin || '0px'; this.thresholds = [].concat(o.threshold === undefined ? 0 : o.threshold); const m = this.rootMargin.split(/\s+/).map(x => /%$/.test(x) ? parseFloat(x) * vh / 100 : parseFloat(x) || 0); hide(this, '_m', [m[0], m[1] !== undefined ? m[1] : m[0], m[2] !== undefined ? m[2] : m[0], m[3] !== undefined ? m[3] : m[1] !== undefined ? m[1] : m[0]]); hide(this, '_t', new Map()) }
  observe(e) { wantRects = true; if (!this._t.has(e)) this._t.set(e, -1); inter.add(this); pending = true } unobserve(e) { this._t.delete(e) } disconnect() { this._t.clear(); inter.delete(this) } takeRecords() { return [] }
  _run() { const res = [], m = this._m; for (const [e, was] of this._t) { if (!e._live || e._n >= known) continue; const r = e.getBoundingClientRect(), vis = shown(e), x0 = Math.max(r.left, -m[3]), y0 = Math.max(r.top, -m[0]), x1 = Math.min(r.right, vw + m[1]), y1 = Math.min(r.bottom, vh + m[2]), on = vis && x1 >= x0 && y1 >= y0, a = r.width * r.height, q = on ? a ? Math.max(x1 - x0, 0) * Math.max(y1 - y0, 0) / a : 1 : 0; let lv = on ? 0 : -1; if (on) for (const t of this.thresholds) if (q >= t) lv++; if (lv === was - 1 && was > 0) continue; if (was === 0 && lv === -1) { this._t.set(e, 0); continue } if (lv + 1 === was) continue; this._t.set(e, lv + 1); res.push({ target: e, isIntersecting: lv > 0 || (on && this.thresholds.some(t => q >= t)), intersectionRatio: q, boundingClientRect: r, intersectionRect: on ? new DOMRect(x0, y0, x1 - x0, y1 - y0) : new DOMRect(), rootBounds: new DOMRect(0, 0, vw, vh), time: __now() - now0 }) } if (res.length) safe(this._f, this, res, this) }
}
class ResizeObserver { constructor(f) { hide(this, '_f', f); hide(this, '_t', new Map()) } observe(e) { wantRects = true; this._t.set(e, ''); sizes.add(this); pending = true } unobserve(e) { this._t.delete(e) } disconnect() { this._t.clear(); sizes.delete(this) } _run() { const res = []; for (const [e, was] of this._t) { if (!e._live || e._n >= known) continue; const r = e._r(), k = r[2] + 'x' + r[3]; if (k === was) continue; this._t.set(e, k); const b = [{ inlineSize: r[2], blockSize: r[3] }]; res.push({ target: e, contentRect: new DOMRect(0, 0, r[2], r[3]), borderBoxSize: b, contentBoxSize: b, devicePixelContentBoxSize: b }) } if (res.length) safe(this._f, this, res, this) } }
let pending = false
const look = () => { if (known) { for (const o of [...inter]) o._run(); for (const o of [...sizes]) o._run() } }
Object.assign(window, { IntersectionObserver, IntersectionObserverEntry: class { get isIntersecting() { return false } get intersectionRatio() { return 0 } }, ResizeObserver, PerformanceObserver: class { observe() {} disconnect() {} static get supportedEntryTypes() { return [] } } })

// ---- window
const POS = ['static', 'relative', 'absolute', 'fixed', 'sticky'], OVER = ['visible', 'hidden', 'auto']
const px = v => (Math.round(v * 1000) / 1000) + 'px'
const INIT = { visibility: 'visible', opacity: '1', color: 'rgb(0, 0, 0)', 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', transform: 'none', transition: 'all 0s ease 0s', 'transition-duration': '0s', 'transition-delay': '0s', 'transition-property': 'all', 'animation-name': 'none', 'animation-duration': '0s', 'animation-delay': '0s', float: 'none', clear: 'none', 'box-sizing': 'border-box', 'z-index': 'auto', direction: 'ltr', 'text-align': 'start', content: 'normal', cursor: 'auto', 'pointer-events': 'auto', 'flex-direction': 'row', 'max-height': 'none', 'max-width': 'none', 'min-height': '0px', 'min-width': '0px', 'font-weight': '400', 'font-family': 'Arial', 'white-space': 'normal' }
const computed = (e, k) => {
  if (!e._live) return ''
  if (k === 'width' || k === 'height') missed(e)
  const i = e._n, ok = i >= 0 && i < known, own = e._st || (e._a.has('style') ? (hide(e, '_st', styleIn(e)), e._st) : null); wantRects = true
  if (k === 'display') return displayOf(e)
  if (k.startsWith('--')) { for (let p = e; p && p.nodeType === 1; p = p._p) { const s = p._st || (p._a.has('style') && styleIn(p)); if (s && s.has(k)) return s.get(k) } return '' }
  const o = own && own.get(k); if (o && !/%|auto|calc|var|em|vh|vw/.test(o)) return o.replace(/\s*!important/, '')
  if (ok) {
    if (k === 'width' || k === 'height') { if (displayOf(e) === 'none' || displayOf(e) === 'inline') return 'auto'; return px(rect(i, k === 'width' ? 2 : 3)) }
    const m = /^(margin|padding|border)-(top|right|bottom|left)(-width)?$/.exec(k); if (m) return px(rect(i, { margin: 8, padding: 12, border: 16 }[m[1]] + { top: 0, right: 1, bottom: 2, left: 3 }[m[2]]))
    if (k === 'margin' || k === 'padding') { const b = k === 'margin' ? 8 : 12; return [0, 1, 2, 3].map(x => px(rect(i, b + x))).join(' ') }
    if (k === 'font-size') return px(rect(i, 5)); if (k === 'opacity') return String(Math.round(rect(i, 7) * 1000) / 1000); if (k === 'position') return POS[rect(i, 6)] || 'static'; if (k === 'z-index') return rect(i, 20) ? String(rect(i, 20)) : 'auto'; if (k.startsWith('overflow')) return OVER[rect(i, 21)] || 'visible'; if (k === 'line-height') return rect(i, 23) ? px(rect(i, 23)) : 'normal'
    if (k === 'top' || k === 'left') return rect(i, 6) ? px(k === 'top' ? e.offsetTop : e.offsetLeft) : 'auto'
  }
  return INIT[k] !== undefined ? INIT[k] : o || ''
}
const getComputedStyle = (e, ps) => new Proxy({}, { get(t, k) { if (typeof k === 'symbol') return undefined; if (k === 'getPropertyValue') return x => ps ? (x === 'content' ? 'none' : '') : computed(e, dash(x)); if (k === 'length') return 0; if (k === 'getPropertyPriority') return () => ''; if (ps) return k === 'content' ? 'none' : ''; return vendor.test(k) ? undefined : computed(e, dash(k)) }, has: () => true })
const media = q => { q = lower(q).trim(); return q.split(',').some(p => { let neg = false; p = p.trim(); if (p.startsWith('not ')) { neg = true; p = p.slice(4) } const ok = p.split(/\s+and\s+/).every(c => { c = c.replace(/^only\s+/, '').trim(); if (!c || c === 'all' || c === 'screen') return true; if (c === 'print' || c === 'speech') return false; const m = /^\(\s*(min-|max-)?([\w-]+)\s*(?::\s*([^)]+))?\)$/.exec(c); if (!m) { const r = /^\(\s*width\s*([<>]=?)\s*([\d.]+)px\s*\)$/.exec(c); return r ? r[1][0] === '<' ? vw <= +r[2] : vw >= +r[2] : false } const v = m[3] && (/r?em/.test(m[3]) ? parseFloat(m[3]) * 16 : parseFloat(m[3])), cur = { width: vw, height: vh, 'device-width': vw, 'device-height': vh, resolution: 1 }[m[2]]; if (cur !== undefined) return m[1] === 'min-' ? cur >= v : m[1] === 'max-' ? cur <= v : cur === v; const w = (m[3] || '').trim(); return ({ orientation: w === (vw >= vh ? 'landscape' : 'portrait'), hover: w === 'hover' || !w, 'any-hover': w === 'hover', pointer: w === 'fine' || !w, 'any-pointer': w === 'fine', 'prefers-color-scheme': w === 'light', 'prefers-reduced-motion': w === 'no-preference', 'display-mode': w === 'browser' })[m[2]] || false }); return neg ? !ok : ok }) }
const queries = new Set()
window.matchMedia = q => { const m = new EventTarget(); m.media = q; Object.defineProperty(m, 'matches', { get: () => media(q) }); m.addListener = f => { m.addEventListener('change', f) }; m.removeListener = f => m.removeEventListener('change', f); m.onchange = null; hide(m, '_was', media(q)); queries.add(m); return m }
class Window extends EventTarget {}
handlers(Window.prototype); delete Window.prototype.onreadystatechange; Object.setPrototypeOf(window, Window.prototype); window.Window = Window
hide(window, '_l', new Map())
const get = (k, f) => Object.defineProperty(window, k, { get: f, set(v) { Object.defineProperty(window, k, { value: v, writable: true, configurable: true }) }, configurable: true, enumerable: true })
get('innerWidth', () => vw); get('innerHeight', () => vh); get('outerWidth', () => vw); get('outerHeight', () => vh); get('scrollY', () => scrollY_); get('pageYOffset', () => scrollY_); get('scrollX', () => 0); get('pageXOffset', () => 0)
Object.assign(window, {
  window, self: window, top: window, parent: window, frames: window, length: 0, name: '', closed: false, opener: null, frameElement: null, devicePixelRatio: 1, screenX: 0, screenY: 0, isSecureContext: true, origin: '', status: '', getComputedStyle,
  screen: { get width() { return vw }, get height() { return vh }, get availWidth() { return vw }, get availHeight() { return vh }, colorDepth: 24, pixelDepth: 24, orientation: { type: 'landscape-primary', angle: 0, addEventListener() {} } },
  navigator: { userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Crimson/0.1', appVersion: '5.0 (X11)', appName: 'Netscape', product: 'Gecko', vendor: '', platform: 'Linux x86_64', language: 'en-US', languages: ['en-US', 'en'], onLine: true, cookieEnabled: true, hardwareConcurrency: 4, maxTouchPoints: 0, doNotTrack: null, plugins: [], mimeTypes: [], webdriver: false, javaEnabled: () => false, sendBeacon: () => true, vibrate: () => false, clipboard: { writeText(t) { op('CB', t); return Promise.resolve() }, readText: () => Promise.reject(new DOMException('Not allowed', 'NotAllowedError')) }, permissions: { query: () => Promise.resolve({ state: 'denied', addEventListener() {} }) } },
  performance: { now: () => __now() - now0, get timeOrigin() { return date0 }, mark() {}, measure() {}, clearMarks() {}, clearMeasures() {}, getEntries: () => [], getEntriesByType: () => [], getEntriesByName: () => [], setResourceTimingBufferSize() {}, get timing() { return { navigationStart: date0, domLoading: date0, domInteractive: date0, loadEventEnd: date0 } }, navigation: { type: 0 } },
  crypto: { getRandomValues(a) { if (!ArrayBuffer.isView(a) || a.byteLength > 65536) throw new DOMException('Invalid array for getRandomValues.', 'QuotaExceededError'); sysRandom(a.buffer, a.byteOffset, a.byteLength); return a }, randomUUID() { const b = new Uint8Array(16); sysRandom(b.buffer, 0, 16); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20) } },
  CSS: { supports: () => true, escape: s => String(s).replace(/([^\w\u0080-\uffff-])/g, '\\$1').replace(/^(-?)(\d)/, (m, a, d) => a + '\\3' + d + ' ') },
  scrollTo(x, y) { if (x && typeof x === 'object') y = x.top; if (y !== undefined && isFinite(y)) { scrollY_ = Math.max(+y, 0); op('S', scrollY_) } }, scrollBy(x, y) { if (x && typeof x === 'object') y = x.top; window.scrollTo(0, scrollY_ + (+y || 0)) },
  alert(m = '') { say(1, ['alert:', m]); op('M', String(m)); if (tap) tap.ask('alert', String(m), '') }, confirm(m = '') { say(1, ['confirm:', m]); if (tap) tap.ask('confirm', String(m), ''); return false }, prompt(m = '', v = '') { say(1, ['prompt:', m]); if (tap) tap.ask('prompt', String(m), String(v)); return null }, print() {}, focus() {}, blur() {}, close() {}, stop() {}, moveTo() {}, resizeTo() {}, find: () => false, getSelection: () => selection, open(u) { if (u) op('W', resolve(u)); return null },
  postMessage(d) { setTimeout(() => fire(window, new MessageEvent('message', { data: d, origin: here.origin, source: window })), 0) },
  queueMicrotask: window.queueMicrotask || (f => { Promise.resolve().then(f) }), structuredClone: v => { const seen = new Map(), c = x => { if (x === null || typeof x !== 'object') return x; if (seen.has(x)) return seen.get(x); if (x instanceof Date) return new Date(x); let r; if (x instanceof Map) { r = new Map(); seen.set(x, r); x.forEach((v, k) => r.set(c(k), c(v))); return r } if (x instanceof Set) { r = new Set(); seen.set(x, r); x.forEach(v => r.add(c(v))); return r } if (ArrayBuffer.isView(x)) return x.slice(); r = Array.isArray(x) ? [] : {}; seen.set(x, r); for (const k of Object.keys(x)) r[k] = c(x[k]); return r }; return c(v) },
})
window.scroll = window.scrollTo; window.origin = 'null'; window.clientInformation = window.navigator
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
window.btoa = s => { s = String(s); let o = ''; for (let i = 0; i < s.length; i += 3) { const a = s.charCodeAt(i), b = s.charCodeAt(i + 1), c = s.charCodeAt(i + 2); if (a > 255 || b > 255 || c > 255) throw new DOMException('The string contains characters outside of the Latin1 range.', 'InvalidCharacterError'); const n = a << 16 | (b || 0) << 8 | (c || 0); o += B64[n >> 18] + B64[n >> 12 & 63] + (i + 1 < s.length ? B64[n >> 6 & 63] : '=') + (i + 2 < s.length ? B64[n & 63] : '=') } return o }
window.atob = s => { s = String(s).replace(/[\s=]/g, ''); let o = '', n = 0, b = 0; for (const c of s) { const v = B64.indexOf(c); if (v < 0) throw new DOMException('The string to be decoded is not correctly encoded.', 'InvalidCharacterError'); n = n << 6 | v; b += 6; if (b >= 8) { b -= 8; o += String.fromCharCode(n >> b & 255) } } return o }
window.TextEncoder = class TextEncoder { get encoding() { return 'utf-8' } encode(s = '') { const u = unescape(encodeURIComponent(String(s).replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd'))), a = new Uint8Array(u.length); for (let i = 0; i < u.length; i++) a[i] = u.charCodeAt(i); return a } }
window.TextDecoder = class TextDecoder { get encoding() { return 'utf-8' } decode(b) { if (!b) return ''; const a = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength); let s = ''; for (let i = 0; i < a.length; i += 4096) s += String.fromCharCode.apply(null, a.subarray(i, i + 4096)); try { return decodeURIComponent(escape(s)) } catch (e) { return s } } }
window.MessageChannel = class { constructor() { const mk = () => ({ onmessage: null, start() {}, close() {}, addEventListener(t, f) { this.onmessage = f } }), a = mk(), b = mk(), w = (x, y) => { x.postMessage = d => setTimeout(() => { if (y.onmessage) safe(y.onmessage, y, { data: d }) }, 0) }; w(a, b); w(b, a); this.port1 = a; this.port2 = b } }
window.BroadcastChannel = class extends EventTarget { postMessage() {} close() {} }
// Intl: missing in the engine; the commonly used part
const group = (n, o = {}, loc = 'en-US') => { const tr = /^(tr|de|es|it|nl)/.test(Array.isArray(loc) ? loc[0] : loc || 'en'); if (!isFinite(n)) return String(n); let lo = o.minimumFractionDigits, hi = o.maximumFractionDigits; if (o.style === 'currency') { if (lo === undefined) lo = hi !== undefined ? Math.min(2, hi) : 2; if (hi === undefined) hi = Math.max(2, lo) } if (lo === undefined) lo = 0; if (hi === undefined) hi = Math.max(3, lo); if (o.style === 'percent') { n *= 100; if (o.maximumFractionDigits === undefined) hi = lo } let s = Math.abs(n).toFixed(hi); let [a, b = ''] = s.split('.'); while (b.length > lo && b.endsWith('0')) b = b.slice(0, -1); if (o.useGrouping !== false) a = a.replace(/\B(?=(\d{3})+$)/g, tr ? '.' : ','); s = (n < 0 ? '-' : '') + a + (b ? (tr ? ',' : '.') + b : ''); if (o.style === 'percent') s = tr ? '%' + s : s + '%'; if (o.style === 'currency') { const c = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' }[o.currency] || o.currency; s = o.currencyDisplay === 'code' ? o.currency + ' ' + s : c + s } return s }
const NAMES = { en: ['January February March April May June July August September October November December'.split(' '), 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')], tr: ['Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık'.split(' '), 'Pazar Pazartesi Salı Çarşamba Perşembe Cuma Cumartesi'.split(' ')] }, two = n => String(n).padStart(2, '0')
const tagOf = l => String((Array.isArray(l) ? l[0] : l) || 'en-US'), zoneOf = () => { const m = -new Date().getTimezoneOffset(); return !m ? 'UTC' : m % 60 ? '' : 'Etc/GMT' + (m > 0 ? '-' : '+') + Math.abs(m) / 60 }
const dateStr = (d, o = {}, l) => {
  d = new Date(d); if (isNaN(d)) return 'Invalid Date'
  const tag = tagOf(l), tr = /^tr/.test(tag), us = tag === 'en' || tag === 'en-US', [months, days] = tr ? NAMES.tr : NAMES.en, p = [], full = o.dateStyle && o.dateStyle !== 'short'
  if (o.dateStyle) o = { ...o, day: 1, year: 1, month: o.dateStyle === 'short' ? 'numeric' : o.dateStyle === 'medium' ? 'short' : 'long' }
  const time = o.hour || o.minute || o.timeStyle, named = o.month === 'long' || o.month === 'short', day = o.weekday && (o.weekday === 'long' ? days[d.getDay()] : days[d.getDay()].slice(0, 3))
  if (named) { const m = o.month === 'long' ? months[d.getMonth()] : months[d.getMonth()].slice(0, 3), n = o.day && d.getDate(), y = o.year && d.getFullYear(); p.push(us ? [m, n].filter(Boolean).join(' ') + (y ? (n ? ', ' : ' ') + y : '') : [n, m, y].filter(Boolean).join(' ')) }
  else if (o.day || o.month || o.year || (!time && !day)) { const all = !o.day && !o.month && !o.year, f = (k, x) => (all || o[k]) && (us && o[k] !== '2-digit' ? x : two(x)), D = f('day', d.getDate()), M = f('month', d.getMonth() + 1), Y = (all || o.year) && d.getFullYear(); p.push((us ? [M, D, Y] : [D, M, Y]).filter(Boolean).join(tr ? '.' : '/')) }
  if (day) tr ? p.push(day) : p.unshift(day)
  let s = p.join(tr ? ' ' : ', ')
  if (time) { const h = d.getHours(), half = o.hour12 !== undefined ? o.hour12 : us, sec = o.second || o.timeStyle === 'medium' || o.timeStyle === 'long'; s += (s ? tr ? ' ' : full ? ' at ' : ', ' : '') + (half ? h % 12 || 12 : two(h)) + ':' + two(d.getMinutes()) + (sec ? ':' + two(d.getSeconds()) : '') + (half ? h < 12 ? ' AM' : ' PM' : '') }
  return s
}
window.Intl = { NumberFormat: function (l, o) { return { format: n => group(+n, o, l), formatToParts: n => [{ type: 'literal', value: group(+n, o, l) }], resolvedOptions: () => ({ locale: tagOf(l), ...o }) } }, DateTimeFormat: function (l, o) { return { format: d => dateStr(d === undefined ? new Date() : d, o, l), formatToParts: d => [{ type: 'literal', value: dateStr(d, o, l) }], resolvedOptions: () => ({ locale: tagOf(l), timeZone: zoneOf(), calendar: 'gregory' }) } }, Collator: function () { return { compare: (a, b) => a < b ? -1 : a > b ? 1 : 0 } }, PluralRules: function () { return { select: n => n === 1 ? 'one' : 'other' } }, RelativeTimeFormat: function () { return { format: (n, u) => n + ' ' + u } }, ListFormat: function () { return { format: a => [...a].join(', ') } }, getCanonicalLocales: l => [].concat(l || []) }
for (const k of ['NumberFormat', 'DateTimeFormat', 'Collator', 'PluralRules']) window.Intl[k].supportedLocalesOf = l => [].concat(l)
hide(Number.prototype, 'toLocaleString', function (l, o) { return group(+this, o, l) }); hide(Date.prototype, 'toLocaleDateString', function (l, o) { return dateStr(this, o, l) }); hide(Date.prototype, 'toLocaleTimeString', function (l, o) { return dateStr(this, { hour: 1, second: !(o && o.minute && !o.second), ...o }, l) }); hide(Date.prototype, 'toLocaleString', function (l, o) { return dateStr(this, o || { day: 1, month: 'numeric', year: 1, hour: 1, second: 1 }, l) })
hide(String.prototype, 'toLocaleUpperCase', function (l) { return /^tr/.test(l || '') ? this.replace(/i/g, 'İ').toUpperCase() : this.toUpperCase() }); hide(String.prototype, 'toLocaleLowerCase', function (l) { return /^tr/.test(l || '') ? this.replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase() : this.toLowerCase() })

// ---- scripts
const isJs = t => !t || /^(text|application)\/(x-)?(java|ecma)script$/i.test(t.split(';')[0].trim()) || lower(t) === 'module'
function runScript(x) {
  if (x._ran || !isJs(attr(x, 'type'))) return
  const src = attr(x, 'src'), mod = lower(attr(x, 'type') || '') === 'module'
  if (src) { hide(x, '_ran', true); op('J', idOf(x), resolve(src), mod ? 1 : 0); return }
  const t = x.textContent; if (!t.trim()) return
  hide(x, '_ran', true); if (mod) { op('J1', idOf(x), t); return }
  const old = running; running = x; try { (0, eval)(t) } catch (e) { if (e && e.message === 'interrupted') throw e; report(e) } finally { running = old }
}
const idOf = x => { flush(); return x._n }
const sheetLink = x => { if (/\bstylesheet\b/i.test(attr(x, 'rel') || '') && attr(x, 'href') && x._href !== attr(x, 'href') + attr(x, 'media')) { hide(x, '_href', attr(x, 'href') + attr(x, 'media')); op('L', idOf(x), resolve(attr(x, 'href')), attr(x, 'media') || ''); fakeLoad(x) } else if (/preload|prefetch/.test(attr(x, 'rel') || '')) fakeLoad(x) }

// ---- transfer to Blood
let next = 0
const assign = n => { n._n = next++; N[n._n] = n; if (n.nodeType === 1) op('E', n._n, n.localName); else op('T', n._n, n._p && n._p.localName === 'script' ? '' : n._t); n._d |= 3; if (!n._q) { n._q = true; dirty.push(n) } }
function flush() {
  for (let i = 0; i < dirty.length; i++) {
    const n = dirty[i]; if (!n._live || !n._q) continue
    n._q = false; if (n === document || n.nodeType === 8) { n._d = 0; continue }
    if (n._n < 0) { assign(n); n._q = false }
    const d = n._d; n._d = 0
    if (n.nodeType === 3) { if (d & 4) op('T', n._n, n._t); continue }
    if (d & 1) { attr(n, 'style'); const a = []; for (const [k, v] of n._a) if (!(k === 'value' && n._v !== undefined) && !(k === 'checked' && n._c !== undefined) && !(k === 'selected' && n._c !== undefined) && !k.startsWith('on')) a.push(k, v); if (n._v !== undefined) a.push('value', n._v); if (n._c) a.push(n.localName === 'option' ? 'selected' : 'checked', ''); op('A', n._n, ...a) }
    if (d & 2) { const k = []; if (n._k && n.localName !== 'noscript' && n.localName !== 'script') for (const x of n._k) if (x.nodeType !== 8) { if (x._n < 0) assign(x); k.push(x._n) } op('K', n._n, k.join(',')) }
    if (n.localName === 'style' && d & 10) op('V', n._n, media(attr(n, 'media') || 'all') ? n.textContent + (n._sh ? n._sh.rules.map(r => r.cssText).join('\n') : '') : '')
    if (n.localName === 'title' && d & 2) op('Y', document.title)
  }
  dirty = []
}
const finish = () => {
  if (unhandled.size) { const v = [...unhandled]; unhandled.clear(); for (const [p, r] of v) { const e = new PromiseRejectionEvent('unhandledrejection', { cancelable: true, promise: p, reason: r }); if (fire(window, e)) { say(2, ['Uncaught promise error:', r]); if (tap) tap.fail(r, true) } } }
  flush()
  if (stored) { stored = false; op('D', JSON.stringify([[...local], [...session]])) }
  if (prevented) { prevented = false; op('P') }
  if (wantRects) op('R')
  op('Q', nextWake())
  const s = out.join(RS); out = []; return s
}
const buildFrom = s => {
  const v = s.split(RS); N.length = 0
  for (let i = 0; i < v.length; i++) {
    const f = v[i].split(US), p = +f[0]; let n
    if (f[1]) { const par = p >= 0 ? N[p] : null; n = make(f[1], par && par._ns === SVGNS && par.localName !== 'foreignobject' || f[1] === 'svg' ? SVGNS : undefined); for (let k = 2; k + 1 < f.length; k += 2) n._a.set(f[k], f[k + 1]) } else n = new Text(f[2])
    n._n = i; N.push(n); if (p >= 0) { const par = N[p], t = par.localName === 'template' ? par.content : par, k = t.childNodes; n._p = t; n._i = k.length; k.push(n) }
  }
  next = v.length; html = N[0]; head = N[1]; body = N[2]; html._p = document; document.childNodes.push(html)
  for (const x of N) if (x.localName === 'noscript' && x._k && x._k.length) { const t = new Text(inner(x)); for (const k of x._k) k._p = null; hide(x, '_k', new NodeList()); t._p = x; x._k.push(t); t._n = 0x7fffffff }
  const st = [html]; while (st.length) { const x = st.pop(); x._live = true; if (x._a) { const id = x._a.get('id'); if (id) idAdd(x, id); if (x.localName === 'link' && attr(x, 'href')) hide(x, '_href', attr(x, 'href') + attr(x, 'media')) } if (x._k) for (let i = x._k.length - 1; i >= 0; i--) st.push(x._k[i]) }
}
const KEYS = { 'Enter': 13, 'Escape': 27, 'Tab': 9, 'Backspace': 8, 'Delete': 46, 'ArrowLeft': 37, 'ArrowUp': 38, 'ArrowRight': 39, 'ArrowDown': 40, ' ': 32, 'Home': 36, 'End': 35, 'PageUp': 33, 'PageDown': 34, 'Shift': 16, 'Control': 17, 'Alt': 18 }
const mouse = (type, t, f, o = {}) => { const m = +f[6] || 0, x = +f[2], y = +f[3]; const r = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, x, y, pageX: x, pageY: y + scrollY_, screenX: x, screenY: y, button: +f[4] || 0, buttons: /down/.test(type) || f[5] === '1' ? 1 : 0, which: 1, detail: 1, ctrlKey: !!(m & 1), shiftKey: !!(m & 2), altKey: !!(m & 4), ...o }; const b = t._r ? t._r() : [0, 0]; r.offsetX = x - b[0]; r.offsetY = y - b[1]; const e = new (/^pointer/.test(type) ? PointerEvent : MouseEvent)(type, r); e.isTrusted = true; return e }
const el = i => { let n = N[+i]; while (n && n.nodeType !== 1) n = n._p; return n && n._live ? n : null }
const hover = (t, f) => {
  if (t === hovered) return
  const o = hovered && hovered._live ? hovered : null; hovered = t; version++
  const up = e => { const r = []; while (e && e.nodeType === 1) { r.push(e); e = e._p } return r }, a = up(o), b = up(t)
  if (o) { fire(o, mouse('pointerout', o, f, { relatedTarget: t })); fire(o, mouse('mouseout', o, f, { relatedTarget: t })); for (const x of a) if (!b.includes(x)) { fire(x, mouse('pointerleave', x, f, { bubbles: false, relatedTarget: t })); fire(x, mouse('mouseleave', x, f, { bubbles: false, relatedTarget: t })) } }
  if (t) { fire(t, mouse('pointerover', t, f, { relatedTarget: o })); fire(t, mouse('mouseover', t, f, { relatedTarget: o })); for (const x of b.reverse()) if (!a.includes(x)) { fire(x, mouse('pointerenter', x, f, { bubbles: false, relatedTarget: o })); fire(x, mouse('mouseenter', x, f, { bubbles: false, relatedTarget: o })) } }
}
const OPS = {
  init(a, b) {
    now0 = __now(); date0 = Date.now()
    const f = b.split(US); here = new URL(f[0]); vw = +f[1]; vh = +f[2]; document._quirk = f[3] === '1'; referrer = f[4] || ''; window.origin = here.origin
    if (f[5]) try { const [l, s] = JSON.parse(f[5]); for (const [k, v] of l) local.set(k, v); for (const [k, v] of s) session.set(k, v) } catch (e) {}
    buildFrom(a); hide(document, 'readyState', 'loading')
  },
  begin(a) { running = N[+a] || null; if (running) hide(running, '_ran', true) }, end(a, b) { const x = running; running = null; if (b) say(2, [b]); if (x && attr(x, 'src')) fire(x, new Event('load')) },
  fail(a) { const x = N[+a]; if (x) fire(x, new Event('error')) },
  ready() { document.readyState = 'interactive'; fire(document, new Event('readystatechange')); fire(document, new Event('DOMContentLoaded', { bubbles: true })) },
  load() { document.readyState = 'complete'; fire(document, new Event('readystatechange')); fire(window, new Event('load')); fire(window, new PageTransitionEvent('pageshow')) },
  tick() { tick() },
  transition(a) { const t = el(a); if (t) fire(t, new TransitionEvent('transitionend', { bubbles: true, propertyName: 'transform' })) },
  layout(a) {
    known = +a; laid = version; look()
    if (!blind.size) return
    const b = [...blind]; blind.clear(); if (Date.now() - blindAt > 3000) blindN = 0
    if (blindN < 3 && b.some(e => e._live && e._n >= 0 && e._n < known && rect(e._n, 2) > 0)) { blindN++; blindAt = Date.now(); fire(window, new Event('resize')); fire(document, new Event('scroll', { bubbles: true })) }
  },
  rolled(a, b) { const e = N[+a]; if (e && e._live) { hide(e, '_sy', +b); fire(e, new Event('scroll')) } },
  scroll(a) { scrollY_ = +a; fire(document, new Event('scroll', { bubbles: true })); fire(window, new Event('scroll')); look() },
  size(a) { const f = a.split(US); vw = +f[0]; vh = +f[1]; fire(window, new Event('resize')); for (const m of queries) { const n = m.matches; if (n !== m._was) { m._was = n; const e = new Event('change'); e.matches = n; e.media = m.media; fire(m, e); if (m.onchange) safe(m.onchange, m, e) } } },
  shown(a) { hiddenTab = a === '0'; fire(document, new Event('visibilitychange', { bubbles: true })) },
  reply(a, b) { const f = a.split(US), d = nets.get(+f[0]); if (!d) return; nets.delete(+f[0]); safe(d, null, { status: +f[1], url: f[2], type: f[3], error: f[4], body: b }) },
  say(a, b) { say(+a, [b]) },
  mouse(a) {   // kind, node, x, y, button, -, modifiers
    const f = a.split(US), type = f[0], t = el(f[1]) || body
    if (type === 'move') { hover(t, f); fire(t, mouse('pointermove', t, f)); fire(t, mouse('mousemove', t, f)); return }
    if (type === 'wheelup' || type === 'wheeldown') { const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, composed: true, view: window, clientX: +f[2], clientY: +f[3], deltaY: type === 'wheelup' ? -90 : 90 }); e.isTrusted = true; if (!fire(t, e)) prevented = true; return }
    if (type === 'dblclick') { fire(t, mouse('dblclick', t, f, { detail: 2 })); return }
    if (type === 'down') { hover(t, f); fire(t, mouse('pointerdown', t, f)); if (!fire(t, mouse('mousedown', t, f))) return; let x = t; while (x && x.nodeType === 1 && x.tabIndex < 0) x = x._p; if (x && x.nodeType === 1) { if (x !== focused) { const o = focused; if (o) blurIt(o, x); focused = x; fire(x, new FocusEvent('focus', { relatedTarget: o })); fire(x, new FocusEvent('focusin', { bubbles: true, relatedTarget: o })) } } else if (focused) blurIt(focused, null); return }
    if (type === 'up') { fire(t, mouse('pointerup', t, f)); fire(t, mouse('mouseup', t, f)); return }
    if (type === 'click') { const l = t.closest('label'); if (!fire(t, mouse('click', t, f))) prevented = true; else if (l && l.control && l.control !== t && !l.control.contains(t)) { if (!fire(l.control, mouse('click', l.control, f))) prevented = true } return }
    if (!fire(t, mouse(type, t, f))) prevented = true
  },
  key(a) { const f = a.split(US), t = focused || body, m = +f[2] || 0, k = f[1], c = KEYS[k] || (k.length === 1 ? k.toUpperCase().charCodeAt(0) : 0), o = { bubbles: true, cancelable: true, composed: true, view: window, key: k, code: k.length === 1 ? /[a-z]/i.test(k) ? 'Key' + k.toUpperCase() : /\d/.test(k) ? 'Digit' + k : k === ' ' ? 'Space' : '' : k, keyCode: c, which: c, ctrlKey: !!(m & 1), shiftKey: !!(m & 2), altKey: !!(m & 4) }; const e = new KeyboardEvent(f[0], o); if (!fire(t, e)) prevented = true; else if (f[0] === 'keydown' && (k.length === 1 || k === 'Enter') && !o.ctrlKey) { const cc = k === 'Enter' ? 13 : k.charCodeAt(0); if (!fire(t, new KeyboardEvent('keypress', { ...o, charCode: cc, keyCode: cc, which: cc }))) prevented = true } },
  input(a, b) { const t = N[+a]; if (!t) return; if (focused !== t) focused = t; hide(t, '_v', b); fire(t, new InputEvent('input', { bubbles: true, data: b.slice(-1) })) },
  change(a, b) { const t = N[+a]; if (!t) return; if (b === '+' || b === '-') { if (b === '+' && t.type === 'radio') soleRadio(t); hide(t, '_c', b === '+'); version++; fire(t, new Event('input', { bubbles: true })) } else if (b !== '') { t.selectedIndex = +b; fire(t, new Event('input', { bubbles: true })) } fire(t, new Event('change', { bubbles: true })) },
  focus(a) { const t = +a >= 0 ? N[+a] : null; if (t === focused) return; const o = focused; if (o) blurIt(o, t); if (t && t._live) { focused = t; fire(t, new FocusEvent('focus', { relatedTarget: o })); fire(t, new FocusEvent('focusin', { bubbles: true, relatedTarget: o })) } },
  submit(a, b) { const t = N[+a]; if (t && !fire(t, new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: b ? N[+b] || null : null }))) prevented = true },
  url(a) { const old = here.href; here = new URL(a); if (old !== a) { fire(window, new PopStateEvent('popstate', { state })); fire(window, new HashChangeEvent('hashchange', { oldURL: old, newURL: a })) } },
  run(a) { (0, eval)(a) },
  // Remote inspection; only the browser process sends these (docs in src/cdp.blood)
  cdpon(a) { if (!tap) { tap = kit.inspect()({ window, N, op, fire, asUser, flush, say, rewrite, scrollTo: y => window.scrollTo(0, y), viewport: () => [vw, vh], rects: () => { wantRects = true } }, kit); tap.on(+a) } },
  world(a) { if (tap) tap.world(+a) }, bind(a, b) { if (tap) tap.bind(a, b ? +b : 0) }, early(a, b) { if (tap) tap.early(+a, b) },
  cdp(a, b) { if (tap) tap.call(a, b) },
  eval(a) { let r; try { r = (0, eval)(a) } catch (e) { say(2, [e]); return } window.$_ = r; op('C', 4, show(r, 1).slice(0, 2000)) },
}
const USER = new Set(['mouse', 'key', 'input', 'change', 'submit'])
hide(window, '__crimson', (o, a, b) => { if (USER.has(o) && !a.startsWith('move') && !a.startsWith('wheel')) asUser(() => safe(OPS[o], null, a, b)); else safe(OPS[o], null, a, b); drain(); return finish() })
})(globalThis)
