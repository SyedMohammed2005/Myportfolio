import React, { createContext, useContext, useEffect, useRef, useCallback } from 'react';

interface SmoothScrollContextType {
  scrollToSection: (id: string, offset?: number) => void;
  scrollToTop: () => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextType | undefined>(undefined);

const hasScrollableParent = (target: EventTarget | null): boolean => {
  let node = target as HTMLElement | null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.hasAttribute('data-scroll-prevent')) {
      return true;
    }
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
};

export const SmoothScrollProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const rafIdRef = useRef<number | null>(null);
  const targetYRef = useRef<number>(0);
  const currentYRef = useRef<number>(0);
  const isAnimatingRef = useRef<boolean>(false);

  const stopAnimation = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    isAnimatingRef.current = false;
  }, []);

  useEffect(() => {
    currentYRef.current = window.scrollY;
    targetYRef.current = window.scrollY;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      return;
    }

    // Only apply JS wheel-smoothing on fine-pointer desktop devices so mobile touch
    // scrolling stays 100% hardware-composited with zero scroll-blocking listeners.
    const hasFinePointer = window.matchMedia('(pointer: fine)').matches;

    const animateWheel = () => {
      const diff = targetYRef.current - currentYRef.current;

      if (Math.abs(diff) < 0.5) {
        currentYRef.current = targetYRef.current;
        window.scrollTo(0, targetYRef.current);
        rafIdRef.current = null;
        isAnimatingRef.current = false;
        return;
      }

      currentYRef.current += diff * 0.14;
      window.scrollTo(0, currentYRef.current);
      rafIdRef.current = requestAnimationFrame(animateWheel);
    };

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (hasScrollableParent(e.target)) return;

      // Let high-frequency trackpad gestures scroll natively; smooth discrete mouse wheel ticks
      const isMouseWheel = e.deltaMode !== 0 || Math.abs(e.deltaY) >= 45;
      if (!isMouseWheel) return;

      e.preventDefault();

      const delta =
        e.deltaMode === 1
          ? e.deltaY * 32
          : e.deltaMode === 2
          ? e.deltaY * window.innerHeight
          : e.deltaY;

      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );

      if (!isAnimatingRef.current) {
        currentYRef.current = window.scrollY;
        targetYRef.current = window.scrollY;
      }

      targetYRef.current = Math.min(maxScroll, Math.max(0, targetYRef.current + delta));

      if (!isAnimatingRef.current) {
        isAnimatingRef.current = true;
        rafIdRef.current = requestAnimationFrame(animateWheel);
      }
    };

    const handleTouchStart = () => {
      // Immediately yield programmatic scroll if the user touches the screen on mobile
      if (isAnimatingRef.current) {
        stopAnimation();
      }
      currentYRef.current = window.scrollY;
      targetYRef.current = window.scrollY;
    };

    const handleNativeScroll = () => {
      if (!isAnimatingRef.current) {
        currentYRef.current = window.scrollY;
        targetYRef.current = window.scrollY;
      }
    };

    if (hasFinePointer) {
      window.addEventListener('wheel', handleWheel, { passive: false });
    }
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('scroll', handleNativeScroll, { passive: true });

    return () => {
      if (hasFinePointer) {
        window.removeEventListener('wheel', handleWheel);
      }
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('scroll', handleNativeScroll);
      stopAnimation();
    };
  }, [stopAnimation]);

  const animateToY = useCallback(
    (destinationY: number) => {
      stopAnimation();

      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const clampedTarget = Math.min(maxScroll, Math.max(0, destinationY));

      if (prefersReducedMotion) {
        window.scrollTo(0, clampedTarget);
        currentYRef.current = clampedTarget;
        targetYRef.current = clampedTarget;
        return;
      }

      const startY = window.scrollY;
      const distance = clampedTarget - startY;
      if (Math.abs(distance) < 1) return;

      const duration = Math.min(820, Math.max(420, Math.abs(distance) * 0.35));
      const startTime = performance.now();
      isAnimatingRef.current = true;

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        // Smooth quartic ease-out
        const eased = 1 - Math.pow(1 - progress, 4);
        const nextY = startY + distance * eased;

        currentYRef.current = nextY;
        targetYRef.current = nextY;
        window.scrollTo(0, nextY);

        if (progress < 1) {
          rafIdRef.current = requestAnimationFrame(step);
        } else {
          currentYRef.current = clampedTarget;
          targetYRef.current = clampedTarget;
          rafIdRef.current = null;
          isAnimatingRef.current = false;
        }
      };

      rafIdRef.current = requestAnimationFrame(step);
    },
    [stopAnimation]
  );

  const scrollToSection = useCallback(
    (id: string, offset = -80) => {
      const element = document.getElementById(id);
      if (!element) return;
      const elementTop = element.getBoundingClientRect().top + window.scrollY + offset;
      animateToY(elementTop);
    },
    [animateToY]
  );

  const scrollToTop = useCallback(() => {
    animateToY(0);
  }, [animateToY]);

  return (
    <SmoothScrollContext.Provider value={{ scrollToSection, scrollToTop }}>
      {children}
    </SmoothScrollContext.Provider>
  );
};

export const useSmoothScroll = () => {
  const context = useContext(SmoothScrollContext);
  if (!context) {
    throw new Error('useSmoothScroll must be used within a SmoothScrollProvider');
  }
  return context;
};
