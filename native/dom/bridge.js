// ---- scripts

const isJs = t =>
  !t || /^(text|application)\/(x-)?(java|ecma)script$/i.test(t.split(';')[0].trim()) || lower(t) === 'module'
function runScript(x) {
  if (x._ran || !isJs(attr(x, 'type'))) return
  const src = attr(x, 'src'),
    mod = lower(attr(x, 'type') || '') === 'module'
  if (src) {
    hide(x, '_ran', true)
    op('J', idOf(x), resolve(src), mod ? 1 : 0)
    return
  }
  const t = x.textContent
  if (!t.trim()) return
  hide(x, '_ran', true)
  if (mod) {
    op('J1', idOf(x), t)
    return
  }
  const old = running
  running = x
  try {
    ;(0, eval)(t)
  } catch (e) {
    if (e && e.message === 'interrupted') throw e
    report(e)
  } finally {
    running = old
  }
}
const idOf = x => {
  flush()
  return x._n
}
const sheetLink = x => {
  if (
    /\bstylesheet\b/i.test(attr(x, 'rel') || '') &&
    attr(x, 'href') &&
    x._href !== attr(x, 'href') + attr(x, 'media')
  ) {
    hide(x, '_href', attr(x, 'href') + attr(x, 'media'))
    op('L', idOf(x), resolve(attr(x, 'href')), attr(x, 'media') || '')
    fakeLoad(x)
  } else if (/preload|prefetch/.test(attr(x, 'rel') || '')) fakeLoad(x)
}

// ---- transfer to Blood

let next = 0
const assign = n => {
  n._n = next++
  N[n._n] = n
  if (n.nodeType === 1) op('E', n._n, n.localName)
  else op('T', n._n, n._p && n._p.localName === 'script' ? '' : n._t)
  n._d |= 3
  if (!n._q) {
    n._q = true
    dirty.push(n)
  }
}
function flush() {
  for (let i = 0; i < dirty.length; i++) {
    const n = dirty[i]
    if (!n._live || !n._q) continue
    n._q = false
    if (n === document || n.nodeType === 8) {
      n._d = 0
      continue
    }
    if (n._n < 0) {
      assign(n)
      n._q = false
    }
    const d = n._d
    n._d = 0
    if (n.nodeType === 3) {
      if (d & 4) op('T', n._n, n._t)
      continue
    }
    if (d & 1) {
      attr(n, 'style')
      const a = []
      for (const [k, v] of n._a)
        if (
          !(k === 'value' && n._v !== undefined) &&
          !(k === 'checked' && n._c !== undefined) &&
          !(k === 'selected' && n._c !== undefined) &&
          !k.startsWith('on')
        )
          a.push(k, v)
      if (n._v !== undefined) a.push('value', n._v)
      if (n._c) a.push(n.localName === 'option' ? 'selected' : 'checked', '')
      op('A', n._n, ...a)
    }
    if (d & 2) {
      const k = []
      if (n._k && n.localName !== 'noscript' && n.localName !== 'script')
        for (const x of n._k)
          if (x.nodeType !== 8) {
            if (x._n < 0) assign(x)
            k.push(x._n)
          }
      op('K', n._n, k.join(','))
    }
    if (n.localName === 'style' && d & 10)
      op(
        'V',
        n._n,
        media(attr(n, 'media') || 'all')
          ? n.textContent + (n._sh ? n._sh.rules.map(r => r.cssText).join('\n') : '')
          : '',
      )
    if (n.localName === 'title' && d & 2) op('Y', document.title)
  }
  dirty = []
}
const finish = () => {
  if (unhandled.size) {
    const v = [...unhandled]
    unhandled.clear()
    for (const [p, r] of v) {
      const e = new PromiseRejectionEvent('unhandledrejection', { cancelable: true, promise: p, reason: r })
      if (fire(window, e)) {
        say(2, ['Uncaught promise error:', r])
        if (tap) tap.fail(r, true)
      }
    }
  }
  flush()
  if (stored) {
    stored = false
    op('D', JSON.stringify([[...local], [...session]]))
  }
  if (prevented) {
    prevented = false
    op('P')
  }
  if (wantRects) op('R')
  op('Q', nextWake())
  const s = out.join(RS)
  out = []
  return s
}
const buildFrom = s => {
  const v = s.split(RS)
  N.length = 0
  for (let i = 0; i < v.length; i++) {
    const f = v[i].split(US),
      p = +f[0]
    let n
    if (f[1]) {
      const par = p >= 0 ? N[p] : null
      n = make(
        f[1],
        (par && par._ns === SVGNS && par.localName !== 'foreignobject') || f[1] === 'svg' ? SVGNS : undefined,
      )
      for (let k = 2; k + 1 < f.length; k += 2) n._a.set(f[k], f[k + 1])
    } else n = new Text(f[2])
    n._n = i
    N.push(n)
    if (p >= 0) {
      const par = N[p],
        t = par.localName === 'template' ? par.content : par,
        k = t.childNodes
      n._p = t
      n._i = k.length
      k.push(n)
    }
  }
  next = v.length
  html = N[0]
  head = N[1]
  body = N[2]
  html._p = document
  document.childNodes.push(html)
  for (const x of N)
    if (x.localName === 'noscript' && x._k && x._k.length) {
      const t = new Text(inner(x))
      for (const k of x._k) k._p = null
      hide(x, '_k', new NodeList())
      t._p = x
      x._k.push(t)
      t._n = 0x7fffffff
    }
  const st = [html]
  while (st.length) {
    const x = st.pop()
    x._live = true
    if (x._a) {
      const id = x._a.get('id')
      if (id) idAdd(x, id)
      if (x.localName === 'link' && attr(x, 'href')) hide(x, '_href', attr(x, 'href') + attr(x, 'media'))
    }
    if (x._k) for (let i = x._k.length - 1; i >= 0; i--) st.push(x._k[i])
  }
}
const KEYS = {
  'Enter': 13,
  'Escape': 27,
  'Tab': 9,
  'Backspace': 8,
  'Delete': 46,
  'ArrowLeft': 37,
  'ArrowUp': 38,
  'ArrowRight': 39,
  'ArrowDown': 40,
  ' ': 32,
  'Home': 36,
  'End': 35,
  'PageUp': 33,
  'PageDown': 34,
  'Shift': 16,
  'Control': 17,
  'Alt': 18,
}
const mouse = (type, t, f, o = {}) => {
  const m = +f[6] || 0,
    x = +f[2],
    y = +f[3]
  const r = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    clientX: x,
    clientY: y,
    x,
    y,
    pageX: x,
    pageY: y + scrollY_,
    screenX: x,
    screenY: y,
    button: +f[4] || 0,
    buttons: /down/.test(type) || f[5] === '1' ? 1 : 0,
    which: 1,
    detail: 1,
    ctrlKey: !!(m & 1),
    shiftKey: !!(m & 2),
    altKey: !!(m & 4),
    ...o,
  }
  const b = t._r ? t._r() : [0, 0]
  r.offsetX = x - b[0]
  r.offsetY = y - b[1]
  const e = new (/^pointer/.test(type) ? PointerEvent : MouseEvent)(type, r)
  e.isTrusted = true
  return e
}
const el = i => {
  let n = N[+i]
  while (n && n.nodeType !== 1) n = n._p
  return n && n._live ? n : null
}
const hover = (t, f) => {
  if (t === hovered) return
  const o = hovered && hovered._live ? hovered : null
  hovered = t
  version++
  const up = e => {
      const r = []
      while (e && e.nodeType === 1) {
        r.push(e)
        e = e._p
      }
      return r
    },
    a = up(o),
    b = up(t)
  if (o) {
    fire(o, mouse('pointerout', o, f, { relatedTarget: t }))
    fire(o, mouse('mouseout', o, f, { relatedTarget: t }))
    for (const x of a)
      if (!b.includes(x)) {
        fire(x, mouse('pointerleave', x, f, { bubbles: false, relatedTarget: t }))
        fire(x, mouse('mouseleave', x, f, { bubbles: false, relatedTarget: t }))
      }
  }
  if (t) {
    fire(t, mouse('pointerover', t, f, { relatedTarget: o }))
    fire(t, mouse('mouseover', t, f, { relatedTarget: o }))
    for (const x of b.reverse())
      if (!a.includes(x)) {
        fire(x, mouse('pointerenter', x, f, { bubbles: false, relatedTarget: o }))
        fire(x, mouse('mouseenter', x, f, { bubbles: false, relatedTarget: o }))
      }
  }
}
const OPS = {
  init(a, b) {
    now0 = __now()
    date0 = Date.now()
    const f = b.split(US)
    here = new URL(f[0])
    vw = +f[1]
    vh = +f[2]
    document._quirk = f[3] === '1'
    referrer = f[4] || ''
    window.origin = here.origin
    if (f[5])
      try {
        const [l, s] = JSON.parse(f[5])
        for (const [k, v] of l) local.set(k, v)
        for (const [k, v] of s) session.set(k, v)
      } catch (e) {}
    buildFrom(a)
    hide(document, 'readyState', 'loading')
  },
  begin(a) {
    running = N[+a] || null
    if (running) hide(running, '_ran', true)
  },
  end(a, b) {
    const x = running
    running = null
    if (b) say(2, [b])
    if (x && attr(x, 'src')) fire(x, new Event('load'))
  },
  fail(a) {
    const x = N[+a]
    if (x) fire(x, new Event('error'))
  },
  ready() {
    document.readyState = 'interactive'
    fire(document, new Event('readystatechange'))
    fire(document, new Event('DOMContentLoaded', { bubbles: true }))
  },
  load() {
    document.readyState = 'complete'
    fire(document, new Event('readystatechange'))
    fire(window, new Event('load'))
    fire(window, new PageTransitionEvent('pageshow'))
  },
  tick() {
    tick()
  },
  transition(a) {
    const t = el(a)
    if (t) fire(t, new TransitionEvent('transitionend', { bubbles: true, propertyName: 'transform' }))
  },
  layout(a) {
    known = +a
    laid = version
    look()
    if (!blind.size) return
    const b = [...blind]
    blind.clear()
    if (Date.now() - blindAt > 3000) blindN = 0
    if (blindN < 3 && b.some(e => e._live && e._n >= 0 && e._n < known && rect(e._n, 2) > 0)) {
      blindN++
      blindAt = Date.now()
      fire(window, new Event('resize'))
      fire(document, new Event('scroll', { bubbles: true }))
    }
  },
  rolled(a, b) {
    const e = N[+a]
    if (e && e._live) {
      hide(e, '_sy', +b)
      fire(e, new Event('scroll'))
    }
  },
  scroll(a) {
    scrollY_ = +a
    fire(document, new Event('scroll', { bubbles: true }))
    fire(window, new Event('scroll'))
    look()
  },
  size(a) {
    const f = a.split(US)
    vw = +f[0]
    vh = +f[1]
    fire(window, new Event('resize'))
    for (const m of queries) {
      const n = m.matches
      if (n !== m._was) {
        m._was = n
        const e = new Event('change')
        e.matches = n
        e.media = m.media
        fire(m, e)
        if (m.onchange) safe(m.onchange, m, e)
      }
    }
  },
  shown(a) {
    hiddenTab = a === '0'
    fire(document, new Event('visibilitychange', { bubbles: true }))
  },
  reply(a, b) {
    const f = a.split(US),
      d = nets.get(+f[0])
    if (!d) return
    nets.delete(+f[0])
    safe(d, null, { status: +f[1], url: f[2], type: f[3], error: f[4], body: b })
  },
  say(a, b) {
    say(+a, [b])
  },
  mouse(a) {
    // kind, node, x, y, button, -, modifiers
    const f = a.split(US),
      type = f[0],
      t = el(f[1]) || body
    if (type === 'move') {
      hover(t, f)
      fire(t, mouse('pointermove', t, f))
      fire(t, mouse('mousemove', t, f))
      return
    }
    if (type === 'wheelup' || type === 'wheeldown') {
      const e = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        clientX: +f[2],
        clientY: +f[3],
        deltaY: type === 'wheelup' ? -90 : 90,
      })
      e.isTrusted = true
      if (!fire(t, e)) prevented = true
      return
    }
    if (type === 'dblclick') {
      fire(t, mouse('dblclick', t, f, { detail: 2 }))
      return
    }
    if (type === 'down') {
      hover(t, f)
      fire(t, mouse('pointerdown', t, f))
      if (!fire(t, mouse('mousedown', t, f))) return
      let x = t
      while (x && x.nodeType === 1 && x.tabIndex < 0) x = x._p
      if (x && x.nodeType === 1) {
        if (x !== focused) {
          const o = focused
          if (o) blurIt(o, x)
          focused = x
          fire(x, new FocusEvent('focus', { relatedTarget: o }))
          fire(x, new FocusEvent('focusin', { bubbles: true, relatedTarget: o }))
        }
      } else if (focused) blurIt(focused, null)
      return
    }
    if (type === 'up') {
      fire(t, mouse('pointerup', t, f))
      fire(t, mouse('mouseup', t, f))
      return
    }
    if (type === 'click') {
      const l = t.closest('label')
      if (!fire(t, mouse('click', t, f))) prevented = true
      else if (l && l.control && l.control !== t && !l.control.contains(t)) {
        if (!fire(l.control, mouse('click', l.control, f))) prevented = true
      }
      return
    }
    if (!fire(t, mouse(type, t, f))) prevented = true
  },
  key(a) {
    const f = a.split(US),
      t = focused || body,
      m = +f[2] || 0,
      k = f[1],
      c = KEYS[k] || (k.length === 1 ? k.toUpperCase().charCodeAt(0) : 0),
      o = {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        key: k,
        code:
          k.length === 1
            ? /[a-z]/i.test(k)
              ? 'Key' + k.toUpperCase()
              : /\d/.test(k)
                ? 'Digit' + k
                : k === ' '
                  ? 'Space'
                  : ''
            : k,
        keyCode: c,
        which: c,
        ctrlKey: !!(m & 1),
        shiftKey: !!(m & 2),
        altKey: !!(m & 4),
      }
    const e = new KeyboardEvent(f[0], o)
    if (!fire(t, e)) prevented = true
    else if (f[0] === 'keydown' && (k.length === 1 || k === 'Enter') && !o.ctrlKey) {
      const cc = k === 'Enter' ? 13 : k.charCodeAt(0)
      if (!fire(t, new KeyboardEvent('keypress', { ...o, charCode: cc, keyCode: cc, which: cc }))) prevented = true
    }
  },
  input(a, b) {
    const t = N[+a]
    if (!t) return
    if (focused !== t) focused = t
    hide(t, '_v', b)
    fire(t, new InputEvent('input', { bubbles: true, data: b.slice(-1) }))
  },
  change(a, b) {
    const t = N[+a]
    if (!t) return
    if (b === '+' || b === '-') {
      if (b === '+' && t.type === 'radio') soleRadio(t)
      hide(t, '_c', b === '+')
      version++
      fire(t, new Event('input', { bubbles: true }))
    } else if (b !== '') {
      t.selectedIndex = +b
      fire(t, new Event('input', { bubbles: true }))
    }
    fire(t, new Event('change', { bubbles: true }))
  },
  focus(a) {
    const t = +a >= 0 ? N[+a] : null
    if (t === focused) return
    const o = focused
    if (o) blurIt(o, t)
    if (t && t._live) {
      focused = t
      fire(t, new FocusEvent('focus', { relatedTarget: o }))
      fire(t, new FocusEvent('focusin', { bubbles: true, relatedTarget: o }))
    }
  },
  submit(a, b) {
    const t = N[+a]
    if (
      t &&
      !fire(t, new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: b ? N[+b] || null : null }))
    )
      prevented = true
  },
  url(a) {
    const old = here.href
    here = new URL(a)
    if (old !== a) {
      fire(window, new PopStateEvent('popstate', { state }))
      fire(window, new HashChangeEvent('hashchange', { oldURL: old, newURL: a }))
    }
  },
  run(a) {
    ;(0, eval)(a)
  },
  // Remote inspection; only the browser process sends these (docs in src/cdp.blood)
  cdpon(a) {
    if (!tap) {
      tap = kit.inspect()(
        {
          window,
          N,
          op,
          fire,
          asUser,
          flush,
          say,
          rewrite,
          reveal,
          rects: () => {
            wantRects = true
          },
        },
        kit,
      )
      tap.on(+a)
    }
  },
  world(a) {
    if (tap) tap.world(+a)
  },
  bind(a, b) {
    if (tap) tap.bind(a, b ? +b : 0)
  },
  early(a, b) {
    if (tap) tap.early(+a, b)
  },
  cdp(a, b) {
    if (tap) tap.call(a, b)
  },
  eval(a) {
    let r
    try {
      r = (0, eval)(a)
    } catch (e) {
      say(2, [e])
      return
    }
    window.$_ = r
    op('C', 4, show(r, 1).slice(0, 2000))
  },
}
const USER = new Set(['mouse', 'key', 'input', 'change', 'submit'])
hide(window, '__crimson', (o, a, b) => {
  if (USER.has(o) && !a.startsWith('move') && !a.startsWith('wheel')) asUser(() => safe(OPS[o], null, a, b))
  else safe(OPS[o], null, a, b)
  drain()
  return finish()
})
