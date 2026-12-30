import { useEffect, useRef, useState } from 'react';

export type InputMode = 'keyboard' | 'touch';

const SYNTHETIC_MOUSE_GUARD_MS = 900;
const KEYBOARD_SWITCH_DELAY_MS = 450;
const MIN_MOUSE_MOVE_PX = 6;

/**
 * Detects real touchscreen input vs. keyboard/mouse input at runtime.
 * - Switches immediately to 'touch' on genuine touch events.
 * - Guards against synthetic compatibility mouse events emitted after touch.
 * - Uses a short inactivity delay before switching back to 'keyboard' to avoid flickering.
 */
export function useInputMode(initialMode: InputMode = 'keyboard'): InputMode {
  const [mode, setMode] = useState<InputMode>(initialMode);
  const modeRef = useRef<InputMode>(initialMode);
  const lastTouchAtRef = useRef<number>(0);
  const pendingKeyboardTimerRef = useRef<number | null>(null);
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const clearPendingSwitch = () => {
      if (pendingKeyboardTimerRef.current !== null) {
        window.clearTimeout(pendingKeyboardTimerRef.current);
        pendingKeyboardTimerRef.current = null;
      }
    };

    const activateTouch = () => {
      lastTouchAtRef.current = performance.now();
      clearPendingSwitch();
      if (modeRef.current !== 'touch') {
        modeRef.current = 'touch';
        setMode('touch');
      }
    };

    const scheduleKeyboard = (immediate = false) => {
      const now = performance.now();
      if (now - lastTouchAtRef.current < SYNTHETIC_MOUSE_GUARD_MS) {
        return;
      }
      if (modeRef.current === 'keyboard') {
        clearPendingSwitch();
        return;
      }
      if (immediate) {
        clearPendingSwitch();
        pendingKeyboardTimerRef.current = window.setTimeout(() => {
          pendingKeyboardTimerRef.current = null;
          if (performance.now() - lastTouchAtRef.current >= SYNTHETIC_MOUSE_GUARD_MS) {
            modeRef.current = 'keyboard';
            setMode('keyboard');
          }
        }, 180);
        return;
      }
      if (pendingKeyboardTimerRef.current !== null) {
        return;
      }
      pendingKeyboardTimerRef.current = window.setTimeout(() => {
        pendingKeyboardTimerRef.current = null;
        if (performance.now() - lastTouchAtRef.current >= SYNTHETIC_MOUSE_GUARD_MS) {
          modeRef.current = 'keyboard';
          setMode('keyboard');
        }
      }, KEYBOARD_SWITCH_DELAY_MS);
    };

    const onTouchStart = () => {
      activateTouch();
    };

    const onTouchMove = () => {
      activateTouch();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        activateTouch();
      } else if (e.pointerType === 'mouse') {
        scheduleKeyboard(true);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        activateTouch();
        return;
      }
      if (e.pointerType !== 'mouse') return;

      const prev = lastMousePosRef.current;
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
      if (!prev) return;

      const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
      if (dist >= MIN_MOUSE_MOVE_PX) {
        scheduleKeyboard(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      // Ignore synthetic OS/browser key events emitted right after touch
      scheduleKeyboard(true);
    };

    const onWheel = () => {
      scheduleKeyboard(false);
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true, capture: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
    window.addEventListener('keydown', onKeyDown, { passive: true, capture: true });
    window.addEventListener('wheel', onWheel, { passive: true, capture: true });

    return () => {
      clearPendingSwitch();
      window.removeEventListener('touchstart', onTouchStart, { capture: true });
      window.removeEventListener('touchmove', onTouchMove, { capture: true });
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      window.removeEventListener('pointermove', onPointerMove, { capture: true });
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('wheel', onWheel, { capture: true });
    };
  }, []);

  return mode;
}
