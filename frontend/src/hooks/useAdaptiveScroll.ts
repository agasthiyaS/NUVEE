import { useEffect } from 'react';

const VERTICAL_MAX_SPEED = 15; // px per 60fps frame at extreme edge (~36% faster)
const HORIZONTAL_MAX_SPEED = 10.5; // px per 60fps frame at extreme edge
const LERP_FACTOR = 0.24; // crisper acceleration response inside active zone

function isTextInputElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable
  );
}

function getVerticalEdgeZone(height: number): number {
  return Math.max(64, Math.min(110, height * 0.1));
}

function getHorizontalEdgeZone(width: number): number {
  return Math.max(40, Math.min(80, width * 0.12));
}

function findScrollableParent(
  start: Element | null,
  axis: 'y' | 'x'
): HTMLElement | null {
  let node: Element | null = start;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node instanceof HTMLElement) {
      const style = window.getComputedStyle(node);
      if (axis === 'y') {
        const overflowY = style.overflowY;
        const canScrollY =
          (overflowY === 'auto' || overflowY === 'scroll') &&
          node.scrollHeight > node.clientHeight + 2;
        if (canScrollY) return node;
      } else {
        const overflowX = style.overflowX;
        const canScrollX =
          (overflowX === 'auto' || overflowX === 'scroll') &&
          node.scrollWidth > node.clientWidth + 2;
        if (canScrollX) return node;
      }
    }
    node = node.parentElement;
  }
  return null;
}

/**
 * Global Adaptive Scrolling for desktop fine-pointer devices.
 *
 * - Smoothly scrolls vertically when the cursor nears the top/bottom edge of
 *   the viewport or an active scrollable container (e.g. WANDER drawer, tables).
 * - Smoothly scrolls horizontally only inside genuinely scrollable horizontal
 *   containers (carousels, overflow tables), never on normal pages.
 * - Immediately stops when the cursor leaves the edge, loses focus, or enters
 *   a form input; disabled on touch-only devices and reduced-motion preferences.
 */
export function useAdaptiveScroll() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const finePointerQuery = window.matchMedia('(pointer: fine)');
    const reducedMotionQuery = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );

    if (!finePointerQuery.matches || reducedMotionQuery.matches) return;

    let rafId: number | null = null;
    let lastTimestamp = 0;
    let pointerActive = false;
    let pointerDown = false;
    let clientX = 0;
    let clientY = 0;
    let currentVelY = 0;
    let currentVelX = 0;
    let lastTarget: Element | null = null;

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      currentVelY = 0;
      currentVelX = 0;
      lastTimestamp = 0;
    };

    const tick = (timestamp: number) => {
      if (!pointerActive || pointerDown || reducedMotionQuery.matches) {
        stopLoop();
        return;
      }

      const dt = lastTimestamp ? Math.min(2, (timestamp - lastTimestamp) / 16.67) : 1;
      lastTimestamp = timestamp;

      // Determine vertical target: open dialog/drawer/scrollable container or window
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
      const hoveredEl =
        lastTarget && lastTarget.isConnected
          ? lastTarget
          : document.elementFromPoint(clientX, clientY);

      const isInsideDialog =
        dialog instanceof HTMLElement &&
        hoveredEl instanceof Node &&
        dialog.contains(hoveredEl);

      let targetVelY = 0;
      let verticalContainer: HTMLElement | null = null;

      if (isInsideDialog && dialog instanceof HTMLElement) {
        verticalContainer =
          findScrollableParent(hoveredEl, 'y') ??
          (dialog.scrollHeight > dialog.clientHeight + 2 ? dialog : null);
      } else if (!dialog) {
        verticalContainer = findScrollableParent(hoveredEl, 'y');
      }

      if (verticalContainer) {
        const rect = verticalContainer.getBoundingClientRect();
        const zone = getVerticalEdgeZone(rect.height);
        const distTop = clientY - rect.top;
        const distBottom = rect.bottom - clientY;

        if (distTop >= 0 && distTop < zone) {
          const ratio = 1 - distTop / zone;
          targetVelY = -Math.pow(ratio, 1.65) * VERTICAL_MAX_SPEED;
        } else if (distBottom >= 0 && distBottom < zone) {
          const ratio = 1 - distBottom / zone;
          targetVelY = Math.pow(ratio, 1.65) * VERTICAL_MAX_SPEED;
        }
      } else if (!dialog) {
        const vh = window.innerHeight;
        const zone = getVerticalEdgeZone(vh);

        if (clientY < zone) {
          const ratio = 1 - Math.max(0, clientY) / zone;
          targetVelY = -Math.pow(ratio, 1.65) * VERTICAL_MAX_SPEED;
        } else if (clientY > vh - zone) {
          const ratio = 1 - Math.max(0, vh - clientY) / zone;
          targetVelY = Math.pow(ratio, 1.65) * VERTICAL_MAX_SPEED;
        }
      }

      // Determine horizontal scroll ONLY inside genuinely overflowing containers
      let targetVelX = 0;
      const horizontalContainer = findScrollableParent(hoveredEl, 'x');
      if (horizontalContainer) {
        const rect = horizontalContainer.getBoundingClientRect();
        const zoneX = getHorizontalEdgeZone(rect.width);
        const distLeft = clientX - rect.left;
        const distRight = rect.right - clientX;

        if (distLeft >= 0 && distLeft < zoneX) {
          const ratio = 1 - distLeft / zoneX;
          targetVelX = -Math.pow(ratio, 1.65) * HORIZONTAL_MAX_SPEED;
        } else if (distRight >= 0 && distRight < zoneX) {
          const ratio = 1 - distRight / zoneX;
          targetVelX = Math.pow(ratio, 1.65) * HORIZONTAL_MAX_SPEED;
        }
      }

      // Stop immediately when cursor leaves active edge zone; smooth accel inside
      if (targetVelY === 0) {
        currentVelY = 0;
      } else {
        currentVelY += (targetVelY - currentVelY) * LERP_FACTOR;
      }

      if (targetVelX === 0) {
        currentVelX = 0;
      } else {
        currentVelX += (targetVelX - currentVelX) * LERP_FACTOR;
      }

      if (Math.abs(currentVelY) < 0.08) currentVelY = 0;
      if (Math.abs(currentVelX) < 0.08) currentVelX = 0;

      if (currentVelY !== 0) {
        if (verticalContainer) {
          verticalContainer.scrollTop += currentVelY * dt;
        } else {
          window.scrollBy({ top: currentVelY * dt, behavior: 'auto' });
        }
      }

      if (currentVelX !== 0 && horizontalContainer) {
        horizontalContainer.scrollLeft += currentVelX * dt;
      }

      // Keep running only while active near an edge or gliding to a stop
      if (
        targetVelY !== 0 ||
        targetVelX !== 0 ||
        currentVelY !== 0 ||
        currentVelX !== 0
      ) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
        lastTimestamp = 0;
      }
    };

    const ensureLoop = () => {
      if (rafId === null && pointerActive && !pointerDown) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (isTextInputElement(e.target)) {
        pointerActive = false;
        stopLoop();
        return;
      }
      clientX = e.clientX;
      clientY = e.clientY;
      lastTarget = e.target instanceof Element ? e.target : null;
      pointerActive = true;
      ensureLoop();
    };

    const handleMouseLeave = () => {
      pointerActive = false;
      stopLoop();
    };

    const handlePointerDown = () => {
      pointerDown = true;
      stopLoop();
    };

    const handlePointerUp = () => {
      pointerDown = false;
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        pointerActive = false;
        stopLoop();
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('blur', handleMouseLeave);
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopLoop();
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('blur', handleMouseLeave);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);
}
