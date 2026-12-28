// Remote inspection for automation clients (Chrome DevTools Protocol): evaluation, object handles, isolated worlds.
// Loaded only when a client asks for it (the `cdpon` op in dom/bridge.js), before any script of the page has run.
;(function (dom, kit) {
  'use strict'
  const { window, N, op, asUser, flush, reveal, rewrite, rects } = dom
  const { stringify, parse } = JSON,
    { isArray } = Array,
    { ownKeys } = Reflect,
    {
      is,
      keys,
      getPrototypeOf,
      getOwnPropertyDescriptor,
      defineProperty,
      prototype: { toString: tag },
    } = Object
  const { Node, Element, document, Error: PageError } = window
  const then = Promise.prototype.then,
    resolve = Promise.resolve.bind(Promise)
  const MAX_WORLDS = 64,
    MAX_DEPTH = 1000

  // ---- worlds: each has its own globals and built-ins over the same document
  const worlds = new Map(),
    binds = [] // context id -> { at, global, JSON, id }
  let mainId = 0
  const seed = [] // the globals as they were before the page could change them
  for (let o = window; o && o !== Object.prototype; o = getPrototypeOf(o))
    for (const k of ownKeys(o))
      if (k !== 'constructor' && typeof k === 'string' && !k.startsWith('__') && !seed.some(x => x[0] === k))
        seed.push([k, getOwnPropertyDescriptor(o, k)])
  const consoleOf = w => {
    const c = {}
    for (const k of LOGS)
      c[k] = (...a) => {
        log(w, k, a)
        if (w.id === mainId || k === 'error') dom.say(k === 'error' ? 2 : k === 'warn' ? 1 : 0, a)
      }
    c.assert = (ok, ...a) => {
      if (!ok) log(w, 'assert', a)
    }
    return c
  }
  const LOGS =
    'log info debug warn error dir dirxml table trace group groupCollapsed groupEnd clear count time timeEnd timeLog'.split(
      ' ',
    )
  const bindIn = (w, name) =>
    defineProperty(w.global, name, {
      configurable: true,
      writable: true,
      enumerable: true,
      value: s => {
        if (typeof s !== 'string') throw new TypeError('Invalid arguments: should be exactly one string.')
        event('Runtime.bindingCalled', { name, payload: s, executionContextId: w.id })
      },
    })
  const makeWorld = id => {
    if (worlds.has(id) || worlds.size >= MAX_WORLDS) return
    const at = kit.world(),
      g = kit.global(at),
      w = { id, at, global: g }
    for (const [k, d] of seed) {
      if (k in g) continue // the world's own Object, Array, Promise...
      const x = { ...d, configurable: true }
      // Functions and accessors of the window expect the real window as `this`; classes are shared as they are
      if (typeof x.value === 'function' && !/^[A-Z]/.test(k)) x.value = x.value.bind(window)
      if (x.get) x.get = x.get.bind(window)
      if (x.set) {
        const s = x.set
        x.set = v => s.call(window, v)
      }
      try {
        defineProperty(g, k, x)
      } catch (e) {}
    }
    for (const k of ['window', 'self', 'top', 'parent', 'frames'])
      defineProperty(g, k, { value: g, configurable: true, writable: true })
    g.console = consoleOf(w)
    worlds.set(id, w)
    for (const [name, only] of binds) if (!only || only === id) bindIn(w, name)
  }

  // ---- remote objects
  const objs = new Map(),
    stamp = Math.floor(Math.random() * 1e9).toString(36)
  let nextObj = 1,
    nextError = 1
  const keepObj = (v, w, group) => {
    const id = stamp + '.' + w.id + '.' + nextObj++
    objs.set(id, { v, w, group: group || '' })
    return id
  }
  const fail = (message, code = -32000) => {
    throw { cdp: { code, message } }
  }
  const held = id => objs.get(String(id)) || fail('Could not find object with given id')
  const brand = v => {
    try {
      return tag.call(v).slice(8, -1)
    } catch (e) {
      return 'Object'
    }
  }
  const isNode = v => {
    try {
      return v instanceof Node
    } catch (e) {
      return false
    }
  }
  const classOf = v => {
    try {
      for (let o = v; o; o = getPrototypeOf(o)) {
        const d = getOwnPropertyDescriptor(o, 'constructor')
        if (d && typeof d.value === 'function' && d.value.name) return d.value.name
      }
    } catch (e) {}
    return 'Object'
  }
  const SUB = {
    RegExp: 'regexp',
    Date: 'date',
    Map: 'map',
    Set: 'set',
    WeakMap: 'weakmap',
    WeakSet: 'weakset',
    Generator: 'generator',
    Promise: 'promise',
    ArrayBuffer: 'arraybuffer',
    SharedArrayBuffer: 'arraybuffer',
    DataView: 'dataview',
  }
  const isError = v => brand(v) === 'Error' || v instanceof PageError
  const subOf = v => {
    if (isArray(v)) return 'array'
    if (isNode(v)) return 'node'
    if (isError(v)) return 'error'
    const b = brand(v)
    return (
      SUB[b] ||
      (/^(Ui|I)nt\d+(Clamped)?Array$|^(Big(Ui|I)nt64|Float(16|32|64))Array$/.test(b)
        ? 'typedarray'
        : / Iterator$/.test(b)
          ? 'iterator'
          : undefined)
    )
  }
  // The engine's stack lines, in the form clients parse: "    at name (address:line:column)"
  const stackOf = e => {
    try {
      return String(e.stack || '')
        .split('\n')
        .map(l => l.trim())
        .filter(l => l && !l.includes('crimson:') && !l.endsWith('(native)'))
        .map(l => '    ' + l)
        .join('\n')
    } catch (x) {
      return ''
    }
  }
  const errorText = e => {
    let head
    try {
      const m = String(e.message),
        n = String(e.name || classOf(e))
      head = m ? n + ': ' + m : n
    } catch (x) {
      head = 'Error'
    }
    const s = stackOf(e)
    return s ? head + '\n' + s : head
  }
  const nodeText = n => {
    if (n.nodeType !== 1) return n.nodeName
    const c = n.getAttribute('class')
    return n.localName + (n.id ? '#' + n.id : '') + (c && c.trim() ? '.' + c.trim().split(/\s+/).join('.') : '')
  }
  const text = (v, sub) => {
    if (typeof v === 'function') {
      try {
        return Function.prototype.toString.call(v)
      } catch (e) {
        return 'function'
      }
    }
    if (sub === 'array') return classOf(v) + '(' + v.length + ')'
    if (sub === 'node') return nodeText(v)
    if (sub === 'error') return errorText(v)
    try {
      if (sub === 'regexp') return String(v)
      if (sub === 'date') return Date.prototype.toString.call(v)
      if (sub === 'map' || sub === 'set') return classOf(v) + '(' + v.size + ')'
      if (sub === 'typedarray' || sub === 'arraybuffer')
        return classOf(v) + '(' + (v.length === undefined ? v.byteLength : v.length) + ')'
    } catch (e) {}
    return classOf(v)
  }
  const odd = v =>
    is(v, -0) ? '-0' : v !== v ? 'NaN' : v === Infinity ? 'Infinity' : v === -Infinity ? '-Infinity' : null
  const plain = v => {
    // primitives; null for the rest
    const type = typeof v
    if (v === undefined) return { type }
    if (v === null) return { type: 'object', subtype: 'null', value: null }
    if (type === 'string' || type === 'boolean') return { type, value: v }
    if (type === 'number') {
      const u = odd(v)
      return u === null ? { type, value: v, description: String(v) } : { type, unserializableValue: u, description: u }
    }
    if (type === 'bigint') return { type, unserializableValue: v + 'n', description: v + 'n' }
    return null
  }
  const brief = v => {
    const p = plain(v)
    if (p) return { type: p.type, ...(p.subtype ? { subtype: p.subtype } : {}), value: p.description || String(v) }
    const s = subOf(v)
    return {
      type: typeof v,
      ...(s ? { subtype: s } : {}),
      value: typeof v === 'function' ? '' : typeof v === 'symbol' ? v.toString() : text(v, s).slice(0, 100),
    }
  }
  const preview = (v, sub) => {
    const r = {
      type: typeof v,
      ...(sub ? { subtype: sub } : {}),
      description: text(v, sub),
      overflow: false,
      properties: [],
    }
    if (sub === 'map' || sub === 'set') {
      r.entries = []
      let i = 0
      for (const x of v) {
        if (i++ >= 5) {
          r.overflow = true
          break
        }
        r.entries.push(sub === 'map' ? { key: preview2(x[0]), value: preview2(x[1]) } : { value: preview2(x) })
      }
      return r
    }
    let ks = []
    try {
      ks = keys(v)
    } catch (e) {}
    const most = sub === 'array' || sub === 'typedarray' ? 100 : 5
    for (const k of ks) {
      if (r.properties.length >= most) {
        r.overflow = true
        break
      }
      const d = getOwnPropertyDescriptor(v, k)
      r.properties.push(d && d.get ? { name: k, type: 'accessor' } : { name: k, ...brief(d ? d.value : undefined) })
    }
    return r
  }
  const preview2 = v => {
    const b = brief(v)
    return {
      type: b.type,
      ...(b.subtype ? { subtype: b.subtype } : {}),
      description: b.value,
      overflow: false,
      properties: [],
    }
  }
  // A copy without functions and cycles, as Chrome gives with returnByValue
  const copy = (v, seen, depth) => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v
    if (typeof v === 'number') return isFinite(v) ? v : null
    if (typeof v === 'bigint') fail("Object couldn't be returned by value")
    if (typeof v !== 'object') return typeof v === 'function' ? {} : undefined
    if (depth > MAX_DEPTH || seen.has(v)) fail('Object reference chain is too long')
    if (isNode(v)) return {}
    seen.add(v)
    let r
    if (isArray(v)) {
      r = []
      for (let i = 0; i < v.length; i++) {
        const x = copy(v[i], seen, depth + 1)
        r.push(x === undefined ? null : x)
      }
    } else if (typeof v.toJSON === 'function' && !(v instanceof Element)) r = v.toJSON()
    else {
      r = {}
      for (const k of keys(v)) {
        const x = copy(v[k], seen, depth + 1)
        if (x !== undefined) defineProperty(r, k, { value: x, enumerable: true, configurable: true, writable: true })
      }
    }
    seen.delete(v)
    return r
  }
  const wrap = (v, w, q = {}) => {
    const p = plain(v)
    if (p) return p
    if (q.returnByValue && typeof v !== 'symbol') return { type: typeof v, value: copy(v, new Set(), 0) }
    if (typeof v === 'symbol')
      return { type: 'symbol', description: v.toString(), objectId: keepObj(v, w, q.objectGroup) }
    const sub = typeof v === 'function' ? undefined : subOf(v)
    const r = {
      type: typeof v,
      className: typeof v === 'function' ? 'Function' : classOf(v),
      description: text(v, sub),
      objectId: keepObj(v, w, q.objectGroup),
    }
    if (sub) r.subtype = sub
    if (q.generatePreview && typeof v === 'object') r.preview = preview(v, sub)
    return r
  }

  // ---- errors and events
  const event = (name, params) => op('XE', name, stringify(params))
  const framesOf = e => {
    const f = []
    for (const l of stackOf(e).split('\n')) {
      const m = /at (?:(.*?) \()?(.*?)(?::(\d+))?(?::(\d+))?\)?$/.exec(l.trim())
      if (m && m[2] !== 'native')
        f.push({
          functionName: m[1] && m[1] !== '<anonymous>' && m[1] !== '<eval>' ? m[1] : '',
          scriptId: '0',
          url: m[2] === '<input>' ? '' : m[2],
          lineNumber: Math.max((+m[3] || 1) - 1, 0),
          columnNumber: Math.max((+m[4] || 1) - 1, 0),
        })
    }
    return f
  }
  const details = (e, w, q) => {
    const f = isObject(e) && isError(e) ? framesOf(e) : [],
      at = f[0] || { lineNumber: 0, columnNumber: 0, url: '' }
    return {
      exceptionId: nextError++,
      text: 'Uncaught',
      lineNumber: at.lineNumber,
      columnNumber: at.columnNumber,
      ...(at.url ? { url: at.url } : {}),
      ...(f.length ? { stackTrace: { callFrames: f } } : {}),
      exception: wrap(e, w, q ? { objectGroup: q.objectGroup } : {}),
      executionContextId: w.id,
    }
  }
  const isObject = v => v !== null && (typeof v === 'object' || typeof v === 'function')
  const TYPES = {
    warn: 'warning',
    group: 'startGroup',
    groupCollapsed: 'startGroupCollapsed',
    groupEnd: 'endGroup',
    time: '',
    timeLog: 'log',
    timeEnd: 'timeEnd',
    count: 'count',
  }
  const counts = new Map(),
    clocks = new Map()
  const log = (w, k, a) => {
    let type = k in TYPES ? TYPES[k] : k
    if (k === 'count') {
      const n = String(a.length ? a[0] : 'default'),
        c = (counts.get(n) || 0) + 1
      counts.set(n, c)
      a = [n + ': ' + c]
    }
    if (k === 'time') {
      clocks.set(String(a.length ? a[0] : 'default'), Date.now())
      return
    }
    if (k === 'timeEnd' || k === 'timeLog') {
      const n = String(a.length ? a[0] : 'default')
      if (!clocks.has(n)) return
      a = [n + ': ' + (Date.now() - clocks.get(n)) + ' ms']
    }
    if (k === 'clear') a = ['console.clear']
    event('Runtime.consoleAPICalled', {
      type,
      args: a.map(x => wrap(x, w, { generatePreview: true, objectGroup: 'console' })),
      executionContextId: w.id,
      timestamp: Date.now(),
      stackTrace: { callFrames: framesOf(new Error()) },
    })
  }

  // ---- the DOM
  const nodeIds = new WeakMap(),
    byId = new Map()
  let loose = 1e9
  const idOf = n => {
    let i = nodeIds.get(n)
    if (i) return i
    flush()
    i = n._n >= 0 && n._n < 0x7ffffff0 && N[n._n] === n ? n._n + 1 : n === document ? 999999999 : loose++
    nodeIds.set(n, i)
    byId.set(i, n)
    return i
  }
  const nodeOf = q => {
    let n
    if (q.objectId !== undefined) {
      n = held(q.objectId).v
      if (!isNode(n)) fail("Object id doesn't reference a Node")
    } else {
      const i = Number(q.backendNodeId || q.nodeId)
      n = byId.get(i) || N[i - 1]
    }
    return n || fail('No node with given id found')
  }
  const describe = (n, depth) => {
    const r = {
      nodeId: idOf(n),
      backendNodeId: idOf(n),
      nodeType: n.nodeType,
      nodeName: n.nodeName,
      localName: n.nodeType === 1 ? n.localName : '',
      nodeValue: n.nodeValue === null || n.nodeValue === undefined ? '' : String(n.nodeValue),
    }
    const k = n.childNodes || []
    if (n.nodeType === 1 || n.nodeType === 9 || n.nodeType === 11) r.childNodeCount = k.length
    if (n.nodeType === 1) {
      r.attributes = []
      for (const a of n.attributes) r.attributes.push(a.name, a.value)
      if (n.shadowRoot) r.shadowRoots = [describe(n.shadowRoot, 0)]
    }
    if (n.nodeType === 9) {
      r.documentURL = r.baseURL = window.location.href
      r.xmlVersion = ''
    }
    if (depth !== 0 && r.childNodeCount) r.children = Array.from(k, x => describe(x, depth - 1))
    return r
  }
  const quad = (x, y, w, h) => [x, y, x + w, y, x + w, y + h, x, y + h]
  const boxOf = n => {
    rects()
    const e = n.nodeType === 3 ? n.parentNode : n
    if (!e || e.nodeType !== 1 || !e.isConnected || !e.getClientRects().length) return null
    const r = e.getBoundingClientRect()
    return { e, x: r.x, y: r.y, w: r.width, h: r.height }
  }
  const boxModel = n => {
    const b = boxOf(n) || fail('Could not compute box model.'),
      s = window.getComputedStyle(b.e),
      v = (p, t) => ['top', 'right', 'bottom', 'left'].map(k => parseFloat(s[p + '-' + k + t]) || 0)
    const m = v('margin', ''),
      d = v('border', '-width'),
      p = v('padding', ''),
      q = (a, k) => quad(b.x + k * a[3], b.y + k * a[0], b.w - k * (a[1] + a[3]), b.h - k * (a[0] + a[2])),
      dp = d.map((x, i) => x + p[i])
    return {
      content: q(dp, 1),
      padding: q(d, 1),
      border: quad(b.x, b.y, b.w, b.h),
      margin: q(m, -1),
      width: Math.round(b.w),
      height: Math.round(b.h),
    }
  }

  // ---- methods
  const worldOf = q => {
    const id = q.contextId === undefined ? q.executionContextId : q.contextId
    return worlds.get(id === undefined ? mainId : Number(id)) || fail('Cannot find context with specified id')
  }
  const deliver = (q, w, run) => {
    // result or thrown error, now or when the promise settles
    let v
    const bad = e => ({ result: wrap(e, w, q.objectGroup ? q : {}), exceptionDetails: details(e, w, q) })
    try {
      v = q.userGesture ? user(run) : run()
    } catch (e) {
      if (e && e.message === 'interrupted') throw e
      return bad(e)
    }
    if (!q.awaitPromise || !isObject(v)) return { result: wrap(v, w, q) }
    // A real promise is followed directly: the page may have changed its `then`
    const follow = (a, b) => {
      try {
        then.call(v, a, b)
      } catch (e) {
        then.call(resolve(v), a, b)
      }
    }
    return ok =>
      follow(
        x => {
          let r
          try {
            r = { result: wrap(x, w, q) }
          } catch (e) {
            ok(0, e)
            return
          }
          ok(1, r)
        },
        e => ok(1, { ...bad(e), exceptionDetails: { ...details(e, w, q), text: 'Uncaught (in promise)' } }),
      )
  }
  const user = f => {
    let r,
      e,
      bad = false
    asUser(() => {
      try {
        r = f()
      } catch (x) {
        bad = true
        e = x
      }
    })
    if (bad) throw e
    return r
  }
  // A required text parameter
  const param = (q, k) =>
    typeof q[k] === 'string' ? q[k] : fail('Invalid parameters: ' + k + ' should be a string', -32602)
  // The name a script gives itself with `//# sourceURL=`
  const sourceName = s => (/\/\/[#@] sourceURL=(\S+)\s*$/.exec(s) || ['', ''])[1]
  const number = s =>
    s === '-0'
      ? -0
      : s === 'NaN'
        ? NaN
        : s === 'Infinity'
          ? Infinity
          : s === '-Infinity'
            ? -Infinity
            : /^-?\d+n$/.test(s)
              ? BigInt(s.slice(0, -1))
              : fail('Invalid unserializable value')
  const METHODS = {
    'Runtime.evaluate': q => {
      const w = worldOf(q)
      return deliver(q, w, () => kit.run(w.at, param(q, 'expression'), sourceName(q.expression)))
    },
    'Runtime.callFunctionOn': q => {
      const on = q.objectId !== undefined ? held(q.objectId) : null,
        w = on ? on.w : worldOf(q),
        source = param(q, 'functionDeclaration')
      const args = (q.arguments || []).map(a => {
        if (a.objectId !== undefined) {
          const h = held(a.objectId)
          if (h.w !== w) fail('Argument should belong to the same JavaScript world as target object')
          return h.v
        }
        if (a.unserializableValue !== undefined) return number(String(a.unserializableValue))
        return isObject(a.value)
          ? kit.run(w.at, '(' + stringify(a.value).replace(/"__proto__"\s*:/g, '["__proto__"]:') + ')', '')
          : a.value
      })
      return deliver(q, w, () => {
        const f = kit.run(w.at, '(' + source + '\n)', sourceName(source))
        if (typeof f !== 'function') fail('Given expression does not evaluate to a function')
        return Reflect.apply(f, on ? on.v : w.global, args)
      })
    },
    'Runtime.getProperties': q => {
      const { v, w } = held(q.objectId),
        out = [],
        seen = new Set(),
        g = { objectGroup: held(q.objectId).group, generatePreview: q.generatePreview }
      if (!isObject(v)) return { result: [] }
      for (let o = v; o; o = getPrototypeOf(o)) {
        for (const k of ownKeys(o)) {
          if (seen.has(k)) continue
          seen.add(k)
          const d = getOwnPropertyDescriptor(o, k)
          if (!d || (q.accessorPropertiesOnly && !d.get && !d.set)) continue
          const r = {
            name: typeof k === 'symbol' ? k.toString() : k,
            configurable: !!d.configurable,
            enumerable: !!d.enumerable,
            isOwn: o === v,
          }
          if (typeof k === 'symbol') r.symbol = wrap(k, w, g)
          if (d.get || d.set) {
            r.get = wrap(d.get, w, g)
            r.set = wrap(d.set, w, g)
          } else {
            r.value = wrap(d.value, w, g)
            r.writable = !!d.writable
          }
          out.push(r)
        }
        if (q.ownProperties) break
      }
      return { result: out }
    },
    'Runtime.releaseObject': q => {
      objs.delete(String(q.objectId))
      return {}
    },
    'Runtime.releaseObjectGroup': q => {
      for (const [k, x] of objs) if (x.group === q.objectGroup) objs.delete(k)
      return {}
    },
    'Runtime.globalLexicalScopeNames': () => ({ names: [] }),
    'DOM.getDocument': q => ({ root: describe(document, q.depth === undefined ? 2 : q.depth) }),
    'DOM.describeNode': q => ({ node: describe(nodeOf(q), q.depth === undefined ? 0 : q.depth) }),
    'DOM.requestNode': q => ({ nodeId: idOf(nodeOf(q)) }),
    'DOM.resolveNode': q => ({ object: wrap(nodeOf(q), worldOf(q), { objectGroup: q.objectGroup }) }),
    'DOM.querySelector': q => {
      const n = nodeOf(q).querySelector(q.selector)
      return { nodeId: n ? idOf(n) : 0 }
    },
    'DOM.querySelectorAll': q => ({ nodeIds: Array.from(nodeOf(q).querySelectorAll(q.selector), idOf) }),
    'DOM.getOuterHTML': q => {
      const n = nodeOf(q)
      return {
        outerHTML: n === document ? n.documentElement.outerHTML : n.nodeType === 1 ? n.outerHTML : String(n.nodeValue),
      }
    },
    'DOM.getContentQuads': q => {
      const b = boxOf(nodeOf(q)) || fail('Could not compute content quads.')
      return { quads: [quad(b.x, b.y, b.w, b.h)] }
    },
    'DOM.getBoxModel': q => ({ model: boxModel(nodeOf(q)) }),
    'DOM.scrollIntoViewIfNeeded': q => {
      const n = nodeOf(q)
      if (!n.isConnected) fail('Node is detached from document')
      const b = boxOf(n) || fail('Node does not have a layout object'),
        r = q.rect
      reveal(b.e, b.y + (r ? r.y : 0), r ? r.height : b.h, 'center', true)
      return {}
    },
    'DOM.getAttributes': q => ({ attributes: describe(nodeOf(q), 0).attributes || [] }),
    'DOM.setAttributeValue': q => {
      nodeOf(q).setAttribute(param(q, 'name'), param(q, 'value'))
      return {}
    },
    'DOM.removeAttribute': q => {
      nodeOf(q).removeAttribute(param(q, 'name'))
      return {}
    },
    'DOM.setNodeValue': q => {
      nodeOf(q).nodeValue = param(q, 'value')
      return {}
    },
    'DOM.removeNode': q => {
      nodeOf(q).remove()
      return {}
    },
    'DOM.focus': q => {
      const n = nodeOf(q)
      if (n.nodeType !== 1 || (n.tabIndex < 0 && !n.isContentEditable)) fail('Element is not focusable')
      n.focus()
      return {}
    },
    'DOM.getFrameOwner': () => fail('Frame with the given id does not belong to the target.'),
    'Page.setDocumentContent': q => {
      rewrite(String(q.html))
      return {}
    },
  }

  return {
    on(id) {
      mainId = id
      const w = { id, at: 0, global: window }
      worlds.set(id, w)
      window.console = consoleOf(w)
    },
    world: makeWorld,
    bind(name, only) {
      if (binds.length < 1000) binds.push([name, only])
      for (const w of worlds.values()) if (!only || only === w.id) bindIn(w, name)
    },
    early(id, src) {
      const w = worlds.get(id)
      if (!w) return
      try {
        kit.run(w.at, src, '')
      } catch (e) {
        if (e && e.message === 'interrupted') throw e
        event('Runtime.exceptionThrown', { timestamp: Date.now(), exceptionDetails: details(e, w) })
      }
    },
    call(n, s) {
      const ok = (good, r) =>
        op(
          'X',
          n,
          good,
          good ? stringify(r) : stringify((r && r.cdp) || { code: -32000, message: String((r && r.message) || r) }),
        )
      try {
        const q = parse(s),
          f = Object.prototype.hasOwnProperty.call(METHODS, q.method)
            ? METHODS[q.method]
            : fail("'" + q.method + "' wasn't found", -32601)
        const r = f(q.params || {})
        if (typeof r === 'function') r(ok)
        else ok(1, r)
      } catch (e) {
        if (e && e.message === 'interrupted') throw e
        ok(0, e)
      }
    },
    fail(e, late) {
      const w = worlds.get(mainId),
        d = details(e, w)
      if (late) d.text = 'Uncaught (in promise)'
      event('Runtime.exceptionThrown', { timestamp: Date.now(), exceptionDetails: d })
    },
    ask(type, message, def) {
      op('XD', type, message, def)
    },
  }
})
