// ---- network

const nets = new Map()
let netSeq = 1
const send = (m, url, h, body, cred, done) => {
  const id = netSeq++
  nets.set(id, done)
  op(
    'F',
    id,
    m,
    url,
    h.map(p => p[0] + ':' + String(p[1]).replace(/[\r\n]/g, ' ')).join('\n'),
    body === null || body === undefined ? '' : body,
    body === null || body === undefined ? 0 : 1,
    cred ? 1 : 0,
  )
  return id
}
const bodyOf = (b, h) => {
  const set = t => {
    if (!h.some(p => lower(p[0]) === 'content-type')) h.push(['Content-Type', t])
  }
  if (b === null || b === undefined) return null
  if (typeof b === 'string') {
    set('text/plain;charset=UTF-8')
    return b
  }
  if (b instanceof URLSearchParams) {
    set('application/x-www-form-urlencoded;charset=UTF-8')
    return b.toString()
  }
  if (b instanceof FormData) {
    const d = '----CrimsonForm' + Math.random().toString(36).slice(2)
    set('multipart/form-data; boundary=' + d)
    return (
      b._v
        .map(([k, v]) => '--' + d + '\r\nContent-Disposition: form-data; name="' + k + '"\r\n\r\n' + v + '\r\n')
        .join('') +
      '--' +
      d +
      '--\r\n'
    )
  }
  if (b instanceof Blob) return b._t
  if (b instanceof ArrayBuffer || ArrayBuffer.isView(b)) return new TextDecoder().decode(b)
  return String(b)
}
class XMLHttpRequest extends EventTarget {
  constructor() {
    super()
    this.readyState = 0
    this.status = 0
    this.statusText = ''
    this.responseText = ''
    this.responseType = ''
    this.responseURL = ''
    this.timeout = 0
    this.withCredentials = false
    this.upload = new EventTarget()
    hide(this, '_h', [])
    hide(this, '_rh', '')
  }
  open(m, u, a) {
    this._m = String(m).toUpperCase()
    this._u = resolve(u)
    if (a === false) say(1, ['Synchronous XMLHttpRequest is not supported, sending asynchronously:', this._u])
    this._h = []
    this._st(1)
  }
  setRequestHeader(k, v) {
    const e = this._h.find(p => lower(p[0]) === lower(k))
    if (e) e[1] += ', ' + v
    else this._h.push([String(k), String(v)])
  }
  _st(n) {
    this.readyState = n
    fire(this, new Event('readystatechange'))
  }
  send(b) {
    if (this._m === 'GET' || this._m === 'HEAD') b = null
    const body = bodyOf(b, this._h)
    fire(this, new ProgressEvent('loadstart'))
    this._id = send(this._m, this._u, this._h, body, this.withCredentials, r => {
      this._id = 0
      this.responseURL = r.url
      this.status = r.status
      this.statusText = r.status === 200 ? 'OK' : ''
      this._rh = r.type ? 'content-type: ' + r.type + '\r\n' : ''
      this.responseText = r.body
      if (r.error) {
        this.status = 0
        this._st(4)
        fire(this, new ProgressEvent('error'))
      } else {
        this._st(2)
        this._st(3)
        this._st(4)
        fire(this, new ProgressEvent('load', { loaded: r.body.length, total: r.body.length }))
      }
      fire(this, new ProgressEvent('loadend'))
    })
  }
  get response() {
    const t = this.responseType
    if (this.readyState !== 4) return t ? null : ''
    if (t === 'json') {
      try {
        return JSON.parse(this.responseText)
      } catch (e) {
        return null
      }
    }
    if (t === 'arraybuffer') return new TextEncoder().encode(this.responseText).buffer
    if (t === 'blob') return new Blob([this.responseText])
    if (t === 'document') return newDoc(this.responseText)
    return this.responseText
  }
  get responseXML() {
    return null
  }
  getAllResponseHeaders() {
    return this._rh
  }
  getResponseHeader(k) {
    const m = new RegExp('^' + k + ': (.*)$', 'im').exec(this._rh)
    return m ? m[1].trim() : null
  }
  overrideMimeType() {}
  abort() {
    if (this._id) {
      nets.delete(this._id)
      this._id = 0
      this.status = 0
      this._st(4)
      fire(this, new ProgressEvent('abort'))
      fire(this, new ProgressEvent('loadend'))
    }
  }
}
Object.assign(XMLHttpRequest, { UNSENT: 0, OPENED: 1, HEADERS_RECEIVED: 2, LOADING: 3, DONE: 4 })
Object.assign(XMLHttpRequest.prototype, { UNSENT: 0, OPENED: 1, HEADERS_RECEIVED: 2, LOADING: 3, DONE: 4 })
handlers(XMLHttpRequest.prototype)
window.XMLHttpRequest = XMLHttpRequest
class Headers {
  constructor(i) {
    hide(this, '_v', [])
    if (i)
      for (const [k, v] of i instanceof Headers
        ? i._v
        : typeof i[Symbol.iterator] === 'function'
          ? i
          : Object.entries(i))
        this.append(k, v)
  }
  append(k, v) {
    const e = this._v.find(p => p[0] === lower(k))
    if (e) e[1] += ', ' + v
    else this._v.push([lower(k), String(v)])
  }
  set(k, v) {
    this.delete(k)
    this.append(k, v)
  }
  get(k) {
    const e = this._v.find(p => p[0] === lower(k))
    return e ? e[1] : null
  }
  has(k) {
    return this.get(k) !== null
  }
  delete(k) {
    hide(
      this,
      '_v',
      this._v.filter(p => p[0] !== lower(k)),
    )
  }
  forEach(f, t) {
    for (const [k, v] of this._v) f.call(t, v, k, this)
  }
  entries() {
    return this._v.map(p => p.slice())[Symbol.iterator]()
  }
  keys() {
    return this._v.map(p => p[0])[Symbol.iterator]()
  }
  values() {
    return this._v.map(p => p[1])[Symbol.iterator]()
  }
  [Symbol.iterator]() {
    return this.entries()
  }
}
class Body {
  get bodyUsed() {
    return !!this._used
  }
  get body() {
    return null
  }
  text() {
    this._used = true
    return Promise.resolve(this._b || '')
  }
  json() {
    return this.text().then(JSON.parse)
  }
  arrayBuffer() {
    return this.text().then(t => new TextEncoder().encode(t).buffer)
  }
  blob() {
    return this.text().then(t => new Blob([t], { type: this.headers.get('content-type') || '' }))
  }
  formData() {
    return this.text().then(t => {
      const f = new FormData()
      new URLSearchParams(t).forEach((v, k) => f.append(k, v))
      return f
    })
  }
}
class Response extends Body {
  constructor(b, o = {}) {
    super()
    const h = o.headers ? [...new Headers(o.headers)] : []
    hide(this, '_b', bodyOf(b, h) || '')
    this.status = o.status === undefined ? 200 : o.status
    this.statusText = o.statusText || ''
    this.ok = this.status >= 200 && this.status < 300
    this.headers = new Headers(h)
    this.url = o.url || ''
    this.type = 'basic'
    this.redirected = false
  }
  clone() {
    return new Response(this._b, this)
  }
  static json(d, o) {
    return new Response(JSON.stringify(d), o)
  }
  static error() {
    return new Response('', { status: 0 })
  }
}
class Request extends Body {
  constructor(u, o = {}) {
    super()
    const r = u instanceof Request ? u : null
    this.url = r ? r.url : resolve(u)
    this.method = String(o.method || (r && r.method) || 'GET').toUpperCase()
    const h = [...new Headers(o.headers || (r && r.headers))]
    hide(this, '_b', o.body !== undefined ? bodyOf(o.body, h) : r ? r._b : null)
    this.headers = new Headers(h)
    this.signal = o.signal || (r && r.signal) || null
    this.credentials = o.credentials || (r && r.credentials) || 'same-origin'
    this.mode = o.mode || 'cors'
    this.cache = o.cache || 'default'
  }
  clone() {
    return new Request(this)
  }
}
window.fetch = (u, o) =>
  new Promise((ok, no) => {
    const r = new Request(u, o)
    const bad = () => no(new DOMException('The operation was aborted.', 'AbortError'))
    if (r.signal && r.signal.aborted) return bad()
    const id = send(r.method, r.url, [...r.headers], r._b, r.credentials === 'include', x => {
      if (x.error) no(new TypeError('Failed to fetch'))
      else ok(new Response(x.body, { status: x.status, url: x.url, headers: x.type ? { 'content-type': x.type } : {} }))
    })
    if (r.signal)
      r.signal.addEventListener('abort', () => {
        if (nets.delete(id)) bad()
      })
  })
class FormData {
  constructor(f) {
    hide(this, '_v', [])
    if (f)
      for (const e of f.elements) {
        const n = e._a.get('name')
        if (
          !n ||
          e.disabled ||
          /^(button|submit|reset|file|image)$/.test(e.type) ||
          (/^(checkbox|radio)$/.test(e.type) && !e.checked)
        )
          continue
        if (e.localName === 'select') {
          for (const o of e.selectedOptions) this._v.push([n, o.value])
        } else this._v.push([n, e.value])
      }
  }
  append(k, v) {
    this._v.push([String(k), v instanceof Blob ? v : String(v)])
  }
  set(k, v) {
    this.delete(k)
    this.append(k, v)
  }
  get(k) {
    const e = this._v.find(p => p[0] === k)
    return e ? e[1] : null
  }
  getAll(k) {
    return this._v.filter(p => p[0] === k).map(p => p[1])
  }
  has(k) {
    return this._v.some(p => p[0] === k)
  }
  delete(k) {
    hide(
      this,
      '_v',
      this._v.filter(p => p[0] !== k),
    )
  }
  forEach(f, t) {
    for (const [k, v] of this._v) f.call(t, v, k, this)
  }
  entries() {
    return this._v.map(p => p.slice())[Symbol.iterator]()
  }
  keys() {
    return this._v.map(p => p[0])[Symbol.iterator]()
  }
  values() {
    return this._v.map(p => p[1])[Symbol.iterator]()
  }
  [Symbol.iterator]() {
    return this.entries()
  }
}
class Blob {
  constructor(p = [], o = {}) {
    hide(
      this,
      '_t',
      p
        .map(x =>
          typeof x === 'string'
            ? x
            : x instanceof Blob
              ? x._t
              : ArrayBuffer.isView(x) || x instanceof ArrayBuffer
                ? new TextDecoder().decode(x)
                : String(x),
        )
        .join(''),
    )
    this.type = o.type || ''
  }
  get size() {
    return new TextEncoder().encode(this._t).length
  }
  text() {
    return Promise.resolve(this._t)
  }
  arrayBuffer() {
    return Promise.resolve(new TextEncoder().encode(this._t).buffer)
  }
  slice(a, b, t) {
    return new Blob([this._t.slice(a, b)], { type: t })
  }
}
class AbortSignal extends EventTarget {
  constructor() {
    super()
    this.aborted = false
    this.reason = undefined
  }
  throwIfAborted() {
    if (this.aborted) throw this.reason
  }
  static abort(r) {
    const s = new AbortSignal()
    s.aborted = true
    s.reason = r
    return s
  }
  static timeout(ms) {
    const c = new AbortController()
    setTimeout(() => c.abort(), ms)
    return c.signal
  }
}
handlers(AbortSignal.prototype)
class AbortController {
  constructor() {
    this.signal = new AbortSignal()
  }
  abort(r) {
    const s = this.signal
    if (s.aborted) return
    s.aborted = true
    s.reason = r === undefined ? new DOMException('signal is aborted without reason', 'AbortError') : r
    fire(s, new Event('abort'))
  }
}
Object.assign(window, {
  Headers,
  Request,
  Response,
  FormData,
  Blob,
  File: class File extends Blob {
    constructor(p, n, o) {
      super(p, o)
      this.name = String(n)
      this.lastModified = (o && o.lastModified) || Date.now()
    }
  },
  FileReader: class FileReader extends EventTarget {
    readAsText(b) {
      b.text().then(t => {
        this.result = t
        if (this.onload) this.onload({ target: this })
      })
    }
    readAsDataURL() {}
  },
  AbortSignal,
  AbortController,
})
class WebSocket extends EventTarget {
  constructor(u) {
    super()
    this.url = String(u)
    this.readyState = 3
    setTimeout(() => {
      fire(this, new Event('error'))
      fire(this, new Event('close'))
    }, 0)
  }
  send() {}
  close() {}
}
handlers(WebSocket.prototype)
Object.defineProperty(WebSocket.prototype, 'onclose', { writable: true, value: null })
Object.assign(WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })
window.WebSocket = WebSocket

// ---- storage

const storage = (m, save) =>
  new Proxy(
    {},
    {
      get(t, k) {
        if (k === 'getItem')
          return x => {
            const v = m.get(String(x))
            return v === undefined ? null : v
          }
        if (k === 'setItem')
          return (x, v) => {
            m.set(String(x), String(v))
            save()
          }
        if (k === 'removeItem')
          return x => {
            if (m.delete(String(x))) save()
          }
        if (k === 'clear')
          return () => {
            m.clear()
            save()
          }
        if (k === 'key') return i => [...m.keys()][i] || null
        if (k === 'length') return m.size
        return typeof k === 'string' ? m.get(k) : undefined
      },
      set(t, k, v) {
        m.set(String(k), String(v))
        save()
        return true
      },
      has: (t, k) => m.has(k),
      deleteProperty(t, k) {
        m.delete(k)
        save()
        return true
      },
      ownKeys: () => [...m.keys()],
      getOwnPropertyDescriptor: (t, k) =>
        m.has(k) ? { value: m.get(k), writable: true, enumerable: true, configurable: true } : undefined,
    },
  )
const local = new Map(),
  session = new Map()
let stored = false
window.localStorage = storage(local, () => {
  stored = true
})
window.sessionStorage = storage(session, () => {
  stored = true
})
window.Storage = class Storage {}
