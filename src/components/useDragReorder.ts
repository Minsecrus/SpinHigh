import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface UseDragReorderOptions {
  itemIds: string[];
  onReorder: (fromId: string, toId: string) => void;
  disabled?: boolean;
}

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let cur = el;
  while (cur) {
    const oy = window.getComputedStyle(cur).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && cur.scrollHeight > cur.clientHeight + 2) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

/**
 * Lightweight, touch- & mouse-friendly vertical drag-to-reorder hook built on Pointer Events.
 * Uses direct DOM transform during movement (zero per-pixel React re-renders) + live midpoint swaps.
 */
export function useDragReorder({
  itemIds,
  onReorder,
  disabled = false,
}: UseDragReorderOptions) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const idsRef = useRef(itemIds);
  idsRef.current = itemIds;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const activeRef = useRef<{
    id: string;
    pointerId: number;
    grabOffsetY: number;
    pointerY: number;
    translateY: number;
    scrollEl: HTMLElement | null;
    swapPending: boolean;
    rafId: number | null;
  } | null>(null);

  const getRowEl = useCallback((id: string): HTMLElement | null => {
    const root = listRef.current;
    if (!root) return null;
    const rows = root.querySelectorAll<HTMLElement>('[data-drag-id]');
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].dataset.dragId === id) return rows[i];
    }
    return null;
  }, []);

  const syncTransformAndSwap = useCallback(() => {
    const st = activeRef.current;
    const root = listRef.current;
    if (!st || !root) return;

    const row = getRowEl(st.id);
    if (!row) return;

    const rowRect = row.getBoundingClientRect();
    const naturalTop = rowRect.top - st.translateY;
    const rootRect = root.getBoundingClientRect();
    const rawDy = st.pointerY - st.grabOffsetY - naturalTop;
    const minDy = rootRect.top - naturalTop - 12;
    const maxDy = rootRect.bottom - rowRect.height - naturalTop + 12;
    const clampedDy = Math.max(minDy, Math.min(maxDy, rawDy));

    st.translateY = clampedDy;
    row.style.transform = `translate3d(0, ${clampedDy}px, 0)`;

    if (st.swapPending) return;

    const ids = idsRef.current;
    const curIdx = ids.indexOf(st.id);
    if (curIdx < 0) return;

    if (curIdx > 0) {
      const prevId = ids[curIdx - 1];
      const prevEl = getRowEl(prevId);
      if (prevEl) {
        const pr = prevEl.getBoundingClientRect();
        if (st.pointerY < pr.top + pr.height * 0.5) {
          st.swapPending = true;
          onReorderRef.current(st.id, prevId);
          return;
        }
      }
    }

    if (curIdx < ids.length - 1) {
      const nextId = ids[curIdx + 1];
      const nextEl = getRowEl(nextId);
      if (nextEl) {
        const nr = nextEl.getBoundingClientRect();
        if (st.pointerY > nr.top + nr.height * 0.5) {
          st.swapPending = true;
          onReorderRef.current(st.id, nextId);
        }
      }
    }
  }, [getRowEl]);

  const stopDrag = useCallback(() => {
    const st = activeRef.current;
    if (!st) return;
    if (st.rafId !== null) cancelAnimationFrame(st.rafId);
    const row = getRowEl(st.id);
    if (row) row.style.transform = '';
    activeRef.current = null;
    document.body.classList.remove('is-drag-reordering');
    setDraggingId(null);
  }, [getRowEl]);

  // Keep dragged row pinned under pointer seamlessly right after React commits a swap
  const idsKey = itemIds.join('\u0000');
  useLayoutEffect(() => {
    const st = activeRef.current;
    if (!st) return;
    st.swapPending = false;
    syncTransformAndSwap();
  }, [idsKey, syncTransformAndSwap]);

  useEffect(() => {
    if (disabled && activeRef.current) stopDrag();
  }, [disabled, stopDrag]);

  useEffect(() => {
    if (!draggingId) return;

    const onMove = (e: PointerEvent) => {
      const st = activeRef.current;
      if (!st || e.pointerId !== st.pointerId) return;
      st.pointerY = e.clientY;
      syncTransformAndSwap();
    };

    const onUp = (e: PointerEvent) => {
      const st = activeRef.current;
      if (!st || e.pointerId !== st.pointerId) return;
      stopDrag();
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stopDrag();
    };

    const tickScroll = () => {
      const st = activeRef.current;
      if (!st) return;
      const sc = st.scrollEl;
      if (sc) {
        const sr = sc.getBoundingClientRect();
        const edge = 46;
        let step = 0;
        if (st.pointerY < sr.top + edge) {
          step = -Math.ceil(((sr.top + edge - st.pointerY) / edge) * 9);
        } else if (st.pointerY > sr.bottom - edge) {
          step = Math.ceil(((st.pointerY - (sr.bottom - edge)) / edge) * 9);
        }
        if (step !== 0) {
          const prev = sc.scrollTop;
          sc.scrollTop += step;
          if (sc.scrollTop !== prev) {
            syncTransformAndSwap();
          }
        }
      }
      st.rafId = requestAnimationFrame(tickScroll);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    if (activeRef.current) {
      activeRef.current.rafId = requestAnimationFrame(tickScroll);
    }

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      if (activeRef.current?.rafId !== null && activeRef.current) {
        cancelAnimationFrame(activeRef.current.rafId);
        activeRef.current.rafId = null;
      }
    };
  }, [draggingId, syncTransformAndSwap, stopDrag]);

  useEffect(() => () => stopDrag(), [stopDrag]);

  const getHandleProps = useCallback(
    (id: string) => ({
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (disabled || idsRef.current.length <= 1) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const row = getRowEl(id);
        if (!row) return;

        e.preventDefault();
        e.stopPropagation();
        const rect = row.getBoundingClientRect();
        activeRef.current = {
          id,
          pointerId: e.pointerId,
          grabOffsetY: e.clientY - rect.top,
          pointerY: e.clientY,
          translateY: 0,
          scrollEl: findScrollParent(listRef.current),
          swapPending: false,
          rafId: null,
        };
        document.body.classList.add('is-drag-reordering');
        setDraggingId(id);
      },
      onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
        if (disabled) return;
        const ids = idsRef.current;
        const idx = ids.indexOf(id);
        if (idx < 0) return;
        if (e.key === 'ArrowUp' && idx > 0) {
          e.preventDefault();
          onReorderRef.current(id, ids[idx - 1]);
        } else if (e.key === 'ArrowDown' && idx < ids.length - 1) {
          e.preventDefault();
          onReorderRef.current(id, ids[idx + 1]);
        }
      },
    }),
    [disabled, getRowEl]
  );

  return {
    listRef,
    draggingId,
    getHandleProps,
  };
}
