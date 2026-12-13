import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 复刻原页面的菜单开合节奏：
 * - 打开时先挂载（移除 hidden），下一帧再挂 is-open，让 CSS transition 生效；
 * - 关闭时先移除 is-open，等退场动画结束再卸载。
 */
export function useOpenTransition(exitMs = 220) {
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const exitTimer = useRef<number | null>(null);
  const frame = useRef<number | null>(null);

  const cancelFrame = useCallback(() => {
    if (frame.current !== null) {
      window.cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  }, []);

  const show = useCallback(() => {
    if (exitTimer.current !== null) {
      window.clearTimeout(exitTimer.current);
      exitTimer.current = null;
    }
    setMounted(true);
    cancelFrame();
    frame.current = window.requestAnimationFrame(() => {
      frame.current = window.requestAnimationFrame(() => {
        frame.current = null;
        setIsOpen(true);
      });
    });
  }, [cancelFrame]);

  const hide = useCallback(() => {
    cancelFrame();
    setIsOpen(false);
    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    exitTimer.current = window.setTimeout(() => {
      exitTimer.current = null;
      setMounted(false);
    }, exitMs);
  }, [cancelFrame, exitMs]);

  useEffect(() => {
    return () => {
      cancelFrame();
      if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    };
  }, [cancelFrame]);

  return { mounted, isOpen, show, hide };
}
