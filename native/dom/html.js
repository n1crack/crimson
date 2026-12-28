// ---- parsing and writing HTML

const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' ')),
  RAW = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript'])
const ENT = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\xa0',
  copy: '©',
  reg: '®',
  trade: '™',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
  middot: '·',
  times: '×',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  deg: '°',
  larr: '←',
  rarr: '→',
  uarr: '↑',
  darr: '↓',
  ouml: 'ö',
  Ouml: 'Ö',
  uuml: 'ü',
  Uuml: 'Ü',
  ccedil: 'ç',
  Ccedil: 'Ç',
  acirc: 'â',
  icirc: 'î',
  ucirc: 'û',
  auml: 'ä',
  Auml: 'Ä',
  szlig: 'ß',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  check: '✓',
  zwnj: '\u200c',
  zwj: '\u200d',
  shy: '\xad',
  ensp: '\u2002',
  emsp: '\u2003',
  thinsp: '\u2009',
  frac12: '½',
  plusmn: '±',
  sect: '§',
}
const unesc = s =>
  s.indexOf('&') < 0
    ? s
    : s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));?/gi, (m, h, d, n) => {
        if (n) return n in ENT ? ENT[n] : m
        const c = h ? parseInt(h, 16) : +d
        return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : '\ufffd'
      })
const CLOSES = {
  li: ['li'],
  dt: ['dt', 'dd'],
  dd: ['dt', 'dd'],
  option: ['option'],
  optgroup: ['option', 'optgroup'],
  tr: ['tr', 'td', 'th'],
  td: ['td', 'th'],
  th: ['td', 'th'],
  tbody: ['tbody', 'thead', 'tfoot', 'tr', 'td', 'th'],
  thead: ['tbody'],
  tfoot: ['tbody', 'thead', 'tr', 'td', 'th'],
}
const STOP = {
  li: /^(ul|ol)$/,
  dt: /^dl$/,
  dd: /^dl$/,
  tr: /^(table|tbody|thead|tfoot)$/,
  td: /^(tr|table)$/,
  th: /^(tr|table)$/,
  tbody: /^table$/,
  thead: /^table$/,
  tfoot: /^table$/,
  option: /^(select|datalist|optgroup)$/,
  optgroup: /^select$/,
}
function parseInto(root, s, ctx) {
  const st = [root]
  let i = 0
  const top = () => st[st.length - 1],
    add = n => {
      const p = top(),
        t = p.localName === 'template' ? p.content : p,
        k = t.childNodes
      n._p = t
      n._i = k.length
      k.push(n)
    }
  const re = /([^\s=\/>][^\s=\/>]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?|\/(?=>)|>/g
  while (i < s.length) {
    let j = s.indexOf('<', i)
    if (j < 0) j = s.length
    if (j > i) {
      add(new Text(unesc(s.slice(i, j))))
      i = j
      continue
    }
    const c = s[i + 1]
    if (c === '!') {
      if (s.startsWith('<!--', i)) {
        let e = s.indexOf('-->', i + 4)
        if (e < 0) e = s.length
        add(new Comment(s.slice(i + 4, e)))
        i = e + 3
      } else {
        const e = s.indexOf('>', i)
        i = e < 0 ? s.length : e + 1
      }
      continue
    }
    if (c === '/') {
      const e = s.indexOf('>', i),
        t = s
          .slice(i + 2, e < 0 ? s.length : e)
          .trim()
          .toLowerCase()
      i = e < 0 ? s.length : e + 1
      for (let k = st.length - 1; k > 0; k--)
        if (st[k].localName === t || lower(st[k].localName) === t) {
          st.length = k
          break
        }
      continue
    }
    if (!c || !/[a-z]/i.test(c)) {
      add(new Text('<'))
      i++
      continue
    }
    const m = /^[^\s\/>]+/.exec(s.slice(i + 1, i + 80)),
      raw = m[0],
      t = raw.toLowerCase()
    re.lastIndex = i + 1 + raw.length
    const at = []
    let self = false,
      a
    while ((a = re.exec(s))) {
      if (a[0] === '>') break
      if (a[0] === '/') {
        self = true
        continue
      }
      at.push([a[1].toLowerCase(), unesc(a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] || '')])
    }
    i = a ? re.lastIndex : s.length
    if (t === 'html' || t === 'body' || t === 'head') continue
    const cl = CLOSES[t]
    if (cl)
      for (let k = st.length - 1; k > 0; k--) {
        if (cl.includes(st[k].localName)) {
          st.length = k
          continue
        }
        if (STOP[t].test(st[k].localName)) break
      }
    if (BLOCK.has(t) && top().localName === 'p') st.pop()
    const svg = t === 'svg' || (top()._ns === SVGNS && top().localName !== 'foreignobject'),
      el = make(t, svg ? SVGNS : undefined)
    for (const [k, v] of at) if (!el._a.has(k)) el._a.set(k, v)
    add(el)
    if (RAW.has(t) && !svg) {
      const e = new RegExp('</' + t + '\\s*>', 'i').exec(s.slice(i))
      const x = e ? s.slice(i, i + e.index) : s.slice(i)
      if (x) {
        const n = new Text(t === 'textarea' || t === 'title' ? unesc(x) : x)
        n._p = el
        el.childNodes.push(n)
      }
      i = e ? i + e.index + e[0].length : s.length
      continue
    }
    if (!VOID.has(t) && !(self && svg)) st.push(el)
  }
}
const escT = s => s.replace(/&/g, '&amp;').replace(/\xa0/g, '&nbsp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
  escA = s => s.replace(/&/g, '&amp;').replace(/\xa0/g, '&nbsp;').replace(/"/g, '&quot;')
const inner = n => {
  let s = ''
  if (n._k) for (const x of n._k) s += outer(x)
  return s
}
const outer = x => {
  if (x.nodeType === 3)
    return x._p && RAW.has(x._p.localName) && x._p.localName !== 'textarea' && x._p.localName !== 'title'
      ? x._t
      : escT(x._t)
  if (x.nodeType === 8) return '<!--' + x._t + '-->'
  if (x.nodeType !== 1) return inner(x)
  attr(x, 'style')
  let s = '<' + x.localName
  for (const [k, v] of x._a) s += ' ' + k + '="' + escA(v) + '"'
  s += '>'
  return VOID.has(x.localName) ? s : s + (x._tpl ? inner(x._tpl) : inner(x)) + '</' + x.localName + '>'
}
