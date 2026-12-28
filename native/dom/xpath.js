// ---- XPath 1.0

const XTOKEN =
  /\s*(?:(::|\/\/|\.\.|!=|<=|>=|[()[\].@,/|+\-=<>*$])|(\d+(?:\.\d*)?|\.\d+)|"([^"]*)"|'([^']*)'|([A-Za-z_][\w.-]*(?::(?!:)(?:\*|[A-Za-z_][\w.-]*))?))/y
const xfail = s => {
  throw new DOMException("The string '" + s + "' is not a valid XPath expression.", 'SyntaxError')
}
const xtokens = s => {
  const out = []
  let end = s.trimEnd().length
  XTOKEN.lastIndex = 0
  while (XTOKEN.lastIndex < end) {
    const m = XTOKEN.exec(s)
    if (!m) xfail(s)
    if (m[1]) out.push({ k: m[1] })
    else if (m[2]) out.push({ k: 'number', v: +m[2] })
    else if (m[5]) out.push({ k: 'name', v: m[5] })
    else out.push({ k: 'text', v: m[3] !== undefined ? m[3] : m[4] })
  }
  return out
}
// Attribute nodes are plain records: Crimson keeps attributes as a map on the element
const xattrs = e =>
  e.nodeType === 1 ? Array.from(e._a, ([name, value]) => ({ nodeType: 2, name, value, ownerElement: e })) : []
const xup = n => (n.nodeType === 2 ? n.ownerElement : n._p)
const xkids = n => (n.nodeType === 1 || n.nodeType === 9 || n.nodeType === 11 ? Array.from(n.childNodes) : [])
const xbelow = (n, out = []) => {
  for (const k of xkids(n)) {
    out.push(k)
    xbelow(k, out)
  }
  return out
}
const xabove = n => {
  const out = []
  while ((n = xup(n))) out.push(n)
  return out
}
const xbeside = (n, after) => {
  const all = n.nodeType === 2 || !n._p ? [] : xkids(n._p),
    i = all.indexOf(n)
  return after ? all.slice(i + 1) : all.slice(0, Math.max(i, 0)).reverse()
}
const XAXES = {
  'self': n => [n],
  'child': xkids,
  'parent': n => (xup(n) ? [xup(n)] : []),
  'attribute': xattrs,
  'descendant': n => xbelow(n),
  'descendant-or-self': n => [n, ...xbelow(n)],
  'ancestor': xabove,
  'ancestor-or-self': n => [n, ...xabove(n)],
  'following-sibling': n => xbeside(n, true),
  'preceding-sibling': n => xbeside(n, false),
  'following': n => [n, ...xabove(n)].flatMap(p => xbeside(p, true).flatMap(k => [k, ...xbelow(k)])),
  'preceding': n => [n, ...xabove(n)].flatMap(p => xbeside(p, false).flatMap(k => [k, ...xbelow(k)].reverse())),
}
const xstring = n => (n.nodeType === 2 ? n.value : n.nodeType === 9 ? html.textContent : n.textContent || '')
const xtext = v => (Array.isArray(v) ? (v.length ? xstring(v[0]) : '') : String(v))
const xnumber = v => {
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return +v
  const s = xtext(v).trim()
  return /^-?(\d+(\.\d*)?|\.\d+)$/.test(s) ? +s : NaN
}
const xtruth = v => (Array.isArray(v) ? v.length > 0 : !!v)
const xlist = v => (Array.isArray(v) ? v : xfail('a node set was expected'))
const xclean = s => s.trim().split(/\s+/).join(' ')
const XCALLS = {
  'last': c => c.size,
  'position': c => c.pos,
  'count': (c, v) => xlist(v).length,
  'id': (c, v) => {
    const ids = (Array.isArray(v) ? v.map(xstring).join(' ') : xtext(v)).trim().split(/\s+/)
    return ids.map(i => document.getElementById(i)).filter(Boolean)
  },
  'local-name': (c, v) => xname(v ? v[0] : c.node).replace(/^.*:/, ''),
  'name': (c, v) => xname(v ? v[0] : c.node),
  'namespace-uri': (c, v) => ((v ? v[0] : c.node) || {}).namespaceURI || '',
  'string': (c, v) => (v === undefined ? xstring(c.node) : xtext(v)),
  'concat': (c, ...v) => v.map(xtext).join(''),
  'starts-with': (c, a, b) => xtext(a).startsWith(xtext(b)),
  'contains': (c, a, b) => xtext(a).includes(xtext(b)),
  'substring-before': (c, a, b) => {
    const i = xtext(a).indexOf(xtext(b))
    return i < 0 ? '' : xtext(a).slice(0, i)
  },
  'substring-after': (c, a, b) => {
    const i = xtext(a).indexOf(xtext(b))
    return i < 0 ? '' : xtext(a).slice(i + xtext(b).length)
  },
  'substring': (c, a, b, n) => {
    const from = Math.round(xnumber(b)),
      to = n === undefined ? Infinity : from + Math.round(xnumber(n))
    return Array.from(xtext(a))
      .filter((_, i) => i + 1 >= from && i + 1 < to)
      .join('')
  },
  'string-length': (c, v) => Array.from(v === undefined ? xstring(c.node) : xtext(v)).length,
  'normalize-space': (c, v) => xclean(v === undefined ? xstring(c.node) : xtext(v)),
  'translate': (c, a, from, to) => {
    const f = Array.from(xtext(from)),
      t = Array.from(xtext(to))
    return Array.from(xtext(a), x => (f.includes(x) ? t[f.indexOf(x)] || '' : x)).join('')
  },
  'boolean': (c, v) => xtruth(v),
  'not': (c, v) => !xtruth(v),
  'true': () => true,
  'false': () => false,
  'lang': (c, v) => {
    const want = lower(xtext(v))
    for (let n = c.node; n; n = xup(n)) {
      const l = n.nodeType === 1 && lower(attr(n, 'lang') || '')
      if (l) return l === want || l.startsWith(want + '-')
    }
    return false
  },
  'number': (c, v) => (v === undefined ? xnumber(xstring(c.node)) : xnumber(v)),
  'sum': (c, v) => xlist(v).reduce((s, n) => s + xnumber(xstring(n)), 0),
  'floor': (c, v) => Math.floor(xnumber(v)),
  'ceiling': (c, v) => Math.ceil(xnumber(v)),
  'round': (c, v) => Math.round(xnumber(v)),
}
const xname = n => (!n ? '' : n.nodeType === 1 ? n.localName : n.nodeType === 2 ? n.name : '')
// Without doubles, in document order
const xsort = v => {
  const at = new Map()
  let i = 0
  for (const n of [document, ...xbelow(document)]) at.set(n, i++)
  const place = n => (n.nodeType === 2 ? (at.get(n.ownerElement) ?? i) + 0.5 : (at.get(n) ?? i))
  const seen = new Set()
  return v
    .filter(n => {
      const k = n.nodeType === 2 ? n.ownerElement._n + '@' + n.name : n
      return !seen.has(k) && seen.add(k)
    })
    .sort((a, b) => place(a) - place(b))
}
const xcompare = (op, a, b) => {
  const one = (x, y) => {
    if (op === '=' || op === '!=') {
      const same =
        typeof x === 'boolean' || typeof y === 'boolean'
          ? xtruth(x) === xtruth(y)
          : typeof x === 'number' || typeof y === 'number'
            ? xnumber(x) === xnumber(y)
            : x === y
      return same === (op === '=')
    }
    const p = xnumber(x),
      q = xnumber(y)
    return op === '<' ? p < q : op === '>' ? p > q : op === '<=' ? p <= q : p >= q
  }
  if (typeof a === 'boolean' || typeof b === 'boolean') return one(xtruth(a), xtruth(b))
  const p = Array.isArray(a) ? a.map(xstring) : [a],
    q = Array.isArray(b) ? b.map(xstring) : [b]
  return p.some(x => q.some(y => one(x, y)))
}

// The expression as a function of { node, pos, size }
const xcompile = source => {
  const t = xtokens(String(source))
  let i = 0
  const is = k => i < t.length && t[i].k === k
  const take = k => is(k) && !!++i
  const need = k => take(k) || xfail(source)
  const word = w => is('name') && t[i].v === w && !!++i
  const level = (next, ops) => () => {
    let a = next()
    for (;;) {
      const o = ops.find(o => (/^[a-z]/.test(o) ? word(o) : take(o)))
      if (!o) return a
      const l = a,
        r = next()
      a =
        {
          'or': c => xtruth(l(c)) || xtruth(r(c)),
          'and': c => xtruth(l(c)) && xtruth(r(c)),
          '+': c => xnumber(l(c)) + xnumber(r(c)),
          '-': c => xnumber(l(c)) - xnumber(r(c)),
          '*': c => xnumber(l(c)) * xnumber(r(c)),
          'div': c => xnumber(l(c)) / xnumber(r(c)),
          'mod': c => xnumber(l(c)) % xnumber(r(c)),
          '|': c => xsort(xlist(l(c)).concat(xlist(r(c)))),
        }[o] || (c => xcompare(o, l(c), r(c)))
    }
  }
  const predicates = () => {
    const v = []
    while (take('[')) {
      v.push(expr())
      need(']')
    }
    return v
  }
  const filter = (nodes, tests) => {
    for (const f of tests) {
      const size = nodes.length
      nodes = nodes.filter((node, k) => {
        const v = f({ node, pos: k + 1, size })
        return typeof v === 'number' ? v === k + 1 : xtruth(v)
      })
    }
    return nodes
  }
  const step = () => {
    if (take('.')) return n => [n]
    if (take('..')) return XAXES.parent
    let axis = 'child'
    if (take('@')) axis = 'attribute'
    else if (is('name') && t[i + 1] && t[i + 1].k === '::') {
      axis = t[i].v
      i += 2
      if (!XAXES[axis]) xfail(source)
    }
    let test
    if (take('*')) test = n => n.nodeType === (axis === 'attribute' ? 2 : 1)
    else {
      if (!is('name')) xfail(source)
      const name = t[i++].v
      if (take('(')) {
        if (name === 'processing-instruction') take('text')
        need(')')
        const type = { 'text': 3, 'comment': 8, 'processing-instruction': 7, 'node': 0 }[name]
        if (type === undefined) xfail(source)
        test = n => !type || n.nodeType === type
      } else {
        // Names in HTML documents compare without case
        const low = lower(name)
        test =
          axis === 'attribute'
            ? n => n.name === low || n.name === name
            : n => n.nodeType === 1 && (n.localName === low || n.localName === name)
      }
    }
    const tests = predicates()
    return n => filter(XAXES[axis](n).filter(test), tests)
  }
  const walk = (from, steps) => {
    for (const s of steps) from = steps.length > 1 || from.length > 1 ? xsort(from.flatMap(s)) : from.flatMap(s)
    return from
  }
  const below = n => XAXES['descendant-or-self'](n)
  const steps = () => {
    const v = [step()]
    for (;;) {
      if (take('//')) v.push(below, step())
      else if (take('/')) v.push(step())
      else return v
    }
  }
  const primary = () => {
    if (is('number') || is('text')) {
      const v = t[i++].v
      return () => v
    }
    if (take('(')) {
      const f = expr()
      need(')')
      return f
    }
    const f = XCALLS[t[i].v],
      args = []
    if (!f) xfail(source)
    i += 2
    if (!take(')')) {
      do args.push(expr())
      while (take(','))
      need(')')
    }
    return c => f(c, ...args.map(a => a(c)))
  }
  const calls = () =>
    is('name') && t[i + 1] && t[i + 1].k === '(' && !/^(text|comment|node|processing-instruction)$/.test(t[i].v)
  const path = () => {
    if (i >= t.length) xfail(source)
    const root = n => {
      while (xup(n)) n = xup(n)
      return n
    }
    if (take('//')) {
      const s = steps()
      return c => walk([root(c.node)], [below, ...s])
    }
    if (take('/')) {
      const s = i < t.length && (is('name') || is('*') || is('@') || is('.') || is('..')) ? steps() : []
      return c => walk([root(c.node)], s)
    }
    if (is('number') || is('text') || is('(') || calls()) {
      const f = primary(),
        tests = predicates(),
        s = take('//') ? [below, ...steps()] : take('/') ? steps() : []
      if (!tests.length && !s.length) return f
      return c => walk(filter(xlist(f(c)), tests), s)
    }
    const s = steps()
    return c => walk([c.node], s)
  }
  const union = level(path, ['|'])
  const unary = () => {
    if (!take('-')) return union()
    const f = unary()
    return c => -xnumber(f(c))
  }
  const times = level(unary, ['*', 'div', 'mod']),
    plus = level(times, ['+', '-']),
    order = level(plus, ['<=', '>=', '<', '>']),
    equal = level(order, ['=', '!=']),
    and = level(equal, ['and'])
  let depth = 0
  const either = level(and, ['or'])
  const expr = () => {
    if (++depth > 200) xfail(source)
    const f = either()
    depth--
    return f
  }
  const f = expr()
  if (i < t.length) xfail(source)
  return f
}

const XTYPES = {
  ANY_TYPE: 0,
  NUMBER_TYPE: 1,
  STRING_TYPE: 2,
  BOOLEAN_TYPE: 3,
  UNORDERED_NODE_ITERATOR_TYPE: 4,
  ORDERED_NODE_ITERATOR_TYPE: 5,
  UNORDERED_NODE_SNAPSHOT_TYPE: 6,
  ORDERED_NODE_SNAPSHOT_TYPE: 7,
  ANY_UNORDERED_NODE_TYPE: 8,
  FIRST_ORDERED_NODE_TYPE: 9,
}
class XPathResult {
  constructor(v, type) {
    if (!type) type = Array.isArray(v) ? 4 : typeof v === 'number' ? 1 : typeof v === 'string' ? 2 : 3
    if (type > 3 && !Array.isArray(v)) throw new TypeError('The result is not a node set')
    this.resultType = type
    this.invalidIteratorState = false
    hide(this, '_v', v)
    hide(this, '_i', 0)
  }
  _is(...types) {
    if (!types.includes(this.resultType)) throw new TypeError('The result type is ' + this.resultType)
    return this._v
  }
  get numberValue() {
    return xnumber(this._is(1))
  }
  get stringValue() {
    return xtext(this._is(2))
  }
  get booleanValue() {
    return xtruth(this._is(3))
  }
  get singleNodeValue() {
    return this._is(8, 9)[0] || null
  }
  get snapshotLength() {
    return this._is(6, 7).length
  }
  snapshotItem(i) {
    return this._is(6, 7)[i] || null
  }
  iterateNext() {
    return this._is(4, 5)[this._i++] || null
  }
}
Object.assign(XPathResult, XTYPES)
Object.assign(XPathResult.prototype, XTYPES)
class XPathExpression {
  constructor(s) {
    hide(this, '_f', xcompile(s))
  }
  evaluate(node, type = 0) {
    return new XPathResult(this._f({ node, pos: 1, size: 1 }), type)
  }
}
class XPathEvaluator {
  createExpression(s) {
    return new XPathExpression(s)
  }
  createNSResolver(n) {
    return n
  }
  evaluate(s, node, resolver, type = 0) {
    return new XPathExpression(s).evaluate(node, type)
  }
}
Object.assign(window, { XPathResult, XPathExpression, XPathEvaluator })
for (const k of ['createExpression', 'createNSResolver', 'evaluate'])
  Object.defineProperty(Document.prototype, k, {
    value: XPathEvaluator.prototype[k],
    configurable: true,
    writable: true,
  })
