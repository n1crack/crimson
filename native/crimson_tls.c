/* Crimson fallback HTTPS: the system's OpenSSL (TLS 1.2+) for servers that refuse Blood's TLS 1.3 library.
 * Certificate and host name verification is always on. The answer is untrusted: every read is bounded. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <netdb.h>
#include <pthread.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>

typedef struct { char *d; size_t n, cap; } Buf;
typedef struct { Buf part[3]; uint64_t at; } Res; /* 0 headers, 1 body, 2 error; at: the part of the body already read */

static struct {
    const void *(*method)(void); void *(*ctx_new)(const void *); long (*ctx_ctrl)(void *, int, long, void *);
    int (*paths)(void *); void (*verify)(void *, int, void *); int (*alpn)(void *, const unsigned char *, unsigned);
    void *(*make)(void *); void (*drop)(void *); long (*ctrl)(void *, int, long, void *); int (*host)(void *, const char *);
    int (*fd)(void *, int); int (*connect)(void *); int (*read)(void *, void *, int); int (*write)(void *, const void *, int);
    long (*verdict)(const void *); int (*error)(const void *, int);
} o;
static void *ctx;
static pthread_once_t once = PTHREAD_ONCE_INIT;

static void load(void) {
    void *l = dlopen("libssl.so.3", RTLD_NOW | RTLD_LOCAL);
    if (!l) return;
    void **f[] = {(void **)&o.method, (void **)&o.ctx_new, (void **)&o.ctx_ctrl, (void **)&o.paths, (void **)&o.verify, (void **)&o.alpn, (void **)&o.make, (void **)&o.drop,
                  (void **)&o.ctrl, (void **)&o.host, (void **)&o.fd, (void **)&o.connect, (void **)&o.read, (void **)&o.write, (void **)&o.verdict, (void **)&o.error};
    const char *n[] = {"TLS_client_method", "SSL_CTX_new", "SSL_CTX_ctrl", "SSL_CTX_set_default_verify_paths", "SSL_CTX_set_verify", "SSL_CTX_set_alpn_protos", "SSL_new", "SSL_free",
                       "SSL_ctrl", "SSL_set1_host", "SSL_set_fd", "SSL_connect", "SSL_read", "SSL_write", "SSL_get_verify_result", "SSL_get_error"};
    for (size_t i = 0; i < sizeof n / sizeof *n; i++) if (!(*f[i] = dlsym(l, n[i]))) return;
    void *c = o.ctx_new(o.method());
    if (!c) return;
    /* 123: lowest version TLS 1.2; 1: the peer is verified */
    if (o.ctx_ctrl(c, 123, 0x0303, NULL) != 1 || o.paths(c) != 1) return;
    o.verify(c, 1, NULL);
    o.alpn(c, (const unsigned char *)"\x08http/1.1", 9);
    signal(SIGPIPE, SIG_IGN);
    ctx = c;
}

static int add(Buf *b, const char *d, size_t n) {
    if (b->n + n + 1 > b->cap) {
        size_t c = b->cap ? b->cap * 2 : 16384;
        while (c < b->n + n + 1) c *= 2;
        char *p = realloc(b->d, c);
        if (!p) return 0;
        b->d = p; b->cap = c;
    }
    memcpy(b->d + b->n, d, n); b->n += n; b->d[b->n] = 0;
    return 1;
}
static void fail(Res *r, const char *m) { r->part[2].n = 0; add(&r->part[2], m, strlen(m)); }
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }

static int dial(const char *host, unsigned port) {
    char p[8]; snprintf(p, sizeof p, "%u", port);
    struct addrinfo h = {.ai_socktype = SOCK_STREAM}, *a = NULL;
    if (getaddrinfo(host, p, &h, &a)) return -1;
    int s = -1;
    for (struct addrinfo *i = a; i; i = i->ai_next) {
        s = socket(i->ai_family, i->ai_socktype | SOCK_CLOEXEC, i->ai_protocol);
        if (s < 0) continue;
        struct timeval t = {8, 0};
        setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, &t, sizeof t); setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &t, sizeof t);
        if (!connect(s, i->ai_addr, i->ai_addrlen)) break;
        close(s); s = -1;
    }
    freeaddrinfo(a);
    return s;
}

/* Value of a header; a copy is written to out. */
static int header(const Buf *b, const char *name, char *out, size_t cap) {
    size_t k = strlen(name);
    for (char *p = b->d; p && (p = strstr(p, "\r\n")); ) {
        p += 2;
        if (strncasecmp(p, name, k) || p[k] != ':') continue;
        p += k + 1; while (*p == ' ' || *p == '\t') p++;
        size_t n = strcspn(p, "\r\n"); if (n >= cap) n = cap - 1;
        memcpy(out, p, n); out[n] = 0;
        return 1;
    }
    return 0;
}

/* Joins a chunked body in place. 1 if complete, 0 if data is missing, -1 if broken. */
static int join(Buf *b, size_t *at, size_t *out) {
    for (;;) {
        char *e = *at < b->n ? memmem(b->d + *at, b->n - *at, "\r\n", 2) : NULL;
        if (!e) return b->n - *at > 4096 && *at < b->n ? -1 : 0;
        char *q; errno = 0;
        unsigned long long n = strtoull(b->d + *at, &q, 16);
        if (errno || q == b->d + *at || b->d[*at] == '-' || b->d[*at] == '+' || n > 1u << 30) return -1;
        size_t body = e + 2 - b->d;
        if (n == 0) return 1;
        if (b->n - body < n + 2) return 0;
        if (b->d[body + n] != '\r' || b->d[body + n + 1] != '\n') return -1;
        memmove(b->d + *out, b->d + body, n);
        *out += n; *at = body + n + 2;
    }
}

uint64_t crimson_tls_get(const char *host, uint64_t hn, uint32_t port, const char *req, uint64_t rn, uint64_t max) {
    Res *r = calloc(1, sizeof *r);
    if (!r) return 0;
    char name[256];
    if (!hn || hn >= sizeof name || memchr(host, 0, hn) || rn > 1u << 30) { fail(r, "Invalid server name"); return (uint64_t)(uintptr_t)r; }
    memcpy(name, host, hn); name[hn] = 0;
    pthread_once(&once, load);
    if (!ctx) { fail(r, "The server only speaks TLS 1.2 and OpenSSL 3 was not found"); return (uint64_t)(uintptr_t)r; }
    int s = dial(name, port);
    if (s < 0) { fail(r, "Could not connect to the server"); return (uint64_t)(uintptr_t)r; }
    void *t = o.make(ctx);
    char *buf = malloc(65536);
    if (!t || !buf || o.host(t, name) != 1 || o.ctrl(t, 55, 0, name) != 1 || o.fd(t, s) != 1) { fail(r, "Could not set up TLS"); goto end; }
    if (o.connect(t) != 1) {
        long v = o.verdict(t);
        fail(r, v ? "The certificate could not be verified" : "The TLS handshake failed");
        goto end;
    }
    for (uint64_t k = 0; k < rn; ) {
        int n = o.write(t, req + k, rn - k > 1 << 20 ? 1 << 20 : (int)(rn - k));
        if (n <= 0) { fail(r, "Could not send the request"); goto end; }
        k += n;
    }
    double end = now() + (max > 32u << 20 ? 90 : 40);
    int headed = 0, chunked = 0, clean = 0, none = 0; long long size = -1; size_t at = 0, out = 0;
    int head_only = rn > 5 && !memcmp(req, "HEAD ", 5);
    Buf *h = &r->part[0], *b = &r->part[1];
    for (;;) {
        if (now() > end) { fail(r, "The server is too slow"); goto end; }
        int n = o.read(t, buf, 65536);
        if (n <= 0) { clean = o.error(t, n) == 6; break; }
        if (!headed) {
            if (!add(h, buf, n)) { fail(r, "Out of memory"); goto end; }
            char *e;
            while ((e = memmem(h->d, h->n, "\r\n\r\n", 4))) {
                size_t cut = e + 4 - h->d;
                int code = h->n > 12 && !memcmp(h->d, "HTTP/1.", 7) ? atoi(h->d + 9) : 0;
                if (code < 100 || memchr(h->d, 0, cut)) { fail(r, "Could not read the response"); goto end; }
                if (code < 200) { memmove(h->d, h->d + cut, h->n - cut + 1); h->n -= cut; continue; }
                if (!add(b, h->d + cut, h->n - cut)) { fail(r, "Out of memory"); goto end; }
                h->n = cut; h->d[cut] = 0; headed = 1;
                char v[64];
                chunked = header(h, "transfer-encoding", v, sizeof v) && strcasestr(v, "chunked");
                if (!chunked && header(h, "content-length", v, sizeof v)) { char *q; errno = 0; size = strtoll(v, &q, 10); if (errno || q == v || size < 0) { fail(r, "Could not read the response"); goto end; } }
                none = head_only || code == 204 || code == 304;
                break;
            }
            if (!headed && h->n > 262144) { fail(r, "The response headers are too long"); goto end; }
            if (!headed) continue;
        } else if (!add(b, buf, n)) { fail(r, "Out of memory"); goto end; }
        if (none) { b->n = 0; goto end; }
        if (b->n > max || (size >= 0 && (uint64_t)size > max)) { fail(r, "The response is too large"); goto end; }
        if (chunked) {
            int k = join(b, &at, &out);
            if (k < 0) { fail(r, "Could not read the response"); goto end; }
            if (k) { b->n = out; goto end; }
        } else if (size >= 0 && b->n >= (uint64_t)size) { b->n = size; goto end; }
    }
    /* A body without a stated length is complete only after a proper close */
    if (!headed || chunked || size >= 0 || !clean) fail(r, "The connection was cut off");
end:
    free(buf); if (t) o.drop(t); close(s);
    return (uint64_t)(uintptr_t)r;
}
uint64_t crimson_tls_left(uint64_t h) { Res *r = (Res *)(uintptr_t)h; return r ? r->part[1].n - r->at : 0; }
void crimson_tls_take(uint64_t h, char *out, uint64_t n) { Res *r = (Res *)(uintptr_t)h; if (r && n && n <= r->part[1].n - r->at) { memcpy(out, r->part[1].d + r->at, n); r->at += n; } }
uint64_t crimson_tls_len(uint64_t h, uint32_t k) { Res *r = (Res *)(uintptr_t)h; return r && k < 3 ? r->part[k].n : 0; }
void crimson_tls_copy(uint64_t h, uint32_t k, char *out, uint64_t n) { Res *r = (Res *)(uintptr_t)h; if (r && k < 3 && n <= r->part[k].n && n) memcpy(out, r->part[k].d, n); }
void crimson_tls_free(uint64_t h) { Res *r = (Res *)(uintptr_t)h; if (!r) return; for (int i = 0; i < 3; i++) free(r->part[i].d); free(r); }

/* Servers seen to refuse TLS 1.3: not tried in vain at every request. */
static uint64_t seen[256]; static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER;
int32_t crimson_tls_known(const char *host, uint64_t n, int32_t put) {
    uint64_t k = 1469598103934665603ull; for (uint64_t i = 0; i < n; i++) k = (k ^ (unsigned char)host[i]) * 1099511628211ull;
    if (!k) k = 1;
    pthread_mutex_lock(&mu);
    if (put) seen[k & 255] = k;
    int32_t y = seen[k & 255] == k;
    pthread_mutex_unlock(&mu);
    return y;
}
