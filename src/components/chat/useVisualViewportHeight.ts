"use client";

import { useEffect } from "react";

/** Nearest ancestor (or the element itself) that really scrolls vertically, if any. */
function scrollableAncestor(start: Element | null): HTMLElement | null {
  for (let el = start; el && el !== document.body; el = el.parentElement) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    const overflowY = getComputedStyle(el).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return el;
  }
  return null;
}

/**
 * Keeps a `--vvh` CSS variable on <html> equal to the visual viewport height, and keeps the
 * page itself from moving, for as long as `enabled` is true.
 *
 * Full-height chat screens size their column with `h-[var(--vvh,100dvh)]`. When the on-screen
 * keyboard opens the visual viewport shrinks, so the column shrinks with it and the composer
 * stays above the keyboard with the newest messages visible. Android Chrome already resizes
 * the layout viewport for us (interactive-widget=resizes-content in app/layout.tsx); iOS
 * Safari never does. Left alone, iOS moves the whole page in two situations, and both look
 * broken on a screen that is meant to stay put:
 *
 *  1. Focusing a field: Safari pans the page to reveal it, then we shrink the column and the
 *     page snaps back. So a tap on a text field is focused here with `preventScroll`.
 *  2. Dragging with the keyboard up: the page is taller than what is visible, so any drag that
 *     an inner scroll area can't use pans the page instead. So those drags are cancelled.
 *
 * Resetting the page scroll stays as a fallback for anything that still gets through.
 * With no keyboard, `--vvh` simply equals 100dvh and none of this changes anything.
 */
export function useVisualViewportHeight(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;

    const update = () => {
      root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
      // Undo iOS panning the document so the column stays anchored at the top.
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };

    let startX = 0;
    let startY = 0;
    let moved = false;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      moved = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1 || !e.cancelable) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) moved = true;
      // Leave sideways drags alone (carousels, text selection handles).
      if (Math.abs(dx) > Math.abs(dy)) return;
      const scroller = scrollableAncestor(e.target as Element | null);
      if (!scroller) {
        e.preventDefault();
        return;
      }
      const atTop = scroller.scrollTop <= 0;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      // A drag past either end would be handed on to the page.
      if ((dy > 0 && atTop) || (dy < 0 && atBottom)) e.preventDefault();
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (moved || !e.cancelable) return;
      const target = e.target;
      const isField =
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement &&
          !["checkbox", "radio", "button", "submit", "range", "file"].includes(target.type));
      if (!isField || target.disabled || document.activeElement === target) return;
      // Focus it ourselves so Safari doesn't pan the page to reveal it; the column then
      // shrinks above the keyboard on its own.
      e.preventDefault();
      target.focus({ preventScroll: true });
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd, { passive: false });
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      root.style.removeProperty("--vvh");
    };
  }, [enabled]);
}
