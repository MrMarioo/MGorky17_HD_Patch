#define LK_SEGS 8

typedef struct {
    int draw, rd, wr, copy, upd, res, flush;
    double rdms, wrms;
} LkCnt;

extern int lk_seg;
extern LkCnt lk[LK_SEGS];
extern const char* lk_dump;
void lk_hook(int seg);
void lk_start(void);
void lk_finish(void);
