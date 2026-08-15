import { useEffect, useRef } from 'react';

type SwipeDirection = 'prev' | 'next';

/**
 * Horizontal swipe on a scrollable calendar surface.
 * Ignores mostly-vertical gestures so day-slot scrolling still works.
 */
export function useCalendarSwipe(
  elementRef: React.RefObject<HTMLElement | null>,
  onSwipe?: (direction: SwipeDirection) => void,
  enabled = true
) {
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;

  useEffect(() => {
    const el = elementRef.current;
    if (!el || !enabled || !onSwipeRef.current) return;

    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      tracking = true;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!tracking || e.changedTouches.length !== 1) {
        tracking = false;
        return;
      }
      tracking = false;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      // Require a clear horizontal swipe
      if (absX < 56 || absX < absY * 1.35) return;

      onSwipeRef.current?.(dx < 0 ? 'next' : 'prev');
    };

    const onTouchCancel = () => {
      tracking = false;
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [elementRef, enabled]);
}
