// ---- drag data, chosen files, constructed style sheets

class FileList extends Array {
  item(i) {
    return this[i] || null
  }
}
class DataTransferItem {
  constructor(kind, type, data) {
    this.kind = kind
    this.type = type
    hide(this, '_data', data)
  }
  getAsFile() {
    return this.kind === 'file' ? this._data : null
  }
  getAsString(f) {
    if (f && this.kind === 'string') setTimeout(() => f(this._data), 0)
  }
}
class DataTransferItemList extends Array {
  add(data, type) {
    const file = data instanceof Blob
    type = file ? data.type : lower(type)
    if (!file && this.some(x => x.kind === 'string' && x.type === type))
      throw new DOMException("An item already exists for type '" + type + "'.", 'NotSupportedError')
    const item = new DataTransferItem(file ? 'file' : 'string', type, file ? data : String(data))
    this.push(item)
    return item
  }
  remove(i) {
    this.splice(i, 1)
  }
  clear() {
    this.length = 0
  }
}
const dataType = t => {
  t = lower(t)
  return t === 'text' ? 'text/plain' : t === 'url' ? 'text/uri-list' : t
}
class DataTransfer {
  constructor() {
    this.dropEffect = 'none'
    this.effectAllowed = 'all'
    this.items = new DataTransferItemList()
  }
  get files() {
    return FileList.from(this.items.filter(x => x.kind === 'file').map(x => x._data))
  }
  get types() {
    const v = this.items.filter(x => x.kind === 'string').map(x => x.type)
    return this.items.some(x => x.kind === 'file') ? [...v, 'Files'] : v
  }
  getData(t) {
    t = dataType(t)
    const x = this.items.find(x => x.kind === 'string' && x.type === t)
    return x ? x._data : ''
  }
  setData(t, v) {
    this.clearData(t)
    this.items.add(v, dataType(t))
  }
  clearData(t) {
    for (let i = this.items.length - 1; i >= 0; i--)
      if (this.items[i].kind === 'string' && (t === undefined || this.items[i].type === dataType(t)))
        this.items.remove(i)
  }
  setDragImage() {}
}
Object.assign(window, { FileList, DataTransfer, DataTransferItem, DataTransferItemList })
Object.defineProperty(HTMLInputElement.prototype, 'files', {
  configurable: true,
  enumerable: true,
  get() {
    if (attr(this, 'type') !== 'file') return null
    if (!this._files) hide(this, '_files', new FileList())
    return this._files
  },
  set(v) {
    if (attr(this, 'type') === 'file' && v) hide(this, '_files', FileList.from(v))
  },
})

// A constructed sheet takes effect through a <style> element in the head of the document that adopts it
class CSSStyleSheet {
  constructor() {
    hide(this, '_e', make('style'))
  }
  get cssRules() {
    return this._e.sheet.cssRules
  }
  replaceSync(s) {
    this._e.textContent = s
  }
  replace(s) {
    this.replaceSync(s)
    return Promise.resolve(this)
  }
  insertRule(r, i) {
    return this._e.sheet.insertRule(r, i)
  }
  deleteRule(i) {
    this._e.sheet.deleteRule(i)
  }
}
window.CSSStyleSheet = CSSStyleSheet
const adopting = target => {
  let list
  const show = v => {
    for (const s of v) if (s instanceof CSSStyleSheet && !s._e.isConnected) head.appendChild(s._e)
  }
  const watch = v => {
    show(v)
    return new Proxy(v, {
      set(t, k, x) {
        t[k] = x
        if (k !== 'length') show([x])
        return true
      },
    })
  }
  list = watch([])
  Object.defineProperty(target, 'adoptedStyleSheets', {
    configurable: true,
    enumerable: true,
    get: () => list,
    set(v) {
      const next = Array.from(v)
      for (const s of list) if (s instanceof CSSStyleSheet && !next.includes(s)) s._e.remove()
      list = watch(next)
    },
  })
}
adopting(document)

// Crimson lays the shadow tree out as the host's own children. The root is a separate object over the host,
// so that code walking from hosts to roots doesn't meet the host again.
class ShadowRoot extends DocumentFragment {}
window.ShadowRoot = ShadowRoot
const shadowOf = (host, mode) => {
  const own = {
    host,
    mode,
    nodeType: 11,
    nodeName: '#document-fragment',
    shadowRoot: null,
    parentNode: null,
    parentElement: null,
    isConnected: undefined,
  }
  adopting(own)
  own.elementFromPoint = (x, y) => document.elementFromPoint(x, y)
  own.elementsFromPoint = (x, y) => document.elementsFromPoint(x, y)
  own.getElementById = id => walkEls(host, e => e.id === id)[0] || null
  own.getRootNode = o => (o && o.composed ? document : root)
  const bound = new Map()
  const root = new Proxy(host, {
    getPrototypeOf: () => ShadowRoot.prototype,
    has: (t, k) => k in own || k in t,
    get(t, k) {
      if (k === 'isConnected') return t.isConnected
      if (k === 'activeElement') return focused && focused !== t && t.contains(focused) ? focused : null
      if (k in own) return own[k]
      const v = t[k]
      if (typeof v !== 'function') return v
      if (!bound.has(k) || bound.get(k)[0] !== v) bound.set(k, [v, v.bind(t)])
      return bound.get(k)[1]
    },
    set(t, k, v) {
      if (k in own) own[k] = v
      else t[k] = v
      return true
    },
  })
  return root
}
Element.prototype.attachShadow = function (o = {}) {
  if (this.shadowRoot) throw new DOMException('The element already has a shadow root.', 'NotSupportedError')
  const root = shadowOf(this, o.mode === 'closed' ? 'closed' : 'open')
  if (o.mode !== 'closed') hide(this, 'shadowRoot', root)
  return root
}
