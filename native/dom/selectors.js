// ---- selectors

const esc = s =>
  s.replace(/\\([0-9a-f]{1,6} ?|.)/gi, (m, c) => (/^[0-9a-f]/i.test(c) ? String.fromCodePoint(parseInt(c, 16)) : c))
const selCache = new Map()
const elIndex = (e, last, tag) => {
  const k = e._p && e._p._k
  if (!k) return 1
  let n = 0
  if (last)
    for (let i = k.length - 1; i >= 0; i--) {
      const x = k[i]
      if (x.nodeType === 1 && (!tag || x.localName === tag)) {
        n++
        if (x === e) return n
      }
    }
  else
    for (const x of k)
      if (x.nodeType === 1 && (!tag || x.localName === tag)) {
        n++
        if (x === e) return n
      }
  return n
}
const nth = s => {
  s = s.trim().toLowerCase()
  if (s === 'odd') return [2, 1]
  if (s === 'even') return [2, 0]
  const m = /^([+-]?\d*)n\s*(?:([+-])\s*(\d+))?$/.exec(s)
  if (m) return [m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : +m[1], m[3] ? +(m[2] + m[3]) : 0]
  if (!/^[+-]?\d+$/.test(s)) throw 0
  return [0, +s]
}
const nthOk = ([a, b], i) => (a === 0 ? i === b : (i - b) / a >= 0 && (i - b) % a === 0)
const visibleParts = s => {
  const r = []
  let d = 0,
    q = '',
    a = 0
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) {
      if (c === '\\') i++
      else if (c === q) q = ''
    } else if (c === '\\') i++
    else if (c === '"' || c === "'") q = c
    else if (c === '(' || c === '[') d++
    else if (c === ')' || c === ']') d--
    else if (c === ',' && !d) {
      r.push(s.slice(a, i))
      a = i + 1
    }
  }
  r.push(s.slice(a))
  return r
}
function compile(sel) {
  let c = selCache.get(sel)
  if (c) return c
  try {
    c = visibleParts(sel).map(one)
  } catch (e) {
    if (e && e.message === 'interrupted') throw e
    throw new DOMException("'" + sel + "' is not a valid selector.", 'SyntaxError')
  }
  if (selCache.size > 800) selCache.clear()
  selCache.set(sel, c)
  return c
}
function one(s) {
  // [{tests, comb}] right to left
  s = s.trim()
  if (!s) throw 0
  const seq = []
  let cur = { t: [], comb: '' },
    i = 0
  const name = () => {
    const m = /^(?:\\[0-9a-f]{1,6} ?|\\.|[\w\u0080-\uffff-])+/i.exec(s.slice(i))
    if (!m) throw 0
    i += m[0].length
    return esc(m[0])
  }
  const args = () => {
    let d = 1,
      a = ++i,
      q = ''
    for (; i < s.length; i++) {
      const c = s[i]
      if (q) {
        if (c === q) q = ''
      } else if (c === '"' || c === "'") q = c
      else if (c === '(') d++
      else if (c === ')' && !--d) return s.slice(a, i++)
    }
    throw 0
  }
  while (i < s.length) {
    const c = s[i]
    if (/[\s>+~]/.test(c)) {
      const m = /^\s*([>+~]?)\s*/.exec(s.slice(i))
      i += m[0].length
      if (i >= s.length) throw 0
      if (!cur.t.length && !(seq.length === 0 && m[1])) throw 0
      seq.push(cur)
      cur = { t: [], comb: m[1] || ' ' }
      continue
    }
    if (c === '*') {
      i++
      cur.t.push(() => true)
    } else if (c === '#') {
      i++
      const v = name()
      cur.id = v
      cur.t.push(e => e._a.get('id') === v)
    } else if (c === '.') {
      i++
      const v = name()
      cur.cls = v
      cur.t.push(e => hasClass(e, v))
    } else if (c === '[') {
      const m =
        /^\[\s*([\w:|\u0080-\uffff-]+)\s*(?:([~|^$*]?=)\s*(?:"((?:\\.|[^"])*)"|'((?:\\.|[^'])*)'|((?:\\.|[^\]\s])+))\s*([is])?\s*)?\]/.exec(
          s.slice(i),
        )
      if (!m) throw 0
      i += m[0].length
      const k = m[1].toLowerCase(),
        o = m[2]
      if (k !== 'style' && k !== 'class' && k !== 'id') cur.at = k
      let v = m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : m[5]
      if (v !== undefined) v = esc(v)
      const ci = m[6] === 'i' || (o === '=' && k === 'type')
      if (ci && v) v = v.toLowerCase()
      const g = e => {
        const x = attr(e, k)
        return x === null ? null : ci ? x.toLowerCase() : x
      }
      cur.t.push(
        !o
          ? e => attr(e, k) !== null
          : o === '='
            ? e => g(e) === v
            : o === '~='
              ? e => {
                  const x = g(e)
                  return x !== null && x.split(/\s+/).includes(v)
                }
              : o === '|='
                ? e => {
                    const x = g(e)
                    return x !== null && (x === v || x.startsWith(v + '-'))
                  }
                : o === '^='
                  ? e => {
                      const x = g(e)
                      return !!v && x !== null && x.startsWith(v)
                    }
                  : o === '$='
                    ? e => {
                        const x = g(e)
                        return !!v && x !== null && x.endsWith(v)
                      }
                    : e => {
                        const x = g(e)
                        return !!v && x !== null && x.includes(v)
                      },
      )
    } else if (c === ':') {
      i++
      if (s[i] === ':') {
        i++
        name()
        cur.t.push(() => false)
        continue
      }
      const p = name().toLowerCase(),
        a = s[i] === '(' ? args() : null
      const fn = ['checked', 'disabled', 'enabled']
      if (p === 'not' || p === 'is' || p === 'where' || p === 'matches' || p === '-webkit-any') {
        const q = compile(a)
        cur.t.push(p === 'not' ? (e, r) => !test(q, e, r) : (e, r) => test(q, e, r))
      } else if (p === 'has') {
        const q = visibleParts(a).map(x => one(/^\s*[>+~]/.test(x) ? ':scope ' + x : ':scope ' + x))
        cur.t.push(e => {
          const w = /^\s*[+~]/.test(a) ? e._p : e
          return w && find(q, w, true, e).length > 0
        })
      } else if (p.startsWith('nth-')) {
        const of = p.endsWith('of-type'),
          last = p.includes('last'),
          f = nth(a.split(/\sof\s/)[0])
        cur.t.push(e => nthOk(f, elIndex(e, last, of && e.localName)))
      } else if (a !== null && p !== 'lang' && p !== 'dir') throw 0
      else
        cur.t.push(
          {
            'first-child': e => elIndex(e) === 1,
            'last-child': e => elIndex(e, true) === 1,
            'only-child': e => elIndex(e) === 1 && elIndex(e, true) === 1,
            'first-of-type': e => elIndex(e, false, e.localName) === 1,
            'last-of-type': e => elIndex(e, true, e.localName) === 1,
            'only-of-type': e => elIndex(e, false, e.localName) === 1 && elIndex(e, true, e.localName) === 1,
            'checked': e => (e.localName === 'option' ? e.selected : !!e.checked),
            'disabled': e => e._a.has('disabled'),
            'enabled': e =>
              /^(input|button|select|textarea|option|fieldset)$/.test(e.localName) && !e._a.has('disabled'),
            'required': e => e._a.has('required'),
            'optional': e => !e._a.has('required'),
            'empty': e => !e._k || !e._k.some(x => x.nodeType !== 8),
            'root': e => e === html,
            'scope': (e, r) => e === (r || html),
            'hover': e => !!hovered && e.contains(hovered),
            'active': () => false,
            'focus': e => e === focused,
            'focus-within': e => !!focused && e.contains(focused),
            'focus-visible': e => e === focused,
            'target': e => !!location.hash && e.id === location.hash.slice(1),
            'link': e => e.localName === 'a' && e._a.has('href'),
            'any-link': e => e.localName === 'a' && e._a.has('href'),
            'visited': () => false,
            'placeholder-shown': e => e._a.has('placeholder') && !e.value,
            'valid': () => true,
            'invalid': () => false,
            'read-only': e => e._a.has('readonly'),
            'defined': e => !e.localName.includes('-') || !!e._ce,
            'lang': () => true,
            'dir': () => true,
            'popover-open': e => e._a.has('popover-open'),
            'fullscreen': () => false,
            'open': e => e._a.has('open'),
            'indeterminate': e => !!e.indeterminate,
            'autofill': () => false,
            'before': () => false,
            'after': () => false,
          }[p] ||
            (() => {
              throw 0
            })(),
        )
    } else {
      const v = name().toLowerCase()
      cur.tag = v
      cur.t.unshift(e => e.localName === v)
    }
  }
  if (!cur.t.length) throw 0
  seq.push(cur)
  return seq
}
const okOne = (c, e, r) => {
  for (const t of c.t) if (!t(e, r)) return false
  return true
}
function back(seq, i, e, r) {
  if (i < 0) return true
  const comb = seq[i + 1].comb,
    c = seq[i]
  if (!c.t.length) return comb === '>' ? e._p === r : true
  if (comb === '>') {
    const p = e.parentElement
    return !!p && okOne(c, p, r) && back(seq, i - 1, p, r)
  }
  if (comb === '+') {
    const p = e.previousElementSibling
    return !!p && okOne(c, p, r) && back(seq, i - 1, p, r)
  }
  if (comb === '~') {
    let p = e
    while ((p = p.previousElementSibling)) if (okOne(c, p, r) && back(seq, i - 1, p, r)) return true
    return false
  }
  let p = e
  while ((p = p.parentElement)) if (okOne(c, p, r) && back(seq, i - 1, p, r)) return true
  return false
}
const test = (q, e, r) => {
  for (const s of q) {
    const l = s.length - 1
    if (okOne(s[l], e, r) && back(s, l - 1, e, r)) return true
  }
  return false
}
// The unit's index key with the fewest candidates; '' if none
const keyOf = l => {
  let k = '',
    n = Infinity
  const see = x => {
    const m = listOf(x).length
    if (m < n) {
      n = m
      k = x
    }
  }
  if (l.cls) see('.' + l.cls)
  if (l.tag) see(l.tag)
  if (l.at && n > 8 && idxAttr(l.at)) see('[' + l.at)
  return k
}
function find(q, root, first, scope) {
  const res = new NodeList(),
    sc = scope || (root === document ? null : root)
  if (q.length === 1) {
    const l = q[0][q[0].length - 1]
    if (l.id && root._live) {
      const c = ids.get(l.id) || []
      for (const e of c)
        if (e !== root && root.contains(e) && test(q, e, sc)) {
          res.push(e)
          if (first) break
        }
      return res
    }
  }
  if (root._live) {
    const keys = []
    for (const p of q) {
      const l = p[p.length - 1],
        k = keyOf(l)
      if (!k) break
      keys.push(k)
    }
    if (keys.length === q.length) {
      if (q.length === 1) {
        const p = q[0],
          bare = p.length === 1 && p[0].t.length === 1 && (p[0].cls || p[0].tag),
          a = listOf(keys[0]),
          all = root === document
        // If a part required above doesn't exist the result is empty; if there is one, only what is below it is looked at
        if (p.length > 1 && a.length > 4) {
          let only = null
          for (let i = p.length - 2; i >= 0; i--) {
            const cb = p[i + 1].comb
            if (cb !== ' ' && cb !== '>') break
            const l = p[i],
              o = l.id ? ids.get(l.id) || NONE : l.cls || l.tag ? listOf(l.cls ? '.' + l.cls : l.tag) : null
            if (!o) continue
            if (!o.length) return res
            if (o.length === 1) {
              only = o[0]
              break
            }
          }
          if (only) {
            const top = all || inside(root, only) ? only : root === only || inside(only, root) ? root : null
            if (!top) return res
            for (let i = spot(a, top), m = a.length; i < m; i++) {
              const e = a[i]
              if (!inside(top, e)) break
              if (test(q, e, sc)) {
                res.push(e)
                if (first) return res
              }
            }
            return res
          }
        }
        // ".sidebar .icon" on the document: goes from the few outer ones inward instead of walking every candidate's ancestors
        if (all && p.length === 2 && p[1].comb === ' ' && p[0].t.length && (p[0].cls || p[0].tag)) {
          const o = listOf(p[0].cls ? '.' + p[0].cls : p[0].tag)
          if (o.length * 4 < a.length) {
            let was = null
            for (const d of o) {
              if ((was && inside(was, d)) || !okOne(p[0], d, sc)) continue
              was = d
              for (let i = spot(a, d), m = a.length; i < m && inside(d, a[i]); i++)
                if (p[1].t.length === 1 || okOne(p[1], a[i], sc)) {
                  res.push(a[i])
                  if (first) return res
                }
            }
            return res
          }
        }
        for (let i = all ? 0 : spot(a, root), m = a.length; i < m; i++) {
          const e = a[i]
          if (!all && !inside(root, e)) break
          if (bare || test(q, e, sc)) {
            res.push(e)
            if (first) return res
          }
        }
        return res
      }
      let total = 0
      const lists = keys.map(k => under(root, k))
      for (const x of lists) total += x.length
      if (total < 600) {
        const hit = new Set()
        for (let j = 0; j < q.length; j++) {
          const one = [q[j]],
            a = lists[j]
          for (let i = 0, m = a.length; i < m; i++) if (!hit.has(a[i]) && test(one, a[i], sc)) hit.add(a[i])
        }
        const v = [...hit]
        if (v.length > 1) v.sort(order)
        for (const e of v) {
          res.push(e)
          if (first) break
        }
        return res
      }
    }
  }
  const a = below(root)
  for (let i = 0, m = a.length; i < m; i++)
    if (test(q, a[i], sc)) {
      res.push(a[i])
      if (first) return res
    }
  return res
}
const parentish = {
  querySelector(s) {
    return find(compile(String(s)), this, true)[0] || null
  },
  querySelectorAll(s) {
    return find(compile(String(s)), this, false)
  },
  getElementsByTagName(t) {
    return byTag(this, lower(t))
  },
  getElementsByTagNameNS(ns, t) {
    return this.getElementsByTagName(t)
  },
  getElementsByClassName(c) {
    const v = String(c).trim().split(/\s+/)
    if (v.length === 1) return byClass(this, v[0])
    return walkEls(this, e => v.every(x => hasClass(e, x)))
  },
  append(...a) {
    for (const x of a) this.appendChild(x instanceof Node ? x : new Text(x))
  },
  prepend(...a) {
    const f = this.firstChild
    for (const x of a) this.insertBefore(x instanceof Node ? x : new Text(x), f)
  },
  replaceChildren(...a) {
    while (this._k && this._k.length) this._cut(this._k[this._k.length - 1])
    this.append(...a)
  },
}
const parentGet = {
  children() {
    if (this._cv !== version) {
      hide(this, '_cv', version)
      const c = new HTMLCollection()
      if (this._k) for (const x of this._k) if (x.nodeType === 1) c.push(x)
      hide(this, '_cc', c)
    }
    return this._cc
  },
  childElementCount() {
    return this.children.length
  },
  firstElementChild() {
    return this.children[0] || null
  },
  lastElementChild() {
    const c = this.children
    return c[c.length - 1] || null
  },
}
const mixParent = P => {
  for (const k in parentish) hide(P, k, parentish[k])
  for (const k in parentGet) Object.defineProperty(P, k, { get: parentGet[k], configurable: true, enumerable: true })
}
// Elements below the root in document order; kept until the tree changes
const below = r => {
  if (r._bv === tree && r._live) return r._bl
  const res = new HTMLCollection()
  if (r._k) gather(r._k, res)
  if (r._live) {
    hide(r, '_bv', tree)
    hide(r, '_bl', res)
  }
  return res
}
const walkEls = (r, f) => {
  const res = new HTMLCollection(),
    a = below(r)
  for (let i = 0, m = a.length; i < m; i++) if (f(a[i])) res.push(a[i])
  return res
}
// Tag and class index: elements of the document in document order. When the tree changes only the changed elements are processed.
// a: sorted list, n: new ones not placed yet, x: ones to remove, v: document-wide result
const idx = new Map(),
  NONE = []
const idxPut = (k, e) => {
  let L = idx.get(k)
  if (!L) idx.set(k, (L = { a: [], n: new Set(), x: new Set(), v: null }))
  L.n.add(e)
  L.v = null
}
const idxCut = (k, e) => {
  const L = idx.get(k)
  if (!L) return
  if (!L.n.delete(e)) L.x.add(e)
  L.v = null
}
// Class text -> index keys; the same texts repeat a lot
const keyMemo = new Map()
const keysOf = v => {
  if (!v) return NONE
  let k = keyMemo.get(v)
  if (!k) {
    if (keyMemo.size > 5000) keyMemo.clear()
    keyMemo.set(v, (k = [...new Set(v.split(/\s+/).filter(Boolean))].map(x => '.' + x)))
  }
  return k
}
// An attribute index is kept only for names that are searched (with the key '[name')
const byAttr = new Set()
const idxAttr = k => {
  if (byAttr.has(k)) return true
  if (byAttr.size >= 60) return false
  if (!indexed) idxAll()
  byAttr.add(k)
  const L = { a: [], n: new Set(), x: new Set(), v: null },
    a = below(document)
  for (let i = 0, m = a.length; i < m; i++) if (a[i]._a.has(k)) L.a.push(a[i])
  idx.set('[' + k, L)
  return true
}
// The index is built at the first search
let indexed = false
const idxAdd = e => {
  if (!indexed) return
  idxPut(e.localName, e)
  for (const k of keysOf(e._a.get('class'))) idxPut(k, e)
  for (const k of byAttr) if (e._a.has(k)) idxPut('[' + k, e)
}
const idxDel = e => {
  if (!indexed) return
  idxCut(e.localName, e)
  for (const k of keysOf(e._a.get('class'))) idxCut(k, e)
  for (const k of byAttr) if (e._a.has(k)) idxCut('[' + k, e)
}
const idxCls = (e, old) => {
  if (!indexed || !e._live) return
  const o = keysOf(old),
    c = keysOf(e._a.get('class'))
  if (o === c) return
  for (const k of o) if (!c.includes(k)) idxCut(k, e)
  for (const k of c) if (!o.includes(k)) idxPut(k, e)
}
const idxAll = () => {
  indexed = true
  const put = (k, e) => {
    const L = idx.get(k)
    if (L) L.a.push(e)
    else idx.set(k, { a: [e], n: new Set(), x: new Set(), v: null })
  }
  const a = below(document)
  for (let i = 0, m = a.length; i < m; i++) {
    const e = a[i]
    put(e.localName, e)
    for (const k of keysOf(e._a.get('class'))) put(k, e)
  }
}
// The first place in order after e
const spot = (a, e) => {
  let l = 0,
    h = a.length
  while (l < h) {
    const m = (l + h) >> 1
    if (order(a[m], e) > 0) h = m
    else l = m + 1
  }
  return l
}
const listOf = k => {
  if (!indexed) idxAll()
  const L = idx.get(k)
  if (!L) return NONE
  if (L.x.size) {
    const x = L.x
    L.a = L.a.filter(e => !x.has(e))
    L.x = new Set()
  }
  if (L.n.size) {
    const n = [...L.n]
    L.n = new Set()
    for (let i = 1; i < n.length; i++)
      if (order(n[i - 1], n[i]) > 0) {
        n.sort(order)
        break
      }
    const a = L.a
    if (!a.length) L.a = n
    else if (order(a[a.length - 1], n[0]) < 0) for (const e of n) a.push(e)
    else if (n.length < 8) for (const e of n) a.splice(spot(a, e), 0, e)
    else {
      const m = []
      let i = 0,
        j = 0
      while (i < a.length && j < n.length) m.push(order(a[i], n[j]) < 0 ? a[i++] : n[j++])
      while (i < a.length) m.push(a[i++])
      while (j < n.length) m.push(n[j++])
      L.a = m
    }
  }
  return L.a
}
// those below r are adjacent in the array
const under = (r, k) => {
  const a = listOf(k)
  if (r === document) {
    const L = idx.get(k)
    if (!L) return new HTMLCollection()
    if (!L.v) {
      L.v = new HTMLCollection()
      for (let i = 0, m = a.length; i < m; i++) L.v[i] = a[i]
    }
    return L.v
  }
  const res = new HTMLCollection()
  let n = 0
  for (let i = spot(a, r), m = a.length; i < m && inside(r, a[i]); i++) res[n++] = a[i]
  return res
}
const byClass = (r, c) => (r._live ? under(r, '.' + c) : walkEls(r, e => hasClass(e, c)))
const byTag = (r, t) => (t === '*' ? below(r) : r._live ? under(r, t) : walkEls(r, e => e.localName === t))
const childish = {
  remove() {
    if (this._p) this._p._cut(this)
  },
  before(...a) {
    for (const x of a) this._p.insertBefore(x instanceof Node ? x : new Text(x), this)
  },
  after(...a) {
    const n = this.nextSibling
    for (const x of a) this._p.insertBefore(x instanceof Node ? x : new Text(x), n)
  },
  replaceWith(...a) {
    const p = this._p
    if (!p) return
    const n = this.nextSibling
    p._cut(this)
    for (const x of a) p.insertBefore(x instanceof Node ? x : new Text(x), n)
  },
}
const sib = (e, d) => {
  if (!e._p) return null
  const k = e._p._k
  let i = e._at + d
  while (k[i]) {
    if (k[i].nodeType === 1) return k[i]
    i += d
  }
  return null
}
const mixChild = P => {
  for (const k in childish) hide(P, k, childish[k])
  Object.defineProperty(P, 'nextElementSibling', {
    get() {
      return sib(this, 1)
    },
    configurable: true,
  })
  Object.defineProperty(P, 'previousElementSibling', {
    get() {
      return sib(this, -1)
    },
    configurable: true,
  })
}
mixChild(CharacterData.prototype)
class DocumentFragment extends Node {
  get nodeType() {
    return 11
  }
  get nodeName() {
    return '#document-fragment'
  }
  getElementById(i) {
    return walkEls(this, e => e.id === i)[0] || null
  }
}
mixParent(DocumentFragment.prototype)
