// ---- events

class Event {
  constructor(type, o = {}) {
    this.type = String(type)
    this.bubbles = !!o.bubbles
    this.cancelable = !!o.cancelable
    this.composed = !!o.composed
    this.target = this.currentTarget = this.srcElement = null
    this.eventPhase = 0
    this.timeStamp = __now() - now0
    this.isTrusted = false
    this._p = false
    this._s = 0
  }
  get defaultPrevented() {
    return this._p
  }
  get returnValue() {
    return !this._p
  }
  set returnValue(v) {
    if (!v) this.preventDefault()
  }
  get cancelBubble() {
    return this._s > 0
  }
  set cancelBubble(v) {
    if (v) this.stopPropagation()
  }
  preventDefault() {
    if (this.cancelable) this._p = true
  }
  stopPropagation() {
    if (!this._s) this._s = 1
  }
  stopImmediatePropagation() {
    this._s = 2
  }
  composedPath() {
    return this._path ? this._path.slice() : []
  }
  initEvent(t, b, c) {
    this.type = t
    this.bubbles = !!b
    this.cancelable = !!c
  }
}
Object.assign(Event, { NONE: 0, CAPTURING_PHASE: 1, AT_TARGET: 2, BUBBLING_PHASE: 3 })
const evClass = (name, base, fields) => {
  const C = {
    [name]: class extends base {
      constructor(t, o = {}) {
        super(t, o)
        for (const k in fields) this[k] = o[k] !== undefined ? o[k] : fields[k]
      }
    },
  }[name]
  return (window[name] = C)
}
window.Event = Event
const CustomEvent = evClass('CustomEvent', Event, { detail: null })
CustomEvent.prototype.initCustomEvent = function (t, b, c, d) {
  this.initEvent(t, b, c)
  this.detail = d
}
const UIEvent = evClass('UIEvent', Event, { view: null, detail: 0, which: 0 })
const mods = { ctrlKey: false, shiftKey: false, altKey: false, metaKey: false }
const MouseEvent = evClass('MouseEvent', UIEvent, {
  ...mods,
  clientX: 0,
  clientY: 0,
  pageX: 0,
  pageY: 0,
  screenX: 0,
  screenY: 0,
  offsetX: 0,
  offsetY: 0,
  x: 0,
  y: 0,
  movementX: 0,
  movementY: 0,
  button: 0,
  buttons: 0,
  relatedTarget: null,
})
for (const k of Object.keys(mods))
  MouseEvent.prototype.getModifierState = function (m) {
    return !!this[m.toLowerCase() + 'Key']
  }
const PointerEvent = evClass('PointerEvent', MouseEvent, {
  pointerId: 1,
  pointerType: 'mouse',
  isPrimary: true,
  width: 1,
  height: 1,
  pressure: 0,
})
evClass('WheelEvent', MouseEvent, { deltaX: 0, deltaY: 0, deltaMode: 0 })
const KeyboardEvent = evClass('KeyboardEvent', UIEvent, {
  ...mods,
  key: '',
  code: '',
  keyCode: 0,
  charCode: 0,
  location: 0,
  repeat: false,
  isComposing: false,
})
const FocusEvent = evClass('FocusEvent', UIEvent, { relatedTarget: null })
const InputEvent = evClass('InputEvent', UIEvent, { data: null, inputType: 'insertText', isComposing: false })
const ErrorEvent = evClass('ErrorEvent', Event, { message: '', error: null, filename: '', lineno: 0, colno: 0 })
evClass('SubmitEvent', Event, { submitter: null })
evClass('MessageEvent', Event, { data: null, origin: '', source: null, ports: [] })
evClass('ProgressEvent', Event, { lengthComputable: false, loaded: 0, total: 0 })
evClass('PopStateEvent', Event, { state: null })
evClass('HashChangeEvent', Event, { oldURL: '', newURL: '' })
evClass('StorageEvent', Event, { key: null, oldValue: null, newValue: null, url: '' })
evClass('PageTransitionEvent', Event, { persisted: false })
evClass('TransitionEvent', Event, { propertyName: '', elapsedTime: 0 })
evClass('AnimationEvent', Event, { animationName: '', elapsedTime: 0 })
evClass('TouchEvent', UIEvent, { touches: [], targetTouches: [], changedTouches: [] })
evClass('PromiseRejectionEvent', Event, { promise: null, reason: null })
evClass('BeforeUnloadEvent', Event, {})
evClass('ClipboardEvent', Event, { clipboardData: null })
evClass('DragEvent', MouseEvent, { dataTransfer: null })

class EventTarget {
  addEventListener(type, f, o) {
    // A listener that can stop scrolling: only on these pages does the wheel wait for the script's answer (those at window level are passive, as in Chrome)
    if (
      (type === 'wheel' || type === 'mousewheel') &&
      f &&
      !(o && o.passive) &&
      ((o && o.passive === false) || (this instanceof Element && this !== body))
    )
      op('WH')
    const t = this || window
    if (!f) return
    const c = typeof o === 'boolean' ? o : !!(o && o.capture)
    if (o && o.signal) {
      if (o.signal.aborted) return
      o.signal.addEventListener('abort', () => t.removeEventListener(type, f, c))
    }
    if (!t._l) hide(t, '_l', new Map())
    let v = t._l.get(type)
    if (!v) t._l.set(type, (v = []))
    if (!v.some(x => x.f === f && x.c === c)) v.push({ f, c, once: !!(o && o.once), dead: false })
  }
  removeEventListener(type, f, o) {
    const t = this || window,
      v = t._l && t._l.get(type)
    if (!v) return
    const c = typeof o === 'boolean' ? o : !!(o && o.capture),
      i = v.findIndex(x => x.f === f && x.c === c)
    if (i >= 0) {
      v[i].dead = true
      t._l.set(
        type,
        v.filter((_, k) => k !== i),
      )
    }
  }
  dispatchEvent(e) {
    return fire(this || window, e)
  }
}
window.EventTarget = EventTarget
const inline = (t, type) => {
  const p = t._on && t._on[type]
  if (p) return p
  if (!t._a) return null
  const src = t._a.get('on' + type)
  if (src === undefined) return null
  if (!t._oc) hide(t, '_oc', {})
  const c = t._oc[type]
  if (c && c.src === src) return c.f
  let f = null
  try {
    f = new Function('event', 'with(document){with(this){' + src + '\n}}')
  } catch (e) {
    report(e)
  }
  t._oc[type] = { src, f }
  return f
}
const callOn = (t, e, phase) => {
  e.currentTarget = t
  e.eventPhase = phase
  if (phase !== 1 && !(t === window && e.type === 'error')) {
    const h = inline(t, e.type)
    if (h) {
      const r = safe(h, t, e)
      if (r === false) e.preventDefault()
    }
  }
  const v = t._l && t._l.get(e.type)
  if (!v || e._s > 1) return
  for (const x of v) {
    if (x.dead || (phase === 1 && !x.c) || (phase === 3 && x.c)) continue
    if (x.once) t.removeEventListener(e.type, x.f, x.c)
    if (typeof x.f === 'function') safe(x.f, t, e)
    else if (x.f && x.f.handleEvent) safe(x.f.handleEvent, x.f, e)
    if (e._s > 1) return
  }
}
function fire(t, e) {
  e.target = e.srcElement = t
  e._s = 0
  const path = [t]
  if (t instanceof Node) {
    let p = t
    while ((p = p.parentNode || p._host)) path.push(p)
    if (path[path.length - 1] === document && e.type !== 'load') path.push(window)
  }
  hide(e, '_path', path)
  for (let i = path.length - 1; i > 0 && !e._s; i--) callOn(path[i], e, 1)
  if (!e._s) callOn(t, e, 2)
  if (e.bubbles) for (let i = 1; i < path.length && !e._s; i++) callOn(path[i], e, 3)
  e.currentTarget = null
  e.eventPhase = 0
  return !e._p
}
const ONS =
  'click dblclick mousedown mouseup mousemove mouseover mouseout mouseenter mouseleave keydown keyup keypress focus blur change input submit reset load error scroll resize wheel touchstart touchend touchmove contextmenu pointerdown pointerup pointermove select beforeunload unload hashchange popstate message storage pageshow pagehide readystatechange transitionend animationend abort loadend loadstart progress timeout play pause ended canplay DOMContentLoaded'.split(
    ' ',
  )
const handlers = C => {
  for (const n of ONS)
    Object.defineProperty(C, 'on' + n, {
      configurable: true,
      enumerable: true,
      get() {
        const t = this || window
        return inline(t, n) || null
      },
      set(f) {
        const t = this || window
        if (!t._on) hide(t, '_on', {})
        t._on[n] = typeof f === 'function' ? f : null
      },
    })
}
