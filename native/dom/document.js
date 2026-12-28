// ---- document

class Document extends Node {
  get nodeType() {
    return 9
  }
  get nodeName() {
    return '#document'
  }
  get documentElement() {
    return this === document ? html : this.children[0] || null
  }
  get head() {
    return this === document ? head : this.querySelector('head')
  }
  get body() {
    return this === document ? body : this.querySelector('body') || this._b || null
  }
  set body(v) {}
  get title() {
    const t = this.querySelector('title')
    return t ? t.textContent.replace(/\s+/g, ' ').trim() : ''
  }
  set title(v) {
    let t = this.querySelector('title')
    if (!t) {
      t = make('title')
      ;(this.head || html).appendChild(t)
    }
    t.textContent = v
    if (this === document) op('Y', v)
  }
  getElementById(i) {
    if (this !== document) return walkEls(this, e => e.id === i)[0] || null
    const l = ids.get(String(i))
    if (!l) return null
    if (l.length > 1) return walkEls(document, e => e.id === String(i))[0] || null
    return l[0]
  }
  getElementsByName(n) {
    return walkEls(this, e => attr(e, 'name') === n)
  }
  createElement(t) {
    return make(t)
  }
  createElementNS(ns, t) {
    return make(String(t).replace(/^.*:/, ''), ns)
  }
  createTextNode(t) {
    return new Text(t)
  }
  createComment(t) {
    return new Comment(t)
  }
  createDocumentFragment() {
    return new DocumentFragment()
  }
  createAttribute(n) {
    return { name: n, value: '' }
  }
  createEvent(t) {
    const C = window[{ HTMLEvents: 'Event', Events: 'Event', MouseEvents: 'MouseEvent', UIEvents: 'UIEvent' }[t] || t]
    return new (C || Event)('')
  }
  createRange() {
    return new Range()
  }
  createTreeWalker(r, w = 0xffffffff, f) {
    return new TreeWalker(r, w, f)
  }
  createNodeIterator(r, w, f) {
    return new TreeWalker(r, w, f)
  }
  importNode(n, d) {
    return n.cloneNode(d)
  }
  adoptNode(n) {
    if (n._p) n._p._cut(n)
    return n
  }
  get activeElement() {
    return focused || body
  }
  get scrollingElement() {
    return html
  }
  get currentScript() {
    return running
  }
  get defaultView() {
    return window
  }
  get location() {
    return location
  }
  set location(v) {
    location.href = v
  }
  get URL() {
    return location.href
  }
  get documentURI() {
    return location.href
  }
  get domain() {
    return location.hostname
  }
  set domain(v) {}
  get compatMode() {
    return this._quirk ? 'BackCompat' : 'CSS1Compat'
  }
  get characterSet() {
    return 'UTF-8'
  }
  get charset() {
    return 'UTF-8'
  }
  get inputEncoding() {
    return 'UTF-8'
  }
  get contentType() {
    return 'text/html'
  }
  get doctype() {
    return { name: 'html', nodeType: 10 }
  }
  get visibilityState() {
    return hiddenTab ? 'hidden' : 'visible'
  }
  get hidden() {
    return hiddenTab
  }
  hasFocus() {
    return !hiddenTab
  }
  get forms() {
    return this.getElementsByTagName('form')
  }
  get images() {
    return this.getElementsByTagName('img')
  }
  get links() {
    return walkEls(this, e => e.localName === 'a' && e._a.has('href'))
  }
  get scripts() {
    return this.getElementsByTagName('script')
  }
  get styleSheets() {
    return walkEls(this, e => e.localName === 'style').map(e => e.sheet)
  }
  get all() {
    return walkEls(this, () => true)
  }
  get cookie() {
    return [...jar].map(([k, v]) => k + '=' + v).join('; ')
  }
  set cookie(s) {
    const p = String(s).split(';'),
      i = p[0].indexOf('='),
      k = i < 0 ? '' : p[0].slice(0, i).trim(),
      v = p[0].slice(i + 1).trim()
    let dead = false
    for (const a of p.slice(1)) {
      const [n, x] = a.split('='),
        t = lower(n.trim())
      if (t === 'max-age' && +x <= 0) dead = true
      if (t === 'expires' && Date.parse(x) < Date.now()) dead = true
    }
    if (dead) jar.delete(k)
    else jar.set(k, v)
  }
  write(...a) {
    if (this._w !== undefined) {
      hide(this, '_w', this._w + a.join(''))
      return
    }
    const f = new DocumentFragment()
    parseInto(f, a.join(''))
    if (running && running._p) running._p.insertBefore(f, running.nextSibling)
    else body.appendChild(f)
  }
  writeln(...a) {
    this.write(...a, '\n')
  }
  open() {
    if (!running && this.readyState !== 'loading') {
      hide(this, '_w', '')
      body.replaceChildren()
      head.replaceChildren()
    }
    return this
  }
  close() {
    const w = this._w
    if (w !== undefined) {
      hide(this, '_w', undefined)
      rewrite(w)
    }
  }
  execCommand() {
    return false
  }
  queryCommandSupported() {
    return false
  }
  elementFromPoint(x, y) {
    wantRects = true
    let r = body
    for (;;) {
      const k = r.children
      let f = null
      for (const c of k) {
        const q = c._r()
        if (x >= q[0] && x < q[0] + q[2] && y >= q[1] && y < q[1] + q[3]) f = c
      }
      if (!f) return r
      r = f
    }
  }
  elementsFromPoint(x, y) {
    const r = []
    let e = this.elementFromPoint(x, y)
    while (e) {
      r.push(e)
      e = e.parentElement
    }
    return r
  }
  getSelection() {
    return selection
  }
  get fonts() {
    return {
      ready: Promise.resolve(),
      load: () => Promise.resolve([]),
      check: () => true,
      addEventListener() {},
      forEach() {},
    }
  }
  get implementation() {
    return {
      createHTMLDocument(t) {
        return newDoc('<title>' + (t || '') + '</title>')
      },
      hasFeature: () => true,
    }
  }
  get referrer() {
    return referrer
  }
  get lastModified() {
    return new Date().toString()
  }
  get fullscreenElement() {
    return null
  }
  get dir() {
    return html.dir
  }
}
mixParent(Document.prototype)
handlers(Document.prototype)
// Replaces the whole document's contents (document.close after open and write): it loads again as a new page would
const HEADY = new Set(['title', 'meta', 'link', 'style', 'script', 'base', 'noscript', 'template'])
const rewrite = s => {
  hide(document, 'readyState', 'loading')
  fire(document, new Event('readystatechange'))
  s = String(s)
  const h = [],
    b = [],
    bodyAt = /<body\b(?:"[^"]*"|'[^']*'|[^>"'])*>/i.exec(s),
    htmlAt = /<html\b(?:"[^"]*"|'[^']*'|[^>"'])*>/i.exec(s)
  const parts = t => {
    const f = new DocumentFragment()
    parseInto(f, t)
    return Array.from(f.childNodes)
  }
  // The parser skips html and body tags: their attributes are read from a stand-in
  const same = (to, m) => {
    for (const a of Array.from(to.attributes)) to.removeAttribute(a.name)
    if (m) {
      const e = parts('<div' + m[0].slice(5))[0]
      if (e && e.attributes) for (const a of Array.from(e.attributes)) to.setAttribute(a.name, a.value)
    }
  }
  same(html, htmlAt)
  same(body, bodyAt)
  for (const n of parts(bodyAt ? s.slice(0, bodyAt.index) : s))
    if (!b.length && (HEADY.has(n.localName) || (n.nodeType !== 1 && !String(n.nodeValue || '').trim()))) h.push(n)
    else b.push(n)
  if (bodyAt) b.push(...parts(s.slice(bodyAt.index + bodyAt[0].length)))
  head.replaceChildren(...h)
  body.replaceChildren(...b)
  op('DW')
}
const newDoc = s => {
  const d = new Document(),
    h = make('html'),
    hd = make('head'),
    b = make('body'),
    k = (p, c) => {
      c._p = p
      p.childNodes.push(c)
    }
  k(d, h)
  k(h, hd)
  k(h, b)
  parseInto(b, String(s))
  return d
}
window.DOMParser = class {
  parseFromString(s) {
    return newDoc(s)
  }
}
window.XMLSerializer = class {
  serializeToString(n) {
    return outer(n)
  }
}
class TreeWalker {
  constructor(r, w, f) {
    this.root = this.currentNode = r
    this._w = w || 0xffffffff
    this._f = f ? (typeof f === 'function' ? f : f.acceptNode.bind(f)) : null
  }
  _ok(n) {
    return !!(this._w & (1 << (n.nodeType - 1))) && (!this._f || this._f(n) === 1)
  }
  nextNode() {
    let n = this.currentNode
    for (;;) {
      if (n.firstChild) n = n.firstChild
      else {
        while (n && n !== this.root && !n.nextSibling) n = n._p
        if (!n || n === this.root) return null
        n = n.nextSibling
      }
      if (this._ok(n)) return (this.currentNode = n)
    }
  }
}
class Range {
  constructor() {
    this.startContainer = this.endContainer = document
    this.startOffset = this.endOffset = 0
    this.collapsed = true
  }
  get commonAncestorContainer() {
    return this.startContainer
  }
  setStart(n, o) {
    this.startContainer = n
    this.startOffset = o
  }
  setEnd(n, o) {
    this.endContainer = n
    this.endOffset = o
  }
  setStartBefore() {}
  setEndAfter() {}
  selectNode(n) {
    this.startContainer = n
  }
  selectNodeContents(n) {
    this.startContainer = this.endContainer = n
  }
  collapse() {}
  cloneRange() {
    return new Range()
  }
  detach() {}
  deleteContents() {}
  createContextualFragment(s) {
    const f = new DocumentFragment()
    parseInto(f, s)
    return f
  }
  getBoundingClientRect() {
    return this.startContainer._r ? this.startContainer.getBoundingClientRect() : new DOMRect()
  }
  getClientRects() {
    return []
  }
  insertNode(n) {
    this.startContainer.appendChild(n)
  }
  toString() {
    return this.startContainer.textContent
  }
}
window.Range = Range
const selection = {
  rangeCount: 0,
  isCollapsed: true,
  type: 'None',
  anchorNode: null,
  focusNode: null,
  getRangeAt: () => new Range(),
  removeAllRanges() {},
  addRange() {},
  collapse() {},
  selectAllChildren() {},
  toString: () => '',
}
window.NodeFilter = {
  FILTER_ACCEPT: 1,
  FILTER_REJECT: 2,
  FILTER_SKIP: 3,
  SHOW_ALL: 0xffffffff,
  SHOW_ELEMENT: 1,
  SHOW_TEXT: 4,
  SHOW_COMMENT: 128,
}
Object.assign(window, {
  Attr,
  NamedNodeMap,
  Node,
  Element,
  HTMLElement,
  SVGElement,
  Text,
  Comment,
  CharacterData,
  Document,
  HTMLDocument: Document,
  DocumentFragment,
  SVGSVGElement: class extends SVGElement {},
  Attr: class Attr {},
  StyleSheet: class {},
})
class DOMException extends Error {
  constructor(m, n) {
    super(m)
    this.name = n || 'Error'
    this.code = { NotFoundError: 8, SyntaxError: 12, AbortError: 20, HierarchyRequestError: 3 }[n] || 0
  }
}
Object.defineProperty(DOMException.prototype, 'name', { value: 'Error', writable: true, configurable: true })
window.DOMException = DOMException

const document = new Document()
document._live = true
let html = null,
  head = null,
  body = null,
  hiddenTab = false,
  referrer = ''
const jar = new Map()
window.document = document

// ---- addresses

const pct = (s, re) =>
  String(s)
    .replace(re, c => encodeURIComponent(c))
    .replace(/%25([0-9a-f]{2})/gi, '%$1')
function split(u) {
  const m =
    /^([a-z][a-z0-9+.-]*:)(?:\/\/(?:([^\/?#@]*)@)?(\[[^\]]*\]|[^\/?#:]*)(?::(\d*))?)?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(u)
  if (!m) return null
  const p = m[1].toLowerCase(),
    special = /^(https?|ftp|wss?|file):$/.test(p)
  return {
    p,
    special,
    user: m[2] || '',
    h: (m[3] || '').toLowerCase(),
    port: m[4] && m[4] !== { 'http:': '80', 'https:': '443', 'ws:': '80', 'wss:': '443' }[p] ? m[4] : '',
    path: special ? dots(m[5] || '/') : m[5],
    q: m[6] && m[6] !== '?' ? m[6] : '',
    f: m[7] && m[7] !== '#' ? m[7] : '',
    slashes: /^[^:]+:\/\//.test(u),
  }
}
const dots = p => {
  const o = []
  const v = p.split('/')
  v.forEach((x, i) => {
    if (x === '..') {
      if (o.length > 1) o.pop()
      if (i === v.length - 1) o.push('')
    } else if (x === '.') {
      if (i === v.length - 1) o.push('')
    } else o.push(x)
  })
  return o.join('/') || '/'
}
const join = (u, b) => {
  u = String(u)
    .trim()
    .replace(/[\t\n\r]/g, '')
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) {
    if (/^(https?|wss?):\/*/i.test(u)) u = u.replace(/^([a-z]+:)[\/\\]*/i, '$1//')
    return split(u)
  }
  const c = b && split(b)
  if (!c) return null
  if (u.startsWith('//')) return split(c.p + u)
  if (!c.special) return u.startsWith('#') || !u ? { ...c, f: u } : null
  if (!u) return { ...c, f: '' }
  if (u[0] === '#') return { ...c, f: u === '#' ? '' : u }
  const m = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(u)
  let path = m[1],
    q = m[2] || ''
  if (!path) {
    path = c.path
  } else {
    if (path[0] !== '/') path = c.path.replace(/[^\/]*$/, '') + path
    path = dots(path)
  }
  return { ...c, path, q: q === '?' ? '' : q, f: m[3] && m[3] !== '#' ? m[3] : '' }
}
class URL {
  constructor(u, b) {
    const r = join(u, b === undefined ? undefined : String(b))
    if (!r || (r.special && r.p !== 'file:' && !r.h)) throw new TypeError('Invalid URL: ' + u)
    hide(this, '_u', r)
    r.path = r.special ? pct(r.path, /[^\x21\x24-\x3b\x3d\x40-\x5f\x61-\x7a\x7c\x7e%]/gu) : r.path
    r.q = pct(r.q, /[^\x21\x24-\x26\x28-\x3b\x3d\x3f-\x7e%]/gu)
    r.f = pct(r.f, /[^\x21\x23-\x3b\x3d\x3f-\x5f\x61-\x7e%]/gu)
    hide(this, '_sp', null)
  }
  get protocol() {
    return this._u.p
  }
  set protocol(v) {
    this._u.p = String(v).replace(/:?$/, ':')
  }
  get hostname() {
    return this._u.h
  }
  set hostname(v) {
    this._u.h = lower(v)
  }
  get port() {
    return this._u.port
  }
  set port(v) {
    this._u.port = String(v)
  }
  get host() {
    return this._u.h + (this._u.port ? ':' + this._u.port : '')
  }
  set host(v) {
    const [h, p] = String(v).split(':')
    this._u.h = h
    this._u.port = p || ''
  }
  get origin() {
    return /^(https?|wss?|ftp):$/.test(this._u.p) ? this._u.p + '//' + this.host : 'null'
  }
  get pathname() {
    return this._u.path
  }
  set pathname(v) {
    v = String(v)
    this._u.path = dots(v[0] === '/' ? v : '/' + v)
  }
  get search() {
    return this._u.q
  }
  set search(v) {
    v = String(v)
    this._u.q = !v || v === '?' ? '' : v[0] === '?' ? v : '?' + v
    this._sp = null
  }
  get hash() {
    return this._u.f
  }
  set hash(v) {
    v = String(v)
    this._u.f = !v || v === '#' ? '' : v[0] === '#' ? v : '#' + v
  }
  get username() {
    return this._u.user.split(':')[0]
  }
  get password() {
    return this._u.user.split(':')[1] || ''
  }
  get searchParams() {
    if (!this._sp) {
      this._sp = new URLSearchParams(this._u.q)
      hide(this._sp, '_o', this)
    }
    return this._sp
  }
  get href() {
    const r = this._u
    return r.p + (r.special || r.slashes ? '//' + (r.user ? r.user + '@' : '') + this.host : '') + r.path + r.q + r.f
  }
  set href(v) {
    const u = new URL(v)
    this._u = u._u
    this._sp = null
  }
  toString() {
    return this.href
  }
  toJSON() {
    return this.href
  }
  static canParse(u, b) {
    try {
      new URL(u, b)
      return true
    } catch (e) {
      return false
    }
  }
  static parse(u, b) {
    try {
      return new URL(u, b)
    } catch (e) {
      return null
    }
  }
  static createObjectURL() {
    return 'blob:null/0'
  }
  static revokeObjectURL() {}
}
const formEnc = s =>
    encodeURIComponent(s)
      .replace(/%20/g, '+')
      .replace(/[!'()~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()),
  formDec = s => {
    try {
      return decodeURIComponent(s.replace(/\+/g, ' '))
    } catch (e) {
      return s
    }
  }
class URLSearchParams {
  constructor(i = '') {
    hide(this, '_v', [])
    hide(this, '_o', null)
    if (typeof i === 'string') {
      if (i[0] === '?') i = i.slice(1)
      for (const p of i.split('&'))
        if (p) {
          const k = p.indexOf('=')
          this._v.push(k < 0 ? [formDec(p), ''] : [formDec(p.slice(0, k)), formDec(p.slice(k + 1))])
        }
    } else if (i && typeof i[Symbol.iterator] === 'function')
      for (const [k, v] of i) this._v.push([String(k), String(v)])
    else if (i) for (const k of Object.keys(i)) this._v.push([k, String(i[k])])
  }
  _w() {
    if (this._o) {
      const s = this.toString()
      this._o._u.q = s ? '?' + s : ''
    }
  }
  get(k) {
    const x = this._v.find(p => p[0] === String(k))
    return x ? x[1] : null
  }
  getAll(k) {
    return this._v.filter(p => p[0] === String(k)).map(p => p[1])
  }
  has(k) {
    return this._v.some(p => p[0] === String(k))
  }
  get size() {
    return this._v.length
  }
  set(k, v) {
    k = String(k)
    const i = this._v.findIndex(p => p[0] === k)
    if (i < 0) this._v.push([k, String(v)])
    else {
      this._v[i] = [k, String(v)]
      hide(
        this,
        '_v',
        this._v.filter((p, j) => j <= i || p[0] !== k),
      )
    }
    this._w()
  }
  append(k, v) {
    this._v.push([String(k), String(v)])
    this._w()
  }
  delete(k) {
    hide(
      this,
      '_v',
      this._v.filter(p => p[0] !== String(k)),
    )
    this._w()
  }
  sort() {
    this._v.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    this._w()
  }
  forEach(f, t) {
    for (const [k, v] of this._v.slice()) f.call(t, v, k, this)
  }
  *keys() {
    for (const p of this._v) yield p[0]
  }
  *values() {
    for (const p of this._v) yield p[1]
  }
  *entries() {
    for (const p of this._v) yield p.slice()
  }
  [Symbol.iterator]() {
    return this.entries()
  }
  toString() {
    return this._v.map(p => formEnc(p[0]) + '=' + formEnc(p[1])).join('&')
  }
}
window.URL = window.webkitURL = URL
window.URLSearchParams = URLSearchParams
let here = new URL('about:blank')
const base = () => {
  const b = head && head._k && head._k.find(x => x.localName === 'base' && x._a.has('href'))
  return b ? new URL(attr(b, 'href'), here.href).href : here.href
}
const resolve = u => {
  try {
    return new URL(u, base()).href
  } catch (e) {
    return String(u)
  }
}
hide(window, '__resolve', (b, n) => {
  try {
    return new URL(n, /^[a-z]+:/i.test(b) ? b : base()).href
  } catch (e) {
    return n
  }
})
const location = {
  assign(u) {
    op('G', resolve(u), 0)
  },
  replace(u) {
    op('G', resolve(u), 1)
  },
  reload() {
    op('G', here.href, 2)
  },
  toString() {
    return here.href
  },
  get href() {
    return here.href
  },
  set href(u) {
    go(u)
  },
  get origin() {
    return here.origin
  },
  get ancestorOrigins() {
    return []
  },
}
const go = u => {
  const t = new URL(u, base())
  if (t.href !== here.href && t.href.split('#')[0] === here.href.split('#')[0]) {
    const old = here.href
    here = t
    op('H', t.href, 0)
    op('Z', t.hash.slice(1))
    setTimeout(() => fire(window, new HashChangeEvent('hashchange', { oldURL: old, newURL: t.href })), 0)
  } else op('G', t.href, 0)
}
for (const k of ['protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash'])
  Object.defineProperty(location, k, {
    enumerable: true,
    get: () => here[k],
    set: v => {
      const t = new URL(here.href)
      t[k] = v
      go(t.href)
    },
  })
Object.defineProperty(window, 'location', { get: () => location, set: v => go(v), enumerable: true })
let state = null
const history = {
  get length() {
    return 1
  },
  get state() {
    return state
  },
  scrollRestoration: 'auto',
  pushState(s, t, u) {
    move(s, u, 0)
  },
  replaceState(s, t, u) {
    move(s, u, 1)
  },
  back() {
    op('B', -1)
  },
  forward() {
    op('B', 1)
  },
  go(n) {
    if (n) op('B', n < 0 ? -1 : 1)
    else location.reload()
  },
}
const move = (s, u, r) => {
  state = s === undefined ? null : s
  if (u === undefined || u === null) return
  const t = new URL(u, base())
  if (t.origin !== here.origin) throw new DOMException('Cannot go to another origin', 'SecurityError')
  here = t
  op('H', t.href, r)
}
window.history = history
