/* The Crimson sandbox: page scripts don't run in the browser's process.

   At startup a small "prepared engine" process splits off and loads the DOM layer once. Every page (and
   every precompile) is a fork of it: the engine comes ready and memory is shared until written. A fork
   is locked before it touches any text: no files, network, new processes or executable memory; only its own socket.
   All talk with the browser is the messages below; everything that arrives is considered untrusted. */
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <pthread.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <linux/audit.h>
#include <linux/filter.h>
#include <linux/seccomp.h>
#include <sys/mman.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/syscall.h>
#include "crimson_js.h"

enum { OP_EVAL = 1, OP_CALL, OP_RECTS, OP_MEMORY, OP_GC, OP_COMPILE };
/* Upper limit of one message: a corrupted script process can't make the browser allocate without limit */
#define MOST ((uint64_t)256 * 1024 * 1024)
typedef struct { uint32_t op, ms; int32_t kind; uint32_t pad; uint64_t n[4]; } Ask;
typedef struct { int32_t bad; uint32_t pad; uint64_t n; } Say;

static double now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static int put_all(int fd, const void *p, size_t n) {
    for (const char *s = p; n;) { ssize_t r = send(fd, s, n, MSG_NOSIGNAL); if (r < 0 && errno == EINTR) continue; if (r <= 0) return 0; s += r; n -= r; }
    return 1;
}
static int get_all(int fd, void *p, size_t n) {
    for (char *s = p; n;) { ssize_t r = recv(fd, s, n, 0); if (r < 0 && errno == EINTR) continue; if (r <= 0) return 0; s += r; n -= r; }
    return 1;
}

/* ---- sandbox process ---- */

#if defined(__x86_64__)
#define ARCH AUDIT_ARCH_X86_64
#elif defined(__aarch64__)
#define ARCH AUDIT_ARCH_AARCH64
#else
#error "The sandbox is not defined for this processor"
#endif
#define LOAD(f) BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, f))
#define ARG(i) BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args) + 8 * (i))
#define RET(v) BPF_STMT(BPF_RET | BPF_K, v)
#define ALLOW(nr) BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, nr, 0, 1), RET(SECCOMP_RET_ALLOW)
#define FAIL(nr) BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, nr, 0, 1), RET(SECCOMP_RET_ERRNO | EACCES)
/* The call passes only if its first argument is fd */
#define ONLY_FD(nr, fd) BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, nr, 0, 4), ARG(0), BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, fd, 0, 1), RET(SECCOMP_RET_ALLOW), RET(SECCOMP_RET_KILL_PROCESS)
/* Executable memory can't be requested */
#define NO_EXEC(nr) BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, nr, 0, 4), ARG(2), BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, PROT_EXEC, 1, 0), RET(SECCOMP_RET_ALLOW), RET(SECCOMP_RET_KILL_PROCESS)

static int lock_down(int fd) {
    struct rlimit no = {0, 0}, as = {(rlim_t)3 << 30, (rlim_t)3 << 30};
    if (setrlimit(RLIMIT_CORE, &no) || setrlimit(RLIMIT_NOFILE, &no) || setrlimit(RLIMIT_AS, &as)) return 0;
    if (prctl(PR_SET_DUMPABLE, 0) || prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return 0;
    struct sock_filter f[] = {
        LOAD(arch), BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, ARCH, 1, 0), RET(SECCOMP_RET_KILL_PROCESS),
        LOAD(nr),
        ONLY_FD(__NR_recvfrom, (uint32_t)fd), ONLY_FD(__NR_sendto, (uint32_t)fd),
        ONLY_FD(__NR_write, 2),
        NO_EXEC(__NR_mmap), NO_EXEC(__NR_mprotect),
        ALLOW(__NR_munmap), ALLOW(__NR_mremap), ALLOW(__NR_madvise), ALLOW(__NR_brk),
        ALLOW(__NR_clock_gettime), ALLOW(__NR_gettimeofday), ALLOW(__NR_getrandom), ALLOW(__NR_futex),
        ALLOW(__NR_restart_syscall), ALLOW(__NR_rt_sigreturn), ALLOW(__NR_exit), ALLOW(__NR_exit_group),
        /* glibc may look for the time zone file: ignored, the process doesn't die */
        FAIL(__NR_openat), FAIL(__NR_newfstatat),
#ifdef __NR_open
        FAIL(__NR_open),
#endif
        RET(SECCOMP_RET_KILL_PROCESS),
    };
    struct sock_fprog p = {sizeof f / sizeof *f, f};
    return syscall(__NR_seccomp, SECCOMP_SET_MODE_FILTER, 0, &p) == 0;
}

static void answer(int fd, int bad, const void *p, uint64_t n) {
    Say s = {bad, 0, n};
    if (!put_all(fd, &s, sizeof s) || (n && !put_all(fd, p, n))) _exit(0);
}

static _Noreturn void serve(Je *e, int fd, uint64_t limit) {
    /* Doesn't outlive the prepared engine: even if a script is in an endless loop */
    prctl(PR_SET_NAME, "crimson-script"); prctl(PR_SET_PDEATHSIG, SIGKILL);
    if (!lock_down(fd)) _exit(3);
    je_wake(e, limit);
    for (;;) {
        Ask a; char *t[4] = {0};
        if (!get_all(fd, &a, sizeof a)) _exit(0);
        for (int i = 0; i < 4; i++) {
            if (a.n[i] > MOST || !(t[i] = malloc(a.n[i] + 1)) || !get_all(fd, t[i], a.n[i])) _exit(4);
            t[i][a.n[i]] = 0;
        }
        size_t n = 0; const char *o;
        if (a.op == OP_EVAL) { int bad = je_eval(e, t[0], a.n[0], t[1], a.n[1], a.kind, a.ms, (uint8_t *)t[2], a.n[2]); o = je_out(e, &n); answer(fd, bad, o, n); }
        else if (a.op == OP_CALL) { int bad = je_call(e, t[0], a.n[0], t[1], a.n[1], t[2], a.n[2], a.ms); o = je_out(e, &n); answer(fd, bad, o, n); }
        else if (a.op == OP_COMPILE) { o = (char *)je_compile(e, t[0], a.n[0], t[1], a.kind, &n); answer(fd, !o, o, o ? n : 0); _exit(0); }
        else if (a.op == OP_RECTS) je_rects(e, (const float *)t[0], a.n[0] / sizeof(float));
        else if (a.op == OP_GC) je_gc(e);
        else if (a.op == OP_MEMORY) { uint64_t m = je_memory(e); answer(fd, 0, &m, sizeof m); }
        for (int i = 0; i < 4; i++) free(t[i]);
    }
}

/* ---- prepared engine process ---- */

static int give_fd(int s, uint64_t v, int fd) {
    char room[CMSG_SPACE(sizeof(int))] = {0}; struct iovec io = {&v, sizeof v};
    struct msghdr m = {.msg_iov = &io, .msg_iovlen = 1};
    if (fd >= 0) {
        m.msg_control = room; m.msg_controllen = sizeof room;
        struct cmsghdr *c = CMSG_FIRSTHDR(&m); c->cmsg_level = SOL_SOCKET; c->cmsg_type = SCM_RIGHTS; c->cmsg_len = CMSG_LEN(sizeof fd); memcpy(CMSG_DATA(c), &fd, sizeof fd);
    }
    ssize_t r; while ((r = sendmsg(s, &m, MSG_NOSIGNAL)) < 0 && errno == EINTR) {}
    return r == sizeof v;
}
static int take_fd(int s, uint64_t *v, int *fd) {
    char room[CMSG_SPACE(sizeof(int))]; struct iovec io = {v, sizeof *v};
    struct msghdr m = {.msg_iov = &io, .msg_iovlen = 1, .msg_control = room, .msg_controllen = sizeof room};
    ssize_t r; *fd = -1;
    while ((r = recvmsg(s, &m, MSG_CMSG_CLOEXEC)) < 0 && errno == EINTR) {}
    if (r != sizeof *v) return 0;
    struct cmsghdr *c = CMSG_FIRSTHDR(&m);
    if (c && c->cmsg_type == SCM_RIGHTS) memcpy(fd, CMSG_DATA(c), sizeof *fd);
    return 1;
}

static _Noreturn void zygote(int ctl) {
    prctl(PR_SET_NAME, "crimson-ready"); signal(SIGCHLD, SIG_IGN); signal(SIGPIPE, SIG_IGN);
    /* The browser's crash handlers must not run here */
    signal(SIGSEGV, SIG_DFL); signal(SIGBUS, SIG_DFL); signal(SIGABRT, SIG_DFL); signal(SIGFPE, SIG_DFL); signal(SIGILL, SIG_DFL);
    int nul = open("/dev/null", O_RDWR); dup2(nul, 0); dup2(nul, 1);
    if (ctl != 3) dup2(ctl, 3);
    syscall(__NR_close_range, 4u, ~0u, 0u);
    ctl = 3; fcntl(ctl, F_SETFD, FD_CLOEXEC);
    tzset();
    Je *e = je_new();
    for (;;) {
        uint64_t limit; int fd;
        if (!take_fd(ctl, &limit, &fd)) _exit(0);
        if (fd < 0) continue;
        pid_t pid = e ? fork() : -1;
        if (pid == 0) { close(ctl); serve(e, fd, limit); }
        close(fd);
        int pf = pid > 0 ? (int)syscall(__NR_pidfd_open, pid, 0) : -1;
        if (!give_fd(ctl, pid > 0, pf)) _exit(0);
        if (pf >= 0) close(pf);
    }
}

/* ---- browser side ---- */

static pthread_mutex_t zy_mu = PTHREAD_MUTEX_INITIALIZER;
static int zy_fd = -1; static pid_t zy_owner, zy_pid;

/* called with zy_mu held */
static int zygote_up(void) {
    if (zy_fd >= 0 && zy_owner == getpid()) return 1;
    int s[2]; zy_fd = -1;
    if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, s)) return 0;
    pid_t pid = fork();
    if (pid == 0) { close(s[0]); zygote(s[1]); }
    close(s[1]);
    if (pid < 0) { close(s[0]); return 0; }
    zy_fd = s[0]; zy_owner = getpid(); zy_pid = pid; return 1;
}
/* Splits off while there is a single thread and little memory */
__attribute__((constructor)) static void early(void) { pthread_mutex_lock(&zy_mu); zygote_up(); pthread_mutex_unlock(&zy_mu); }

/* A new locked process: the socket to talk to, and in *kill the pidfd that will kill it; -1 on failure */
static int spawn(uint64_t limit, int *pf) {
    int s[2], got = 0; *pf = -1;
    if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, s)) return -1;
    pthread_mutex_lock(&zy_mu);
    for (int i = 0; i < 2 && !got; i++) {
        uint64_t ok = 0;
        if (!zygote_up()) break;
        if (give_fd(zy_fd, limit, s[1]) && take_fd(zy_fd, &ok, pf)) { got = ok && *pf >= 0; break; }
        close(zy_fd); zy_fd = -1;   /* the prepared engine died: it is set up again once */
    }
    pthread_mutex_unlock(&zy_mu); close(s[1]);
    if (!got) { close(s[0]); if (*pf >= 0) close(*pf); *pf = -1; return -1; }
    struct timeval t = {10, 0};
    setsockopt(s[0], SOL_SOCKET, SO_SNDTIMEO, &t, sizeof t); setsockopt(s[0], SOL_SOCKET, SO_RCVTIMEO, &t, sizeof t);
    return s[0];
}
static void slay(int fd, int pf) {
    if (pf >= 0) { syscall(__NR_pidfd_send_signal, pf, SIGKILL, NULL, 0); close(pf); }
    if (fd >= 0) close(fd);
}

/* Memory private to the prepared engine and the script processes (KB) */
static uint64_t own_kb(long pid) {
    char f[64]; unsigned long all, rss = 0, shared = 0; snprintf(f, sizeof f, "/proc/%ld/statm", pid);
    FILE *h = fopen(f, "re"); if (!h) return 0;
    int k = fscanf(h, "%lu %lu %lu", &all, &rss, &shared); fclose(h);
    return k == 3 && rss > shared ? (uint64_t)(rss - shared) * (uint64_t)sysconf(_SC_PAGESIZE) / 1024 : 0;
}
uint64_t crimson_js_boxes(void) {
    pthread_mutex_lock(&zy_mu); long z = zy_fd >= 0 && zy_owner == getpid() ? zy_pid : 0; pthread_mutex_unlock(&zy_mu);
    if (!z) return 0;
    char f[64]; snprintf(f, sizeof f, "/proc/%ld/task/%ld/children", z, z);
    uint64_t sum = own_kb(z); long k; FILE *h = fopen(f, "re");
    if (h) { while (fscanf(h, "%ld", &k) == 1) sum += own_kb(k); fclose(h); }
    return sum;
}

typedef struct {
    int fd, pf;
    int state;              /* 0 empty, 1 waiting for an answer */
    int dead; double until; /* after this time the process is killed */
    char *out; size_t len; uint64_t memory;
} Box;
#define BOX(h) ((Box *)(uintptr_t)(h))

static int ask(int fd, uint32_t op, int32_t kind, uint32_t ms, const void *const p[4], const uint64_t n[4]) {
    Ask a = {op, ms, kind, 0, {n[0], n[1], n[2], n[3]}};
    if (!put_all(fd, &a, sizeof a)) return 0;
    for (int i = 0; i < 4; i++) if (n[i] && !put_all(fd, p[i], n[i])) return 0;
    return 1;
}
/* Waits (at most ms) for the answer: 1 it came or the process died */
static int ready(int fd, double ms) {
    double end = now_ms() + ms;
    for (;;) {
        double left = end - now_ms(); if (left < 0) left = 0;
        struct timespec t = {(time_t)(left / 1e3), (long)((left - (time_t)(left / 1e3) * 1e3) * 1e6)}; struct pollfd p = {fd, POLLIN, 0};
        int r = ppoll(&p, 1, &t, NULL);
        if (r > 0) return 1;
        if (r == 0 || errno != EINTR) return 0;
    }
}
static char *hear(int fd, int *bad, size_t *n) {
    Say s; char *p;
    if (!get_all(fd, &s, sizeof s) || s.n > MOST || !(p = malloc(s.n + 1))) return NULL;
    if (!get_all(fd, p, s.n)) { free(p); return NULL; }
    p[s.n] = 0; *bad = s.bad != 0; *n = s.n; return p;
}
static void died(Box *b, const char *why) {
    slay(b->fd, b->pf); b->fd = b->pf = -1; b->dead = 1; b->state = 0;
    free(b->out); b->out = strdup(why); b->len = b->out ? strlen(why) : 0;
}

/* Precompiled scripts: a script is compiled in a separate locked process as soon as it is downloaded. The key
   is a hash of its text, name and kind; an entry is deleted once read, the total size is limited and the oldest is dropped. */
#define PREP_MAX (16u * 1024 * 1024)
/* Compiling a small script is cheap anyway; the number compiling at once limits the memory peak */
#define PREP_MIN 4096
static pthread_mutex_t prep_gate[2] = {PTHREAD_MUTEX_INITIALIZER, PTHREAD_MUTEX_INITIALIZER};
typedef struct Prep { uint64_t h1, h2; char *code; size_t n; struct Prep *next; } Prep;
static Prep *preps; static pthread_mutex_t preps_mu = PTHREAD_MUTEX_INITIALIZER;
static uint64_t mix(uint64_t h, const char *s, size_t n, uint64_t k) {
    for (; n >= 8; s += 8, n -= 8) { uint64_t v; memcpy(&v, s, 8); h = (h ^ v) * k; h ^= h >> 29; }
    uint64_t v = 0; memcpy(&v, s, n); h = (h ^ v ^ ((uint64_t)n << 56)) * k; return h ^ (h >> 32);
}
static void prep_key(uint64_t k[2], const char *s, size_t n, const char *f, size_t fn, int kind) {
    k[0] = mix(mix(n + kind, s, n, 0x9E3779B97F4A7C15u), f, fn, 0x9E3779B97F4A7C15u);
    k[1] = mix(mix(fn * 2 + kind, s, n, 0xC2B2AE3D27D4EB4Fu), f, fn, 0xC2B2AE3D27D4EB4Fu);
}
static Prep *prep_take(const uint64_t k[2]) {
    pthread_mutex_lock(&preps_mu);
    Prep **q = &preps, *p;
    while ((p = *q) && (p->h1 != k[0] || p->h2 != k[1])) q = &p->next;
    if (p) { *q = p->next; p->next = NULL; }
    pthread_mutex_unlock(&preps_mu);
    return p;
}
static void prep_free(Prep *p) { while (p) { Prep *n = p->next; free(p->code); free(p); p = n; } }
static void prep_put(Prep *p) {
    pthread_mutex_lock(&preps_mu);
    p->next = preps; preps = p;
    Prep *old = NULL; size_t sum = 0;
    for (Prep *q = p; q; q = q->next) { sum += q->n; if (q->next && sum + q->next->n > PREP_MAX) { old = q->next; q->next = NULL; break; } }
    pthread_mutex_unlock(&preps_mu);
    prep_free(old);
}
void crimson_js_prep(const char *code, size_t n, const char *name, size_t nn, int32_t kind) {
    if (n < PREP_MIN || n > PREP_MAX) return;
    kind = kind != 0;
    pthread_mutex_t *g = &prep_gate[0];
    if (pthread_mutex_trylock(g)) { g = &prep_gate[1]; pthread_mutex_lock(g); }
    int pf, fd = spawn(256u * 1024 * 1024, &pf);
    if (fd >= 0) {
        const void *p[4] = {code, name}; uint64_t len[4] = {n, nn}; int bad = 1; size_t got = 0; char *b = NULL;
        if (ask(fd, OP_COMPILE, kind, 0, p, len) && ready(fd, 10000)) b = hear(fd, &bad, &got);
        slay(fd, pf);
        Prep *q = b && !bad && got && got <= PREP_MAX ? calloc(1, sizeof *q) : NULL;
        if (q) { uint64_t k[2]; prep_key(k, code, n, name, nn, kind); q->h1 = k[0]; q->h2 = k[1]; q->code = b; q->n = got; prep_put(q); } else free(b);
    }
    pthread_mutex_unlock(g);
}

uint64_t crimson_js_new(uint64_t limit) {
    Box *b = calloc(1, sizeof *b); if (!b) return 0;
    b->fd = spawn(limit, &b->pf);
    if (b->fd < 0) { free(b); return 0; }
    return (uint64_t)(uintptr_t)b;
}
void crimson_js_free(uint64_t h) { Box *b = BOX(h); if (!b) return; slay(b->fd, b->pf); free(b->out); free(b); }

/* Hands over a job without waiting for the answer. kind < 0: a call of __crimson(a, b, c); otherwise script a named b. 1 accepted, 0 not */
int32_t crimson_js_post(uint64_t h, const char *a, size_t an, const char *b, size_t bn, const char *c, size_t cn, int32_t kind, uint32_t ms) {
    Box *d = BOX(h); if (d->state || d->dead) return 0;
    Prep *q = NULL;
    if (kind >= 0) { uint64_t k[2]; prep_key(k, a, an, b, bn, kind != 0); q = prep_take(k); }
    const void *p[4] = {a, b, kind < 0 ? (const void *)c : q ? q->code : NULL}; uint64_t n[4] = {an, bn, kind < 0 ? cn : q ? q->n : 0};
    int ok = ask(d->fd, kind < 0 ? OP_CALL : OP_EVAL, kind, ms, p, n);
    prep_free(q);
    if (!ok) { died(d, "The script process ended"); return 0; }
    /* The engine keeps its own time; if it doesn't (because it is corrupted) the process is killed */
    d->state = 1; d->until = now_ms() + (ms ? ms : 8000) + 3000;
    return 1;
}
/* 1: the job is running */
int32_t crimson_js_busy(uint64_t h) { Box *d = BOX(h); return d->state && !ready(d->fd, 0) && now_ms() < d->until; }
/* Waits at most us microseconds; 1 if the job is still running */
int32_t crimson_js_wait(uint64_t h, uint32_t us) { Box *d = BOX(h); return d->state && !ready(d->fd, us / 1e3) && now_ms() < d->until; }
/* Waits for the job to end and gives its result (0 fine, 1 error); the text is in the output */
int32_t crimson_js_join(uint64_t h) {
    Box *d = BOX(h); if (d->dead) return 1; if (!d->state) return 0;
    double left = d->until - now_ms();
    if (!ready(d->fd, left > 0 ? left : 0)) { died(d, "The script process did not respond and was stopped"); return 1; }
    int bad; size_t n; char *p = hear(d->fd, &bad, &n);
    if (!p) { died(d, "The script process ended"); return 1; }
    free(d->out); d->out = p; d->len = n; d->state = 0; return bad;
}
int32_t crimson_js_eval(uint64_t h, const char *code, size_t n, const char *name, size_t nn, int32_t kind, uint32_t ms) {
    return crimson_js_post(h, code, n, name, nn, NULL, 0, kind, ms) ? crimson_js_join(h) : 1;
}
int32_t crimson_js_call(uint64_t h, const char *op, size_t on, const char *a, size_t an, const char *b, size_t bn, uint32_t ms) {
    return crimson_js_post(h, op, on, a, an, b, bn, -1, ms) ? crimson_js_join(h) : 1;
}
uint64_t crimson_js_len(uint64_t h) { return BOX(h)->len; }
void crimson_js_copy(uint64_t h, char *buf, size_t n) { Box *d = BOX(h); if (d->len) memcpy(buf, d->out, n < d->len ? n : d->len); }
void crimson_js_rects(uint64_t h, const float *v, size_t n) {
    Box *d = BOX(h); if (d->dead) return;
    const void *p[4] = {v}; uint64_t k[4] = {n * sizeof(float)};
    if (!ask(d->fd, OP_RECTS, 0, 0, p, k)) died(d, "The script process ended");
}
/* The last known value while a job runs */
uint64_t crimson_js_memory(uint64_t h) {
    Box *d = BOX(h); if (d->dead) return 0; if (d->state) return d->memory;
    const void *p[4] = {0}; uint64_t k[4] = {0}; int bad; size_t n = 0; char *r = NULL;
    if (ask(d->fd, OP_MEMORY, 0, 0, p, k) && ready(d->fd, 3000)) r = hear(d->fd, &bad, &n);
    if (!r) { died(d, "The script process ended"); return 0; }
    if (n == sizeof d->memory) memcpy(&d->memory, r, n);
    free(r); return d->memory;
}
void crimson_js_gc(uint64_t h) { Box *d = BOX(h); const void *p[4] = {0}; uint64_t k[4] = {0}; if (!d->dead && !d->state) ask(d->fd, OP_GC, 0, 0, p, k); }
