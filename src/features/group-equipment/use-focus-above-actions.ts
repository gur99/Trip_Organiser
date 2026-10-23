"use client";

import { useCallback, useRef } from "react";

/** Space kept between the focused field and the sticky action bar. */
const GAP = 8;

/**
 * Keeps the focused field of a sheet above its sticky action bar. Browsers treat a
 * field behind a sticky bar as visible and do not scroll it, and on phones the
 * keyboard opens (and shrinks the viewport) only after the field gets focus. So on
 * focus and on every resize, if the focused element ends below the bar's top edge,
 * the sheet scrolls just enough to bring it above. Returns a callback ref for the
 * sheet's content element (inside the scrolling dialog); dialogs mount their content
 * in a portal, so listeners are attached when that element appears.
 */
export function useFocusAboveActions<T extends HTMLElement>() {
  const cleanup = useRef<(() => void) | null>(null);

  return useCallback((root: T | null) => {
    cleanup.current?.();
    cleanup.current = null;
    if (!root) return;

    const reveal = () => {
      const focused = document.activeElement;
      if (!(focused instanceof HTMLElement) || !root.contains(focused)) return;
      const bar = root.querySelector<HTMLElement>(
        '[data-slot="dialog-footer"]',
      );
      const scroller = root.closest<HTMLElement>(
        '[data-slot="dialog-content"]',
      );
      if (!bar || !scroller || bar.contains(focused)) return;
      const overlap =
        focused.getBoundingClientRect().bottom -
        bar.getBoundingClientRect().top +
        GAP;
      if (overlap > 0) scroller.scrollTop += overlap;
    };
    const later = () => requestAnimationFrame(reveal);

    // A resize event can arrive before the sheet's dvh-based height has settled
    // (and keyboards animate in over several frames), so the sheet's own size
    // changes are watched as well.
    const scroller = root.closest<HTMLElement>('[data-slot="dialog-content"]');
    const resized = new ResizeObserver(later);
    if (scroller) resized.observe(scroller);

    root.addEventListener("focusin", later);
    window.addEventListener("resize", later);
    window.visualViewport?.addEventListener("resize", later);
    cleanup.current = () => {
      resized.disconnect();
      root.removeEventListener("focusin", later);
      window.removeEventListener("resize", later);
      window.visualViewport?.removeEventListener("resize", later);
    };
  }, []);
}
