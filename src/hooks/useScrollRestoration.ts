import { useCallback, useLayoutEffect, useRef } from 'react';

const PREFIX = 'scroll:';

function getScrollElement(anchor: HTMLElement | null): Element | null {
  return anchor?.closest('main') ?? document.scrollingElement;
}

/**
 * Saves the scroll offset of the page's scroll container (the layout <main>) when you leave a list
 * for a detail page, and restores it once when you come back and the list has data. Consume-once:
 * a fresh visit (e.g. sidebar click) starts at the top.
 */
export function useScrollRestoration(key: string, ready: boolean) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const restoredRef = useRef(false);

  useLayoutEffect(() => {
    if (!ready || restoredRef.current) return;
    restoredRef.current = true;
    const storageKey = PREFIX + key;
    let saved: string | null = null;
    try {
      saved = sessionStorage.getItem(storageKey);
      sessionStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
    if (saved == null) return;
    const top = Number(saved);
    const el = getScrollElement(anchorRef.current);
    if (el && Number.isFinite(top)) el.scrollTop = top;
  }, [ready, key]);

  const saveScroll = useCallback(() => {
    const el = getScrollElement(anchorRef.current);
    if (!el) return;
    try {
      sessionStorage.setItem(PREFIX + key, String(el.scrollTop));
    } catch {
      /* ignore */
    }
  }, [key]);

  return { anchorRef, saveScroll };
}
