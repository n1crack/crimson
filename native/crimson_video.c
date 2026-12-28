/* Crimson video: decoding MP4 (H.264). The file is untrusted: every read is bounds-checked.
 * Frames are decoded on a separate thread; at most one ready frame waits, and no processor is used if none is asked for. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <pthread.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <unistd.h>
#include "codec_api.h"

typedef struct { uint64_t off; uint32_t size, cts; } Sample;
typedef struct {
    uint8_t *d; size_t n;
    Sample *s; uint32_t count; uint32_t *order; /* times in display order, ms */
    uint32_t w, h, total;
    size_t cfg, cfg_end; int nal;
    pthread_t th; int started, stop, loop, done;
    pthread_mutex_t mu; pthread_cond_t cv;
    uint32_t want_w, want_h;
    uint32_t *px; uint32_t pw, ph; uint32_t pts; uint32_t round; int ready;
    uint32_t shown, shown_round; double base; int live; double last;
    uint8_t *buf; size_t cap;
} Vid;

static int (*mk)(ISVCDecoder **); static void (*rm)(ISVCDecoder *);
static pthread_once_t once = PTHREAD_ONCE_INIT;
static void load(void) {
    char p[4096]; ssize_t k = readlink("/proc/self/exe", p, 3900); void *l = NULL;
    if (k > 0) {
        p[k] = 0; char *e = strrchr(p, '/');
        if (e) {
            strcpy(e, "/libopenh264.so.8"); l = dlopen(p, RTLD_NOW | RTLD_LOCAL);
            if (!l) { strcpy(e, "/native/openh264/libopenh264.so.8"); l = dlopen(p, RTLD_NOW | RTLD_LOCAL); }
        }
    }
    const char *v = getenv("CRIMSON_OPENH264");
    if (!l && v) l = dlopen(v, RTLD_NOW | RTLD_LOCAL);
    if (!l) l = dlopen("libopenh264.so.8", RTLD_NOW | RTLD_LOCAL);
    if (!l) l = dlopen("libopenh264.so.7", RTLD_NOW | RTLD_LOCAL);
    if (l) { mk = dlsym(l, "WelsCreateDecoder"); rm = dlsym(l, "WelsDestroyDecoder"); if (!rm) mk = NULL; }
}
int crimson_vid_able(void) { pthread_once(&once, load); return mk != NULL; }

static uint32_t u32(const uint8_t *p) { return (uint32_t)p[0] << 24 | p[1] << 16 | p[2] << 8 | p[3]; }
static uint64_t u64(const uint8_t *p) { return (uint64_t)u32(p) << 32 | u32(p + 4); }
/* body of the first box of type t inside [o,e) */
static int box(const uint8_t *d, size_t o, size_t e, const char *t, size_t *b, size_t *z) {
    while (o < e && e - o >= 8) {
        uint64_t n = u32(d + o); size_t h = 8;
        if (n == 1) { if (e - o < 16) return 0; n = u64(d + o + 8); h = 16; }
        if (n == 0) n = e - o;
        if (n < h || n > e - o) return 0;
        if (!memcmp(d + o + 4, t, 4)) { *b = o + h; *z = o + n; return 1; }
        o += n;
    }
    return 0;
}
/* table box: validates the number of records */
static uint32_t table(Vid *v, size_t b, size_t e, const char *t, size_t rec, size_t *at) {
    size_t q, z; if (!box(v->d, b, e, t, &q, &z) || z - q < 8) return 0;
    uint32_t n = u32(v->d + q + 4); if (n > (z - q - 8) / rec) return 0;
    *at = q + 8; return n;
}
static int cmp(const void *a, const void *b) { uint32_t x = *(uint32_t *)a, y = *(uint32_t *)b; return (x > y) - (x < y); }

static int track(Vid *v, size_t b, size_t e) {
    size_t mb, me, q, z, sb, se; const uint8_t *d = v->d;
    if (!box(d, b, e, "mdia", &mb, &me) || !box(d, mb, me, "mdhd", &q, &z) || z - q < 24) return 0;
    uint32_t scale = d[q] == 1 ? (z - q >= 36 ? u32(d + q + 20) : 0) : u32(d + q + 12);
    if (!scale) return 0;
    if (!box(d, mb, me, "minf", &q, &z) || !box(d, q, z, "stbl", &sb, &se)) return 0;
    if (!box(d, sb, se, "stsd", &q, &z) || z - q < 8) return 0;
    size_t ab, ae; if (!box(d, q + 8, z, "avc1", &ab, &ae) && !box(d, q + 8, z, "avc3", &ab, &ae)) return 0;
    if (ae - ab < 78) return 0;
    v->w = d[ab + 24] << 8 | d[ab + 25]; v->h = d[ab + 26] << 8 | d[ab + 27];
    if (!v->w || !v->h || v->w > 4096 || v->h > 4096) return 0;
    if (!box(d, ab + 78, ae, "avcC", &v->cfg, &v->cfg_end) || v->cfg_end - v->cfg < 7) return 0;
    v->nal = (d[v->cfg + 4] & 3) + 1;
    if (!box(d, sb, se, "stsz", &q, &z) || z - q < 12) return 0;
    uint32_t fixed = u32(d + q + 4), n = u32(d + q + 8); size_t sz = q + 12;
    if (!n || n > 400000 || (!fixed && n > (z - sz) / 4)) return 0;
    size_t co, sc, ts, cs; int wide = 0;
    uint32_t nc = table(v, sb, se, "stco", 4, &co); if (!nc) { nc = table(v, sb, se, "co64", 8, &co); wide = 1; }
    uint32_t ns = table(v, sb, se, "stsc", 12, &sc), nt = table(v, sb, se, "stts", 8, &ts), nx = table(v, sb, se, "ctts", 8, &cs);
    if (!nc || !ns || !nt) return 0;
    v->s = calloc(n, sizeof *v->s); v->order = malloc(n * 4); if (!v->s || !v->order) return 0;
    uint32_t i = 0, run = 0;
    for (uint32_t c = 0; c < nc && i < n; c++) {
        while (run + 1 < ns && u32(d + sc + 12 * (run + 1)) <= c + 1) run++;
        uint32_t per = u32(d + sc + 12 * run + 4); uint64_t o = wide ? u64(d + co + 8 * (size_t)c) : u32(d + co + 4 * (size_t)c);
        for (uint32_t k = 0; k < per && i < n; k++, i++) {
            uint32_t len = fixed ? fixed : u32(d + sz + 4 * (size_t)i);
            if (o > v->n || len > v->n - o) return 0;
            v->s[i].off = o; v->s[i].size = len; o += len;
        }
    }
    v->count = i; if (!i) return 0;
    uint64_t t = 0; uint32_t a = 0, al = u32(d + ts), x = 0, xl = nx ? u32(d + cs) : 0;
    for (i = 0; i < v->count; i++) {
        while (!al && a + 1 < nt) al = u32(d + ts + 8 * (size_t)++a);
        while (nx && !xl && x + 1 < nx) xl = u32(d + cs + 8 * (size_t)++x);
        int64_t off = nx && xl ? (int32_t)u32(d + cs + 8 * (size_t)x + 4) : 0;
        int64_t pts = (int64_t)t + off; if (pts < 0) pts = 0;
        v->s[i].cts = (uint32_t)((uint64_t)pts * 1000 / scale);
        t += u32(d + ts + 8 * (size_t)a + 4); if (al) al--; if (xl) xl--;
        if (t > (uint64_t)scale * 86400) return 0;
    }
    for (i = 0; i < v->count; i++) v->order[i] = v->s[i].cts;
    qsort(v->order, v->count, 4, cmp);
    uint32_t z0 = v->order[0]; for (i = 0; i < v->count; i++) v->order[i] -= z0;
    v->total = (uint32_t)(t * 1000 / scale); if (v->total <= v->order[v->count - 1]) v->total = v->order[v->count - 1] + 33;
    return 1;
}

static int put(Vid *v, size_t *n, const uint8_t *p, size_t k) {
    if (*n + k + 4 > v->cap) { size_t c = (*n + k + 4) * 3 / 2; uint8_t *q = realloc(v->buf, c); if (!q) return 0; v->buf = q; v->cap = c; }
    memcpy(v->buf + *n, "\0\0\0\1", 4); memcpy(v->buf + *n + 4, p, k); *n += k + 4; return 1;
}
static size_t header(Vid *v) {
    const uint8_t *d = v->d; size_t o = v->cfg + 5, e = v->cfg_end, n = 0;
    for (int pass = 0; pass < 2; pass++) {
        if (o >= e) break;
        int c = pass ? d[o] : d[o] & 31; o++;
        while (c-- > 0) { if (e - o < 2) return n; size_t k = d[o] << 8 | d[o + 1]; o += 2; if (k > e - o) return n; if (!put(v, &n, d + o, k)) return n; o += k; }
    }
    return n;
}
static size_t annexb(Vid *v, uint32_t i, size_t n) {
    const uint8_t *p = v->d + v->s[i].off; size_t left = v->s[i].size;
    while (left > (size_t)v->nal) {
        size_t k = 0; for (int j = 0; j < v->nal; j++) k = k << 8 | *p++;
        left -= v->nal; if (k > left) break;
        if (k && !put(v, &n, p, k)) break;
        p += k; left -= k;
    }
    return n;
}

/* YUV 4:2:0 -> ARGB at the requested size: bilinear for brightness, nearest for color */
static void convert(uint8_t **pl, const int *st, int w, int h, uint32_t *out, int W, int H, uint16_t *xs, uint8_t *xf) {
    int hd = h >= 720, rv = hd ? 459 : 409, gu = hd ? 55 : 100, gv = hd ? 136 : 208, bu = hd ? 541 : 516;
    for (int x = 0; x < W; x++) { int64_t f = ((int64_t)(2 * x + 1) * w * 128) / W - 128; if (f < 0) f = 0; int a = f >> 8; if (a > w - 2) { a = w > 1 ? w - 2 : 0; f = 255; } xs[x] = a; xf[x] = w > 1 ? f & 255 : 0; }
    for (int y = 0; y < H; y++) {
        int64_t f = ((int64_t)(2 * y + 1) * h * 128) / H - 128; if (f < 0) f = 0;
        int a = f >> 8, fy = f & 255; if (a > h - 2) { a = h > 1 ? h - 2 : 0; fy = h > 1 ? 255 : 0; }
        const uint8_t *r0 = pl[0] + (size_t)a * st[0], *r1 = h > 1 ? r0 + st[0] : r0;
        int cy = ((a + (fy > 127)) >> 1); if (cy > (h - 1) / 2) cy = (h - 1) / 2;
        const uint8_t *U = pl[1] + (size_t)cy * st[1], *V = pl[2] + (size_t)cy * st[1];
        uint32_t *o = out + (size_t)y * W;
        for (int x = 0; x < W; x++) {
            int i = xs[x], fx = xf[x], j = w > 1 ? i + 1 : i;
            int t = r0[i] * (256 - fx) + r0[j] * fx, b = r1[i] * (256 - fx) + r1[j] * fx;
            int Y = (((t * (256 - fy) + b * fy) >> 16) - 16) * 298 + 128, c = (i + (fx > 127)) >> 1;
            int u = U[c] - 128, q = V[c] - 128;
            int R = (Y + rv * q) >> 8, G = (Y - gu * u - gv * q) >> 8, B = (Y + bu * u) >> 8;
            R = R < 0 ? 0 : R > 255 ? 255 : R; G = G < 0 ? 0 : G > 255 ? 255 : G; B = B < 0 ? 0 : B > 255 ? 255 : B;
            o[x] = 0xff000000u | R << 16 | G << 8 | B;
        }
    }
}

/* Puts the frame in the waiting place; 0 if stopped */
static int offer(Vid *v, uint8_t **pl, SBufferInfo *bi, uint32_t *nth, uint32_t round, uint16_t **xs, uint8_t **xf, uint32_t *xn) {
    SSysMEMBuffer *m = &bi->UsrData.sSystemBuffer; int w = m->iWidth, h = m->iHeight;
    if (w < 1 || h < 1 || w > 4096 || h > 4096 || !pl[0] || !pl[1] || !pl[2]) return 1;
    pthread_mutex_lock(&v->mu);
    while (v->ready && !v->stop) pthread_cond_wait(&v->cv, &v->mu);
    uint32_t W = v->want_w, H = v->want_h; int stop = v->stop;
    pthread_mutex_unlock(&v->mu);
    if (stop) return 0;
    if (*xn < W) { free(*xs); free(*xf); *xs = malloc(W * 2); *xf = malloc(W); *xn = *xs && *xf ? W : 0; if (!*xn) return 0; }
    if (!v->px || v->pw != W || v->ph != H) { free(v->px); v->px = malloc((size_t)W * H * 4); if (!v->px) return 0; v->pw = W; v->ph = H; }
    convert(pl, m->iStride, w, h, v->px, W, H, *xs, *xf);
    pthread_mutex_lock(&v->mu);
    v->pts = v->order[*nth < v->count ? *nth : v->count - 1]; (*nth)++; v->round = round; v->ready = 1;
    pthread_mutex_unlock(&v->mu);
    return 1;
}

static void *run(void *arg) {
    Vid *v = arg; uint16_t *xs = NULL; uint8_t *xf = NULL; uint32_t xn = 0, round = 0; int ok = 1;
    while (ok) {
        ISVCDecoder *dec = NULL; if (mk(&dec) || !dec) break;
        int quiet = 0; (*dec)->SetOption(dec, DECODER_OPTION_TRACE_LEVEL, &quiet);
        SDecodingParam pr; memset(&pr, 0, sizeof pr); pr.sVideoProperty.eVideoBsType = VIDEO_BITSTREAM_AVC; pr.eEcActiveIdc = ERROR_CON_SLICE_COPY;
        if ((*dec)->Initialize(dec, &pr)) { rm(dec); break; }
        uint32_t nth = 0; int bad = 0;
        for (uint32_t i = 0; i < v->count && ok; i++) {
            size_t n = annexb(v, i, i ? 0 : header(v)); if (!n) continue;
            uint8_t *pl[3] = {0}; SBufferInfo bi; memset(&bi, 0, sizeof bi);
            int r = (*dec)->DecodeFrameNoDelay(dec, v->buf, (int)n, pl, &bi);
            if (r) { if (++bad > 60) ok = 0; } else bad = 0;
            if (bi.iBufferStatus == 1) ok = ok && offer(v, pl, &bi, &nth, round, &xs, &xf, &xn);
            else { pthread_mutex_lock(&v->mu); if (v->stop) ok = 0; pthread_mutex_unlock(&v->mu); }
        }
        int left = 0; if (ok) (*dec)->GetOption(dec, DECODER_OPTION_NUM_OF_FRAMES_REMAINING_IN_BUFFER, &left);
        for (int k = 0; k < left && k < 32 && ok; k++) {
            uint8_t *pl[3] = {0}; SBufferInfo bi; memset(&bi, 0, sizeof bi);
            (*dec)->FlushFrame(dec, pl, &bi); if (bi.iBufferStatus == 1) ok = offer(v, pl, &bi, &nth, round, &xs, &xf, &xn);
        }
        (*dec)->Uninitialize(dec); rm(dec);
        if (!nth) break;
        round++;
        if (!v->loop) break;
    }
    free(xs); free(xf);
    pthread_mutex_lock(&v->mu); v->done = 1; pthread_mutex_unlock(&v->mu);
    return NULL;
}

static void drop(Vid *v) { free(v->d); free(v->s); free(v->order); free(v->px); free(v->buf); pthread_mutex_destroy(&v->mu); pthread_cond_destroy(&v->cv); free(v); }
uint64_t crimson_vid_open(const uint8_t *p, uint64_t n, int loop) {
    if (n < 64 || !crimson_vid_able()) return 0;
    Vid *v = calloc(1, sizeof *v); if (!v) return 0;
    pthread_mutex_init(&v->mu, NULL); pthread_cond_init(&v->cv, NULL);
    v->d = malloc(n); if (!v->d) { drop(v); return 0; }
    memcpy(v->d, p, n); v->n = n; v->loop = loop;
    size_t b, e, q, z; int ok = 0;
    if (box(v->d, 0, n, "moov", &b, &e)) while (!ok && box(v->d, b, e, "trak", &q, &z)) {
        ok = track(v, q, z);
        if (!ok) { free(v->s); free(v->order); v->s = NULL; v->order = NULL; }
        b = z;
    }
    if (!ok) { drop(v); return 0; }
    return (uint64_t)(uintptr_t)v;
}
uint64_t crimson_vid_size(uint64_t h) { Vid *v = (Vid *)(uintptr_t)h; return (uint64_t)v->w << 32 | v->h; }
uint64_t crimson_vid_length(uint64_t h) { return ((Vid *)(uintptr_t)h)->total; }
/* Writes the frame whose time has come to out (w*h): 1 new frame, 0 wait, 2 ended */
int crimson_vid_step(uint64_t h, double now, uint32_t *out, uint64_t n, uint32_t w, uint32_t hh) {
    Vid *v = (Vid *)(uintptr_t)h; if (!w || !hh || w > 4096 || hh > 4096 || n < (uint64_t)w * hh) return 0;
    int got = 0; pthread_mutex_lock(&v->mu);
    v->want_w = w; v->want_h = hh;
    if (!v->started) { v->started = 1; if (pthread_create(&v->th, NULL, run, v)) { v->started = 0; v->done = 1; } }
    if (v->ready) {
        double at = (double)v->round * v->total + v->pts;
        /* first frame, a long gap or falling behind: set the clock to this frame */
        if (!v->live || now - v->last > 1000 || now - (v->base + at) > 250) { v->base = now - at; v->live = 1; }
        if (now >= v->base + at - 2) {
            if (v->pw == w && v->ph == hh) { memcpy(out, v->px, (size_t)w * hh * 4); got = 1; }
            v->shown = v->pts; v->ready = 0; pthread_cond_signal(&v->cv);
        }
        v->last = now;
    } else if (v->done) got = 2;
    pthread_mutex_unlock(&v->mu); return got;
}
uint64_t crimson_vid_time(uint64_t h) { return ((Vid *)(uintptr_t)h)->shown; }
void crimson_vid_close(uint64_t h) {
    Vid *v = (Vid *)(uintptr_t)h; if (!v) return;
    pthread_mutex_lock(&v->mu); v->stop = 1; pthread_cond_broadcast(&v->cv); pthread_mutex_unlock(&v->mu);
    if (v->started) pthread_join(v->th, NULL);
    drop(v);
}
