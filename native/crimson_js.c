/* Crimson <-> QuickJS bridge. Takes and gives only text and an array of floats.
   The engine code in this file runs only in the sandbox process (crimson_box.c). */
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <stdio.h>
#include <unistd.h>
#include <sys/syscall.h>
#include "quickjs.h"
#include "crimson_js.h"

/* Number of layout values per node (same as dom/core.js and page.blood) */
#define STRIDE 24
#pragma clang diagnostic ignored "-Wc23-extensions"
/* The DOM layer: one script, `(window=>{` ... `})(globalThis)`, joined from native/dom at build time */
static const char dom_js[] = {
    '(', 'w', 'i', 'n', 'd', 'o', 'w', '=', '>', '{', '\n',
#embed "dom/core.js"
    ,
#embed "dom/events.js"
    ,
#embed "dom/tree.js"
    ,
#embed "dom/selectors.js"
    ,
#embed "dom/elements.js"
    ,
#embed "dom/html.js"
    ,
#embed "dom/document.js"
    ,
#embed "dom/timers.js"
    ,
#embed "dom/network.js"
    ,
#embed "dom/transfer.js"
    ,
#embed "dom/xpath.js"
    ,
#embed "dom/window.js"
    ,
#embed "dom/bridge.js"
    ,
    '}', ')', '(', 'g', 'l', 'o', 'b', 'a', 'l', 'T', 'h', 'i', 's', ')', 0
};
static const char inspect_js[] = {
#embed "inspect.js"
    , 0
};
#define WORLDS 65

typedef struct Source { char *name; char *text; size_t len; uint8_t *code; size_t code_n; struct Source *next; } Source;
struct Je {
    JSRuntime *rt; JSContext *ctx;
    JSContext *worlds[WORLDS]; int worlds_n;   /* [0] is the page itself; the rest are isolated worlds of automation clients */
    char *out; size_t len, cap;
    double deadline;
    float *rects; size_t rects_n;
    Source *mods;
    int killed;
};
typedef Je Dj;

static double now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }

/* The CRIMSON_PROF environment variable: writes the script stack to stderr every 5 ms (for development) */
static int prof;
static double prof_at;
static void sample(Dj *d) {
    double t = now_ms();
    if (t - prof_at < 5 || !d->ctx) return;
    prof_at = t; prof = 0;
    JSValue g = JS_GetGlobalObject(d->ctx), c = JS_GetPropertyStr(d->ctx, g, "Error"), e = JS_CallConstructor(d->ctx, c, 0, NULL), s = JS_GetPropertyStr(d->ctx, e, "stack");
    const char *m = JS_ToCString(d->ctx, s);
    if (m) { fprintf(stderr, "PROF\n%s", m); JS_FreeCString(d->ctx, m); }
    JS_FreeValue(d->ctx, s); JS_FreeValue(d->ctx, e); JS_FreeValue(d->ctx, c); JS_FreeValue(d->ctx, g);
    prof = 1;
}
static int on_interrupt(JSRuntime *rt, void *p) { Dj *d = p; if (prof) sample(d); if (d->deadline > 0 && now_ms() > d->deadline) { d->killed = 1; return 1; } return 0; }

/* Compiler process: an empty module stands in for an imported one, the running engine makes the links */
static int prep_none(JSContext *c, JSModuleDef *m) { return 0; }
static JSModuleDef *prep_mod(JSContext *c, const char *name, void *p) { return JS_NewCModule(c, name, prep_none); }
static char *prep_name(JSContext *c, const char *base, const char *name, void *p) { return js_strdup(c, name); }
/* s[n] must be 0. NULL for a script that can't be compiled: the engine reports the error itself */
uint8_t *je_compile(Je *d, const char *s, size_t n, const char *f, int kind, size_t *len) {
    JS_UpdateStackTop(d->rt); JS_SetInterruptHandler(d->rt, NULL, NULL);
    JS_SetGCThreshold(d->rt, (size_t)-1); JS_SetModuleLoaderFunc(d->rt, prep_name, prep_mod, NULL);
    JSValue v = JS_Eval(d->ctx, s, n, f, (kind ? JS_EVAL_TYPE_MODULE : JS_EVAL_TYPE_GLOBAL) | JS_EVAL_FLAG_COMPILE_ONLY);
    return JS_IsException(v) ? NULL : JS_WriteObject(d->ctx, len, v, JS_WRITE_OBJ_BYTECODE);
}
/* A script or module ready to run: read if precompiled, otherwise compiled */
static JSValue compile(JSContext *c, const char *s, size_t n, const char *f, int kind, const uint8_t *code, size_t code_n) {
    if (code_n) {
        JSValue v = JS_ReadObject(c, code, code_n, JS_READ_OBJ_BYTECODE);
        if (!JS_IsException(v)) {
            if (kind && JS_ResolveModule(c, v) < 0) { JS_FreeValue(c, v); return JS_EXCEPTION; }
            return v;
        }
        JS_FreeValue(c, JS_GetException(c));
    }
    return JS_Eval(c, s, n, f, (kind ? JS_EVAL_TYPE_MODULE : JS_EVAL_TYPE_GLOBAL) | JS_EVAL_FLAG_COMPILE_ONLY);
}

static void put(Dj *d, const char *s, size_t n) {
    if (d->len + n + 1 > d->cap) {
        size_t c = (d->len + n + 1) * 2; char *q = realloc(d->out, c);
        if (!q) return;
        d->out = q; d->cap = c;
    }
    memcpy(d->out + d->len, s, n); d->len += n; d->out[d->len] = 0;
}

static void put_error(Dj *d, JSContext *c) {
    JSValue e = JS_GetException(c);
    if (d->killed) { const char *m = "The script ran out of time"; put(d, m, strlen(m)); JS_FreeValue(c, e); return; }
    size_t n; const char *s = JS_ToCStringLen(c, &n, e);
    if (s) { put(d, s, n); JS_FreeCString(c, s); } else JS_FreeValue(c, JS_GetException(c));
    if (JS_IsObject(e)) {
        JSValue st = JS_GetPropertyStr(c, e, "stack");
        if (JS_IsString(st)) { s = JS_ToCStringLen(c, &n, st); if (s) { put(d, "\n", 1); put(d, s, n > 600 ? 600 : n); JS_FreeCString(c, s); } }
        JS_FreeValue(c, st);
    }
    JS_FreeValue(c, e);
}

/* for performance.now */
/* the glibc wrapper makes calls the sandbox forbids: ask the kernel directly */
static long entropy(void *p, size_t n) { return syscall(SYS_getrandom, p, n, 0); }
static JSValue js_bytes(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    size_t len = 0; uint8_t *b = n > 0 ? JS_GetArrayBuffer(c, &len, a[0]) : NULL; uint32_t at = 0, k = 0;
    if (!b || n < 3 || JS_ToUint32(c, &at, a[1]) || JS_ToUint32(c, &k, a[2]) || at > len || k > len - at) return JS_ThrowRangeError(c, "invalid buffer");
    for (uint32_t i = 0; i < k;) { ssize_t r = entropy(b + at + i, k - i); if (r <= 0) return JS_ThrowInternalError(c, "no randomness"); i += r; }
    return JS_UNDEFINED;
}
static JSValue js_now(JSContext *c, JSValueConst t, int n, JSValueConst *a) { return JS_NewFloat64(c, now_ms()); }
/* A node's layout value: rect(node, field) */
static JSValue js_rect(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    Dj *d = JS_GetContextOpaque(c); uint32_t i = 0, k = 0;
    if (n < 2 || JS_ToUint32(c, &i, a[0]) || JS_ToUint32(c, &k, a[1])) return JS_EXCEPTION;
    size_t at = (size_t)i * STRIDE + k;
    return JS_NewFloat64(c, k < STRIDE && at < d->rects_n ? d->rects[at] : 0);
}
/* Small jobs the DOM layer calls most often. Field names are the same as there: _p parent, _k children, _i index, _a attributes */
static JSAtom A_p, A_k, A_i, A_a;
/* hide(o, k, v): a hidden (non-enumerable) field */
static JSValue js_hide(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    if (n < 3) return JS_ThrowTypeError(c, "hide");
    JSAtom k = JS_ValueToAtom(c, a[1]); if (k == JS_ATOM_NULL) return JS_EXCEPTION;
    int r = JS_DefinePropertyValue(c, a[0], k, JS_DupValue(c, a[2]), JS_PROP_CONFIGURABLE | JS_PROP_WRITABLE | JS_PROP_THROW);
    JS_FreeAtom(c, k); return r < 0 ? JS_EXCEPTION : JS_UNDEFINED;
}
static int walk(JSContext *c, JSValueConst k, JSValueConst out, uint32_t *at, int deep) {
    int64_t m; if (deep > 5000) { JS_ThrowRangeError(c, "tree too deep"); return -1; }
    if (JS_GetLength(c, k, &m) < 0) return -1;
    for (int64_t i = 0; i < m; i++) {
        JSValue e = JS_GetPropertyUint32(c, k, (uint32_t)i); if (JS_IsException(e)) return -1;
        JSValue x = JS_GetProperty(c, e, A_a); int el = JS_IsObject(x); JS_FreeValue(c, x); int r = 0;
        if (el) {
            JSValue q = JS_GetProperty(c, e, A_k);
            r = JS_DefinePropertyValueUint32(c, out, (*at)++, JS_DupValue(c, e), JS_PROP_C_W_E) < 0 ? -1 : JS_IsObject(q) ? walk(c, q, out, at, deep + 1) : 0;
            JS_FreeValue(c, q);
        }
        JS_FreeValue(c, e); if (r < 0) return -1;
    }
    return 0;
}
/* below(children, result): the elements below are appended to the result in document order */
static JSValue js_below(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    uint32_t at = 0; if (n < 2) return JS_ThrowTypeError(c, "below");
    return walk(c, a[0], a[1], &at, 0) < 0 ? JS_EXCEPTION : JS_UNDEFINED;
}
static JSValue up(JSContext *c, JSValue x) { JSValue p = JS_GetProperty(c, x, A_p); JS_FreeValue(c, x); return p; }
static int same(JSValueConst a, JSValueConst b) { return JS_VALUE_GET_TAG(a) == JS_TAG_OBJECT && JS_VALUE_GET_TAG(b) == JS_TAG_OBJECT && JS_VALUE_GET_PTR(a) == JS_VALUE_GET_PTR(b); }
static int depth(JSContext *c, JSValueConst e) { int d = 0; JSValue p = up(c, JS_DupValue(c, e)); while (JS_IsObject(p)) { d++; p = up(c, p); } JS_FreeValue(c, p); return d; }
/* Index in its parent; if stale it is found and written */
static int64_t place(JSContext *c, JSValueConst e) {
    JSValue p = JS_GetProperty(c, e, A_p), k = JS_GetProperty(c, p, A_k), i = JS_GetProperty(c, e, A_i); int64_t at = -1, m = 0; int32_t was = -1;
    JS_ToInt32(c, &was, i); JS_FreeValue(c, i); JS_FreeValue(c, p);
    if (JS_IsObject(k) && JS_GetLength(c, k, &m) == 0) {
        for (int64_t q = -1; q < m; q++) {
            int64_t j = q < 0 ? was : q; if (j < 0 || j >= m) continue;
            JSValue x = JS_GetPropertyUint32(c, k, (uint32_t)j); int ok = same(x, e); JS_FreeValue(c, x);
            if (ok) { at = j; if (q >= 0) JS_SetProperty(c, e, A_i, JS_NewInt64(c, j)); break; }
        }
    }
    JS_FreeValue(c, k); return at;
}
/* order(a, b): document order; negative if a comes first */
static JSValue js_order(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    if (n < 2 || !JS_IsObject(a[0]) || !JS_IsObject(a[1])) return JS_ThrowTypeError(c, "order");
    if (same(a[0], a[1])) return JS_NewInt32(c, 0);
    int i = depth(c, a[0]), j = depth(c, a[1]), d = i - j;
    JSValue x = JS_DupValue(c, a[0]), y = JS_DupValue(c, a[1]);
    for (; i > j; i--) x = up(c, x);
    for (; j > i; j--) y = up(c, y);
    int64_t r = d;
    if (!same(x, y)) for (;;) {
        JSValue p = JS_GetProperty(c, x, A_p), q = JS_GetProperty(c, y, A_p);
        int end = !JS_IsObject(p) || !JS_IsObject(q), one = same(p, q);
        if (one || end) { JS_FreeValue(c, p); JS_FreeValue(c, q); r = one ? place(c, x) - place(c, y) : 0; break; }
        JS_FreeValue(c, x); JS_FreeValue(c, y); x = p; y = q;
    }
    JS_FreeValue(c, x); JS_FreeValue(c, y); return JS_NewInt64(c, r);
}
/* inside(r, e): is e below r (not r itself) */
static JSValue js_inside(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    if (n < 2 || !JS_IsObject(a[1])) return JS_FALSE;
    JSValue p = up(c, JS_DupValue(c, a[1])); int hit = 0;
    while (JS_IsObject(p) && !(hit = same(p, a[0]))) p = up(c, p);
    JS_FreeValue(c, p); return JS_NewBool(c, hit);
}
static void add_module(Dj *d, const char *name, size_t nn, const char *text, size_t n, const uint8_t *code, size_t code_n) {
    Source *s = calloc(1, sizeof *s);
    if (!s) return;
    s->name = malloc(nn + 1); s->text = malloc(n + 1);
    if (!s->name || !s->text) { free(s->name); free(s->text); free(s); return; }
    memcpy(s->name, name, nn); s->name[nn] = 0; memcpy(s->text, text, n); s->text[n] = 0; s->len = n;
    if (code_n && (s->code = malloc(code_n))) { memcpy(s->code, code, code_n); s->code_n = code_n; }
    s->next = d->mods; d->mods = s;
}

/* The JS side resolves module names: __resolve(base, name) */
static char *mod_name(JSContext *c, const char *base, const char *name, void *p) {
    JSValue g = JS_GetGlobalObject(c), f = JS_GetPropertyStr(c, g, "__resolve"), a[2] = { JS_NewString(c, base), JS_NewString(c, name) };
    JSValue r = JS_Call(c, f, JS_UNDEFINED, 2, a); char *out = NULL;
    const char *s = JS_ToCString(c, r);
    if (s) { out = js_strdup(c, s); JS_FreeCString(c, s); }
    JS_FreeValue(c, r); JS_FreeValue(c, a[0]); JS_FreeValue(c, a[1]); JS_FreeValue(c, f); JS_FreeValue(c, g);
    return out;
}
static int mod_meta(JSContext *c, JSValue m, const char *name) {
    JSValue meta = JS_GetImportMeta(c, JS_VALUE_GET_PTR(m));
    if (JS_IsException(meta)) return -1;
    JS_DefinePropertyValueStr(c, meta, "url", JS_NewString(c, name), JS_PROP_C_W_E);
    JS_FreeValue(c, meta); return 0;
}
static JSModuleDef *mod_load(JSContext *c, const char *name, void *p) {
    Dj *d = p;
    for (Source *s = d->mods; s; s = s->next) if (!strcmp(s->name, name)) {
        JSValue f = compile(c, s->text, s->len, name, 1, s->code, s->code_n);
        if (JS_IsException(f)) return NULL;
        mod_meta(c, f, name);
        JSModuleDef *m = JS_VALUE_GET_PTR(f); JS_FreeValue(c, f); return m;
    }
    JS_ThrowReferenceError(c, "module not loaded: %s", name); return NULL;
}

static void drain(Dj *d);
/* Promise jobs run before an op's changes are collected, so their changes go out in the same answer */
static JSValue js_drain(JSContext *c, JSValueConst t, int n, JSValueConst *a) { drain(JS_GetRuntimeOpaque(JS_GetRuntime(c))); return JS_UNDEFINED; }
/* A new set of globals and built-ins in the same engine; its number, or -1 */
static JSValue js_world(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    Dj *d = JS_GetRuntimeOpaque(JS_GetRuntime(c));
    if (d->worlds_n >= WORLDS) return JS_NewInt32(c, -1);
    JSContext *w = JS_NewContext(d->rt);
    if (!w) return JS_ThrowOutOfMemory(c);
    JS_SetContextOpaque(w, d);
    d->worlds[d->worlds_n] = w;
    return JS_NewInt32(c, d->worlds_n++);
}
static JSContext *world_at(Dj *d, JSContext *c, JSValueConst v) { int32_t i; return JS_ToInt32(c, &i, v) || i < 0 || i >= d->worlds_n ? NULL : d->worlds[i]; }
static JSValue js_global(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    JSContext *w = world_at(JS_GetRuntimeOpaque(JS_GetRuntime(c)), c, a[0]);
    return w ? JS_GetGlobalObject(w) : JS_ThrowRangeError(c, "no such world");
}
/* run(world, source, name): the value of a script */
static JSValue js_run(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    JSContext *w = world_at(JS_GetRuntimeOpaque(JS_GetRuntime(c)), c, a[0]);
    if (!w) return JS_ThrowRangeError(c, "no such world");
    size_t len; const char *s = JS_ToCStringLen(c, &len, a[1]), *f = s ? JS_ToCString(c, a[2]) : NULL;
    JSValue r = f ? JS_Eval(w, s, len, f, JS_EVAL_TYPE_GLOBAL) : JS_EXCEPTION;
    if (f) JS_FreeCString(c, f);
    if (s) JS_FreeCString(c, s);
    return r;
}
/* The inspection script is read only when a client asks for it. It lives in a world of its own: a page that changes Array or JSON can't mislead it */
static JSValue js_inspect(JSContext *c, JSValueConst t, int n, JSValueConst *a) {
    Dj *d = JS_GetRuntimeOpaque(JS_GetRuntime(c));
    JSValue i = js_world(c, t, 0, NULL);
    if (JS_IsException(i)) return i;
    return JS_Eval(d->worlds[d->worlds_n - 1], inspect_js, sizeof inspect_js - 1, "crimson:inspect.js", JS_EVAL_TYPE_GLOBAL);
}

static void on_reject(JSContext *c, JSValueConst promise, JSValueConst reason, bool handled, void *p) {
    JSValue g = JS_GetGlobalObject(c), f = JS_GetPropertyStr(c, g, "__rejected");
    if (JS_IsFunction(c, f)) { JSValueConst a[3] = { promise, reason, JS_NewBool(c, handled) }; JS_FreeValue(c, JS_Call(c, f, JS_UNDEFINED, 3, a)); }
    JS_FreeValue(c, f); JS_FreeValue(c, g);
}

static void start(Dj *d, uint32_t ms) { JS_UpdateStackTop(d->rt); d->len = 0; d->killed = 0; d->deadline = ms ? now_ms() + ms : 0; put(d, "", 0); }

Je *je_new(void) {
    Dj *d = calloc(1, sizeof *d);
    if (!d) return 0;
    prof = getenv("CRIMSON_PROF") != NULL;
    d->rt = JS_NewRuntime();
    if (!d->rt) { free(d); return 0; }
    JS_SetMaxStackSize(d->rt, 1024 * 1024);
    JS_SetGCThreshold(d->rt, 4 * 1024 * 1024);
    JS_SetInterruptHandler(d->rt, on_interrupt, d);
    JS_SetModuleLoaderFunc(d->rt, mod_name, mod_load, d);
    d->ctx = JS_NewContext(d->rt);
    if (!d->ctx) { JS_FreeRuntime(d->rt); free(d); return 0; }
    JS_SetContextOpaque(d->ctx, d); JS_SetRuntimeOpaque(d->rt, d);
    d->worlds[0] = d->ctx; d->worlds_n = 1;
    JS_SetHostPromiseRejectionTracker(d->rt, on_reject, d);
    JSValue g = JS_GetGlobalObject(d->ctx);
    JS_SetPropertyStr(d->ctx, g, "__now", JS_NewCFunction(d->ctx, js_now, "now", 0));
    JS_SetPropertyStr(d->ctx, g, "__rect", JS_NewCFunction(d->ctx, js_rect, "rect", 2));
    JS_SetPropertyStr(d->ctx, g, "__random", JS_NewCFunction(d->ctx, js_bytes, "random", 3));
    A_p = JS_NewAtom(d->ctx, "_p"); A_k = JS_NewAtom(d->ctx, "_k"); A_i = JS_NewAtom(d->ctx, "_i"); A_a = JS_NewAtom(d->ctx, "_a");
    JSValue kit = JS_NewObject(d->ctx);
    JS_SetPropertyStr(d->ctx, kit, "hide", JS_NewCFunction(d->ctx, js_hide, "hide", 3));
    JS_SetPropertyStr(d->ctx, kit, "below", JS_NewCFunction(d->ctx, js_below, "below", 2));
    JS_SetPropertyStr(d->ctx, kit, "order", JS_NewCFunction(d->ctx, js_order, "order", 2));
    JS_SetPropertyStr(d->ctx, kit, "inside", JS_NewCFunction(d->ctx, js_inside, "inside", 2));
    JS_SetPropertyStr(d->ctx, kit, "drain", JS_NewCFunction(d->ctx, js_drain, "drain", 0));
    JS_SetPropertyStr(d->ctx, kit, "world", JS_NewCFunction(d->ctx, js_world, "world", 0));
    JS_SetPropertyStr(d->ctx, kit, "global", JS_NewCFunction(d->ctx, js_global, "global", 1));
    JS_SetPropertyStr(d->ctx, kit, "run", JS_NewCFunction(d->ctx, js_run, "run", 3));
    JS_SetPropertyStr(d->ctx, kit, "inspect", JS_NewCFunction(d->ctx, js_inspect, "inspect", 0));
    JS_SetPropertyStr(d->ctx, g, "__kit", kit);
    JS_FreeValue(d->ctx, g);
    double t0 = now_ms();
    JSValue v = compile(d->ctx, dom_js, sizeof dom_js - 1, "crimson:dom.js", 0, NULL, 0);
    if (!JS_IsException(v)) v = JS_EvalFunction(d->ctx, v);
    if (prof) fprintf(stderr, "SCRIPT dom.js %.1f\n", now_ms() - t0);
    start(d, 0);
    if (JS_IsException(v)) put_error(d, d->ctx);
    JS_FreeValue(d->ctx, v);
    return d;
}
/* In the forked process: limits and randomness belong to each page */
void je_wake(Je *d, uint64_t mem_limit) {
    uint64_t seed = 0; if (entropy(&seed, sizeof seed) != sizeof seed) abort();
    JS_UpdateStackTop(d->rt); JS_SetMemoryLimit(d->rt, mem_limit); JS_SeedRandom(d->ctx, seed);
}
const char *je_out(Je *d, size_t *n) { *n = d->len; return d->out; }

/* Pending promise jobs; if there is an error the rejection tracker reports it */
static void drain(Dj *d) { JSContext *c; int r; while ((r = JS_ExecutePendingJob(d->rt, &c)) != 0) if (r < 0) { JS_FreeValue(c, JS_GetException(c)); if (d->killed) break; } }

/* 0 fine, 1 error; the error text is in the output. kind: 0 script, 1 module, 2 only store as module source */
int je_eval(Je *d, const char *s, size_t n, const char *f, size_t nn, int kind, uint32_t ms, const uint8_t *code, size_t code_n) {
    start(d, ms);
    if (kind == 2) { add_module(d, f, nn, s, n, code, code_n); return 0; }
    int bad = 0; double t0 = now_ms(), t1; JSValue v = compile(d->ctx, s, n, f, kind == 1, code, code_n);
    t1 = now_ms();
    if (!JS_IsException(v)) { if (kind == 1) mod_meta(d->ctx, v, f); v = JS_EvalFunction(d->ctx, v); }
    if (prof) fprintf(stderr, "SCRIPT compile %.1f run %.1f %zu %s\n", t1 - t0, now_ms() - t1, n, f);
    if (JS_IsException(v)) { bad = 1; put_error(d, d->ctx); }
    JS_FreeValue(d->ctx, v);
    drain(d);
    return bad;
}

/* Calls the global __crimson(op, a, b); the returned text is in the output */
int je_call(Je *d, const char *op, size_t on, const char *a, size_t an, const char *b, size_t bn, uint32_t ms) {
    start(d, ms); double t0 = now_ms();
    JSContext *c = d->ctx; JSValue g = JS_GetGlobalObject(c), f = JS_GetPropertyStr(c, g, "__crimson");
    JSValue v[3] = { JS_NewStringLen(c, op, on), JS_NewStringLen(c, a, an), JS_NewStringLen(c, b, bn) };
    JSValue r = JS_Call(c, f, g, 3, v); int bad = 0;
    if (JS_IsException(r)) { bad = 1; put_error(d, c); }
    else { size_t n; const char *s = JS_ToCStringLen(c, &n, r); if (s) { put(d, s, n); JS_FreeCString(c, s); } }
    for (int i = 0; i < 3; i++) JS_FreeValue(c, v[i]);
    JS_FreeValue(c, r); JS_FreeValue(c, f); JS_FreeValue(c, g);
    drain(d);
    if (prof) fprintf(stderr, "CALL %.*s %.2f in %zu out %zu\n", (int)on, op, now_ms() - t0, an + bn, d->len);
    return bad;
}

void je_rects(Je *d, const float *v, size_t n) {
    if (n > d->rects_n || n * 2 < d->rects_n) { free(d->rects); d->rects = malloc(n * sizeof(float)); d->rects_n = d->rects ? n : 0; }
    if (d->rects) { memcpy(d->rects, v, n * sizeof(float)); d->rects_n = n; }
}
uint64_t je_memory(Je *d) { JSMemoryUsage u; JS_ComputeMemoryUsage(d->rt, &u); return u.malloc_size; }
void je_gc(Je *d) { JS_UpdateStackTop(d->rt); JS_RunGC(d->rt); }
