/* The script engine inside the sandbox process (crimson_js.c) */
#pragma once
#include <stdint.h>
#include <stddef.h>
typedef struct Je Je;
Je *je_new(void);
void je_wake(Je *d, uint64_t mem_limit);
/* Texts end with 0. kind: 0 script, 1 module, 2 store module source. 0 fine, 1 error (its text is in je_out) */
int je_eval(Je *d, const char *s, size_t n, const char *f, size_t nn, int kind, uint32_t ms, const uint8_t *code, size_t code_n);
int je_call(Je *d, const char *op, size_t on, const char *a, size_t an, const char *b, size_t bn, uint32_t ms);
uint8_t *je_compile(Je *d, const char *s, size_t n, const char *f, int kind, size_t *len);
const char *je_out(Je *d, size_t *n);
void je_rects(Je *d, const float *v, size_t n);
uint64_t je_memory(Je *d);
void je_gc(Je *d);
