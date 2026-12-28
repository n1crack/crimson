// ---- tree

class NodeList extends Array {
  static get [Symbol.species]() {
    return Array
  }
  item(i) {
    return this[i] || null
  }
  namedItem(n) {
    return this.find(x => x.id === n || x.getAttribute('name') === n) || null
  }
}
class HTMLCollection extends NodeList {}
window.NodeList = NodeList
window.HTMLCollection = HTMLCollection
const list = a => {
  const l = new NodeList()
  for (let i = 0; i < a.length; i++) l.push(a[i])
  return l
}
const mark = (n, f) => {
  n._d |= f
  if (!n._q && n._live) {
    n._q = true
    dirty.push(n)
  }
}
const ids = new Map() // id -> connected elements
// Scripts can reach an element with an id directly by name: <div id=box> -> box
const named = v => {
  if (/^[A-Za-z_$][\w$]*$/.test(v) && !(v in window))
    Object.defineProperty(Object.getPrototypeOf(window), v, {
      configurable: true,
      enumerable: false,
      get() {
        const l = ids.get(v)
        return (l && l[0]) || undefined
      },
      set(x) {
        Object.defineProperty(window, v, { value: x, writable: true, enumerable: true, configurable: true })
      },
    })
}
const idAdd = (e, v) => {
  if (!v) return
  if (!ids.has(v)) named(v)
  const l = ids.get(v)
  if (l) l.push(e)
  else ids.set(v, [e])
}
const idDel = (e, v) => {
  const l = ids.get(v)
  if (!l) return
  const i = l.indexOf(e)
  if (i >= 0) l.splice(i, 1)
  if (!l.length) ids.delete(v)
}
const born = [] // newly connected scripts, custom elements
const enter = n => {
  const st = [n]
  while (st.length) {
    const x = st.pop()
    if (x._live) continue
    x._live = true
    if (x._n < 0 || x._d) {
      x._q = true
      dirty.push(x)
    }
    if (x._a) {
      const id = x._a.get('id')
      if (id) idAdd(x, id)
      idxAdd(x)
      if (
        x.localName === 'script'
          ? !x._ran
          : x.localName === 'link' || x.localName === 'style' || x.localName.includes('-') || x._ce
      )
        born.push(x)
    }
    if (x._k) for (let i = x._k.length - 1; i >= 0; i--) st.push(x._k[i])
  }
}
const leave = n => {
  const st = [n]
  while (st.length) {
    const x = st.pop()
    if (!x._live) continue
    x._live = false
    x._q = false
    if (x._a) {
      const id = x._a.get('id')
      if (id) idDel(x, id)
      idxDel(x)
      if (x._ce && x.disconnectedCallback) safe(x.disconnectedCallback, x)
      if (x.localName === 'style') op('V', x._n, '')
    }
    if (x === focused) focused = null
    if (x._k) for (const k of x._k) st.push(k)
  }
}
const settle = () => {
  // runs the connected scripts
  while (born.length) {
    const x = born.shift()
    if (!x._live) continue
    if (x.localName === 'script') runScript(x)
    else if (x.localName === 'link') sheetLink(x)
    else if (x.localName === 'style') {
      x._css = true
      fakeLoad(x)
    } else upgrade(x)
  }
}
const observers = new Set()
const record = (type, target, o) => {
  if (!observers.size) return
  for (const m of observers)
    for (const w of m._t) {
      const opt = w.o
      if (w.n !== target && !(opt.subtree && w.n.contains(target))) continue
      if (
        type === 'childList'
          ? !opt.childList
          : type === 'attributes'
            ? !(opt.attributes || (opt.attributes === undefined && (opt.attributeFilter || opt.attributeOldValue))) ||
              (opt.attributeFilter && !opt.attributeFilter.includes(o.attributeName))
            : !opt.characterData
      )
        continue
      m._r.push({
        type,
        target,
        addedNodes: new NodeList(),
        removedNodes: new NodeList(),
        previousSibling: null,
        nextSibling: null,
        attributeName: null,
        oldValue: null,
        ...o,
      })
      if (!m._w) {
        m._w = true
        queueMicrotask(() => {
          m._w = false
          const r = m._r
          m._r = []
          if (r.length) safe(m._f, m, r, m)
        })
      }
      break
    }
}
class MutationObserver {
  constructor(f) {
    this._f = f
    this._t = []
    this._r = []
  }
  observe(n, o) {
    this._t = this._t.filter(x => x.n !== n)
    this._t.push({ n, o: o || {} })
    observers.add(this)
  }
  disconnect() {
    this._t = []
    this._r = []
    observers.delete(this)
  }
  takeRecords() {
    const r = this._r
    this._r = []
    return r
  }
}
window.MutationObserver = window.WebKitMutationObserver = MutationObserver

class Node extends EventTarget {
  constructor() {
    super()
    hide(this, '_n', -1)
    hide(this, '_d', 0)
    hide(this, '_q', false)
    hide(this, '_live', false)
    hide(this, '_p', null)
    hide(this, '_i', 0)
    hide(this, '_l', null)
  }
  get parentNode() {
    return this._p
  }
  get parentElement() {
    return this._p && this._p.nodeType === 1 ? this._p : null
  }
  get childNodes() {
    return this._k || (hide(this, '_k', new NodeList()), this._k)
  }
  get firstChild() {
    return (this._k && this._k[0]) || null
  }
  get lastChild() {
    return (this._k && this._k[this._k.length - 1]) || null
  }
  get _at() {
    const k = this._p._k
    if (k[this._i] !== this) this._i = k.indexOf(this)
    return this._i
  }
  get nextSibling() {
    return (this._p && this._p._k[this._at + 1]) || null
  }
  get previousSibling() {
    return (this._p && this._p._k[this._at - 1]) || null
  }
  get isConnected() {
    return this._live
  }
  get ownerDocument() {
    return this === document ? null : document
  }
  get baseURI() {
    return base()
  }
  get nodeValue() {
    return null
  }
  set nodeValue(v) {}
  get textContent() {
    if (this._tv === words) return this._tx
    const s = this._text()
    if (this._k && this._k.length) {
      keep(this, '_tv', words)
      keep(this, '_tx', s)
    }
    return s
  }
  _text() {
    let s = ''
    const st = [this]
    while (st.length) {
      const x = st.pop()
      if (x.nodeType === 3) s += x._t
      else if (x._k) for (let i = x._k.length - 1; i >= 0; i--) st.push(x._k[i])
    }
    return s
  }
  set textContent(v) {
    this.replaceChildren(...(v === null || v === undefined || v === '' ? [] : [new Text(v)]))
  }
  hasChildNodes() {
    return !!(this._k && this._k.length)
  }
  contains(n) {
    while (n) {
      if (n === this) return true
      n = n._p
    }
    return false
  }
  getRootNode() {
    let n = this
    while (n._p) n = n._p
    return n
  }
  isSameNode(n) {
    return n === this
  }
  isEqualNode(n) {
    return n === this || (!!n && n.nodeType === this.nodeType && (this.outerHTML || this._t) === (n.outerHTML || n._t))
  }
  normalize() {}
  compareDocumentPosition(b) {
    if (b === this) return 0
    const up = n => {
        const r = []
        while (n) {
          r.unshift(n)
          n = n._p
        }
        return r
      },
      x = up(this),
      y = up(b)
    if (x[0] !== y[0]) return 1 | 32 | 4
    let i = 0
    while (i < x.length && i < y.length && x[i] === y[i]) i++
    if (i === x.length) return 20
    if (i === y.length) return 10
    return x[i]._at < y[i]._at ? 4 : 2
  }
  _put(n, at) {
    if (!(n instanceof Node)) throw new TypeError('Failed to insert: parameter is not a Node')
    const add = n.nodeType === 11 ? (n._k ? n._k.slice() : []) : [n]
    if (n.contains(this)) throw new DOMException('The new child element contains the parent.', 'HierarchyRequestError')
    let before = at || null
    if (before && before._p !== this)
      throw new DOMException(
        'The node before which the new node is to be inserted is not a child of this node.',
        'NotFoundError',
      )
    if (before === n) before = n.nextSibling
    for (const x of add) if (x._p) x._p._cut(x)
    const k = this.childNodes
    let i = before ? before._at : k.length
    if (i === k.length)
      for (const x of add) {
        x._i = k.length
        k.push(x)
      }
    else k.splice(i, 0, ...add)
    for (const x of add) x._p = this
    version++
    tree++
    words++
    mark(this, 2)
    if (this._live) for (const x of add) enter(x)
    if (add.length)
      record('childList', this, { addedNodes: list(add), previousSibling: k[i - 1] || null, nextSibling: before })
    if (this.localName === 'style' && this._live) mark(this, 8)
    if (this._live && !settling) {
      settling = true
      try {
        settle()
      } finally {
        settling = false
      }
    }
    return n
  }
  _cut(n) {
    const i = n._at,
      k = this._k
    k.splice(i, 1)
    n._p = null
    version++
    tree++
    words++
    mark(this, 2)
    if (n._live) leave(n)
    record('childList', this, { removedNodes: list([n]), previousSibling: k[i - 1] || null, nextSibling: k[i] || null })
  }
  appendChild(n) {
    return this._put(n, null)
  }
  insertBefore(n, b) {
    return this._put(n, b)
  }
  removeChild(n) {
    if (!n || n._p !== this)
      throw new DOMException('The node to be removed is not a child of this node.', 'NotFoundError')
    this._cut(n)
    return n
  }
  replaceChild(n, o) {
    const b = o.nextSibling
    this.removeChild(o)
    this._put(n, b === n ? n.nextSibling : b)
    return o
  }
  cloneNode(deep) {
    let c
    if (this.nodeType === 3) return new Text(this._t)
    if (this.nodeType === 8) return new Comment(this._t)
    if (this.nodeType === 11) c = new DocumentFragment()
    else {
      c = make(this.localName, this._ns)
      for (const [k, v] of this._a) c._a.set(k, v)
      if (this._v !== undefined) c._v = this._v
      if (this._c !== undefined) c._c = this._c
      if (this._ran) c._ran = true
      if (this._tpl && deep) c._tpl = this._tpl.cloneNode(true)
    }
    if (deep && this._k) for (const x of this._k) c.appendChild(x.cloneNode(true))
    return c
  }
}
let settling = false
/* Grows whenever text or the tree changes: version of the textContent cache */
let words = 0
Object.assign(Node, {
  ELEMENT_NODE: 1,
  TEXT_NODE: 3,
  COMMENT_NODE: 8,
  DOCUMENT_NODE: 9,
  DOCUMENT_FRAGMENT_NODE: 11,
  DOCUMENT_POSITION_DISCONNECTED: 1,
  DOCUMENT_POSITION_PRECEDING: 2,
  DOCUMENT_POSITION_FOLLOWING: 4,
  DOCUMENT_POSITION_CONTAINS: 8,
  DOCUMENT_POSITION_CONTAINED_BY: 16,
})
Object.assign(Node.prototype, {
  ELEMENT_NODE: 1,
  TEXT_NODE: 3,
  COMMENT_NODE: 8,
  DOCUMENT_NODE: 9,
  DOCUMENT_FRAGMENT_NODE: 11,
})
class CharacterData extends Node {
  constructor(t) {
    super()
    hide(this, '_t', t === undefined ? '' : String(t))
  }
  get data() {
    return this._t
  }
  set data(v) {
    const old = this._t
    this._t = v === null ? '' : String(v)
    version++
    words++
    mark(this, 4)
    if (this._p && this._p.localName === 'style') mark(this._p, 8)
    record('characterData', this, { oldValue: old })
  }
  get nodeValue() {
    return this._t
  }
  set nodeValue(v) {
    this.data = v
  }
  get textContent() {
    return this._t
  }
  set textContent(v) {
    this.data = v
  }
  get length() {
    return this._t.length
  }
  appendData(s) {
    this.data += s
  }
  deleteData(o, c) {
    this.data = this._t.slice(0, o) + this._t.slice(o + c)
  }
  insertData(o, s) {
    this.data = this._t.slice(0, o) + s + this._t.slice(o)
  }
  replaceData(o, c, s) {
    this.data = this._t.slice(0, o) + s + this._t.slice(o + c)
  }
  substringData(o, c) {
    return this._t.substr(o, c)
  }
  splitText(o) {
    const t = new Text(this._t.slice(o))
    this.data = this._t.slice(0, o)
    if (this._p) this._p.insertBefore(t, this.nextSibling)
    return t
  }
}
class Text extends CharacterData {
  get nodeType() {
    return 3
  }
  get nodeName() {
    return '#text'
  }
  get wholeText() {
    return this._t
  }
}
class Comment extends CharacterData {
  get nodeType() {
    return 8
  }
  get nodeName() {
    return '#comment'
  }
}
