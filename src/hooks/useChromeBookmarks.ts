import { useCallback, useEffect, useRef, useState } from "react";
import type { BookmarksSnapshot } from "@/lib/api";
import { fetchBookmarks, hasChromeBookmarks } from "@/lib/api";

interface BookmarksState {
  snapshot: BookmarksSnapshot | null;
  error: string;
  loading: boolean;
  connected: boolean;
  retry: () => void;
}

/**
 * 直接读取 chrome.bookmarks，不经过服务器。
 * Chrome 的 bookmarks 事件会合并成一次刷新，避免拖动时连续重建列表。
 */
export function useChromeBookmarks(): BookmarksState {
  const [snapshot, setSnapshot] = useState<BookmarksSnapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [nonce, setNonce] = useState(0);
  const generation = useRef(0);
  const debounceTimer = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    const current = ++generation.current;
    try {
      const data = await fetchBookmarks();
      if (current !== generation.current) return;
      setSnapshot(data);
      setError("");
      setConnected(true);
    } catch (cause) {
      if (current !== generation.current) return;
      setError(cause instanceof Error ? cause.message : "无法读取 Chrome 书签");
      setConnected(false);
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, []);

  const scheduleRefresh = useCallback(() => {
    if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current);
    debounceTimer.current = window.setTimeout(() => {
      debounceTimer.current = null;
      void refresh();
    }, 90);
  }, [refresh]);

  useEffect(() => {
    void refresh();
  }, [refresh, nonce]);

  useEffect(() => {
    if (!hasChromeBookmarks()) return;
    const events = [
      chrome.bookmarks.onCreated,
      chrome.bookmarks.onRemoved,
      chrome.bookmarks.onChanged,
      chrome.bookmarks.onMoved,
      chrome.bookmarks.onChildrenReordered,
      chrome.bookmarks.onImportEnded,
    ];
    const listener = () => scheduleRefresh();
    for (const event of events) event.addListener(listener);

    const onVisibility = () => {
      if (document.visibilityState === "visible") scheduleRefresh();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      for (const event of events) event.removeListener(listener);
      document.removeEventListener("visibilitychange", onVisibility);
      if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current);
    };
  }, [scheduleRefresh]);

  const retry = useCallback(() => setNonce((value) => value + 1), []);

  return { snapshot, error, loading, connected, retry };
}
