// Every Miles timer tick suspends the game thread (mss32+0x13CC), mixes and may free memory before resuming it. If the game thread is stopped
// while it holds the process heap lock, both threads wait forever. Miles skips the tick when SuspendThread fails and catches up in the next one.
#pragma once
#include <intrin.h>

static DWORD(WINAPI* o_MssSuspend)(HANDLE);
static const RTL_CRITICAL_SECTION* g_heap_cs;
static const void* g_mss_tick;
static LONG g_mss_skipped;

// The heap header keeps a pointer to its lock; the right one is owned by this thread between HeapLock and HeapUnlock.
static const RTL_CRITICAL_SECTION* heap_lock_find(void) {
    HANDLE heap = GetProcessHeap();
    BYTE *b = (BYTE*)heap, *found = NULL;
    if (!HeapLock(heap))
        return NULL;
    for (int i = 0; i < 0x400 && !found; i += 4) {
        BYTE* p = *(BYTE**)(b + i);
        if (p < b || p > b + 0x1000 - sizeof(RTL_CRITICAL_SECTION))
            continue;
        const RTL_CRITICAL_SECTION* cs = (const RTL_CRITICAL_SECTION*)p;
        if ((DWORD)(ULONG_PTR)cs->OwningThread == GetCurrentThreadId() && cs->RecursionCount == 1 &&
            !(cs->LockCount & 1))
            found = p;
    }
    HeapUnlock(heap);
    const RTL_CRITICAL_SECTION* cs = (const RTL_CRITICAL_SECTION*)found;
    return cs && (DWORD)(ULONG_PTR)cs->OwningThread != GetCurrentThreadId() ? cs : NULL;
}

static DWORD WINAPI h_MssSuspend(HANDLE t) {
    DWORD r = o_MssSuspend(t);
    if (r == (DWORD)-1 || _ReturnAddress() != g_mss_tick)
        return r;
    // SuspendThread only requests the stop; GetThreadContext returns once the thread has really stopped.
    CONTEXT c;
    c.ContextFlags = CONTEXT_CONTROL;
    GetThreadContext(t, &c);
    // LockCount: -1 = free, -2 = taken without waiters. With waiters the game thread could be the one woken next.
    LONG lock = g_heap_cs->LockCount;
    DWORD owner = (DWORD)(ULONG_PTR)g_heap_cs->OwningThread;
    if (lock == -1 || (lock == -2 && owner && owner != GetThreadId(t)))
        return r;
    ResumeThread(t);
    LONG n = InterlockedIncrement(&g_mss_skipped);
    if (n <= 3 || n % 1000 == 0)
        logf("DZWIEK: takt pominiety, watek gry zajmuje sterte (razem %ld)", n);
    return (DWORD)-1;
}

static void sound_fix(void) {
    BYTE* mss = (BYTE*)GetModuleHandleA("mss32.dll");
    if (!mss || *(WORD*)(mss + 0x13CC) != 0x15FF || *(BYTE**)(mss + 0x13CE) != mss + 0x3A004) {
        logf("DZWIEK: inna wersja mss32.dll (%p), bez poprawki", mss);
        return;
    }
    g_heap_cs = heap_lock_find();
    if (!g_heap_cs) {
        logf("DZWIEK: nie znaleziono blokady sterty, bez poprawki");
        return;
    }
    g_mss_tick = mss + 0x13D2;
    iat_hook((HMODULE)mss, "KERNEL32.dll", "SuspendThread", (void*)h_MssSuspend, (void**)&o_MssSuspend);
    logf("DZWIEK: poprawka zawieszenia wlaczona, blokada sterty %p", g_heap_cs);
}
