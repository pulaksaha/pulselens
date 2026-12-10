import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setReduced(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return reduced;
}

export function useInView(ref: RefObject<HTMLElement | null>, threshold = 0.08): boolean {
  const reducedMotion = usePrefersReducedMotion();
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (reducedMotion || inView) return;
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin: '0px 0px -24px 0px' },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, threshold, reducedMotion, inView]);

  return reducedMotion || inView;
}

export function useAnimatedNumber(
  target: number | null | undefined,
  durationMs = 750,
  active = true,
): number | null {
  const reducedMotion = usePrefersReducedMotion();
  const isValid = typeof target === 'number' && Number.isFinite(target);
  const [animState, setAnimState] = useState<{ target: number; value: number } | null>(null);

  useEffect(() => {
    if (!isValid || target === null || target === undefined) return;
    if (reducedMotion || !active || durationMs <= 0) return;

    let frameId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimState({ target, value: progress < 1 ? target * eased : target });
      if (progress < 1) {
        frameId = window.requestAnimationFrame(step);
      }
    };

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [target, isValid, durationMs, reducedMotion, active]);

  if (!isValid || target === null || target === undefined) return null;
  if (reducedMotion || !active || durationMs <= 0) return target;
  return animState && animState.target === target ? animState.value : 0;
}
