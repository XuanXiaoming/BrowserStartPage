"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  MAX_CUSTOM_PINS,
  MAX_PINNED,
  applyEdits,
  createCustomBookmark,
  decorateBookmarks,
  orderBookmarks,
  type Bookmark,
  type BookmarkEdit,
} from "@/lib/bookmarks";
import {
  createFolder as createChromeFolder,
  deleteBookmark as deleteChromeBookmark,
  deleteFolder as deleteChromeFolder,
  moveBookmark as moveChromeBookmark,
  moveBookmarkToFolder as moveChromeBookmarkToFolder,
  moveFolder as moveChromeFolder,
  renameFolder as renameChromeFolder,
  rootChromeId,
  updateBookmark as updateChromeBookmark,
  type BookmarksFolder,
} from "@/lib/api";
import {
  loadCategory,
  loadCustomPins,
  loadDeleteConfirm,
  loadEdits,
  loadFont,
  loadOrder,
  loadPinned,
  readStore,
  saveCustomPins,
  STORE_DEFAULT,
  STORE_DELETE_CONFIRM,
  STORE_EDITS,
  STORE_FONT,
  STORE_ORDER,
  STORE_PINS,
  writeStore,
} from "@/lib/storage";
import {
  DEFAULT_FONT_LABEL,
  applyFontFamily,
  clearFontLinks,
  normalizeFontName,
  resolveFont,
} from "@/lib/fonts";
import { normalizeUrl } from "@/lib/utils";
import { useChromeBookmarks } from "@/hooks/useChromeBookmarks";
import { BookmarkSection } from "./BookmarkSection";
import { Clock } from "./Clock";
import { DeleteDropZone } from "./DeleteDropZone";
import { PinMenu } from "./PinMenu";
import { SearchBar } from "./SearchBar";
import { ThemeToggle } from "./ThemeToggle";
import { Toast } from "./Toast";

const DEFAULT_CATEGORY = "bar";

type DeleteTarget =
  | { kind: "bookmark"; item: Bookmark }
  | { kind: "folder"; folder: BookmarksFolder };

export function StartPage() {
  const { snapshot, error, loading, retry } = useChromeBookmarks();
  const [edits, setEdits] = useState<Record<string, BookmarkEdit>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const [pinsReady, setPinsReady] = useState(false);
  const pinsInitialized = useRef(false);
  // defaultCategory 是「刷新后默认打开」的持久化设置；
  // category 只是当前这次浏览的临时筛选，点右侧 tab 不会改默认值。
  const [defaultCategory, setDefaultCategory] = useState(DEFAULT_CATEGORY);
  const [category, setCategory] = useState(DEFAULT_CATEGORY);
  const [customPins, setCustomPins] = useState<Bookmark[]>([]);
  const [customReady, setCustomReady] = useState(false);
  const [dragItem, setDragItem] = useState<Bookmark | null>(null);
  const [dragFolder, setDragFolder] = useState<BookmarksFolder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteEnabled, setConfirmDeleteEnabled] = useState(true);
  const [fontName, setFontName] = useState<string | null>(null);
  const [fontDraft, setFontDraft] = useState(DEFAULT_FONT_LABEL);
  const [fontBusy, setFontBusy] = useState(false);
  const [fontInvalid, setFontInvalid] = useState(false);
  const [removingFolderId, setRemovingFolderId] = useState<string | null>(null);
  const [toastText, setToastText] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<number | null>(null);
  const fontRequest = useRef(0);
  const fontInvalidTimer = useRef<number | null>(null);
  const fontPreviewTimer = useRef<number | null>(null);
  const fontCancel = useRef(false);
  const pendingMove = useRef<{ dragId: string; targetId: string; before: boolean } | null>(null);
  const deleteRequestRef = useRef(false);

  useEffect(() => {
    setConfirmDeleteEnabled(loadDeleteConfirm());
  }, []);

  // 上次使用的字体在页面打开时恢复；本机不可用时会再尝试 Google Fonts。
  useEffect(() => {
    const saved = loadFont();
    if (!saved) return;
    const request = ++fontRequest.current;
    setFontName(saved);
    setFontDraft(saved);
    void resolveFont(saved).then((resolved) => {
      if (request !== fontRequest.current) return;
      if (resolved) {
        if (resolved.source === "local") clearFontLinks();
        applyFontFamily(resolved.family);
        setFontName(resolved.family);
        setFontDraft(resolved.family);
        if (resolved.family !== saved) writeStore(STORE_FONT, resolved.family);
        return;
      }
      applyFontFamily(null);
      clearFontLinks();
      setFontName(null);
      setFontDraft(DEFAULT_FONT_LABEL);
      writeStore(STORE_FONT, "");
    });
    return () => {
      fontRequest.current += 1;
    };
  }, []);

  const bookmarks = useMemo(
    () => applyEdits(decorateBookmarks(snapshot?.items ?? []), edits),
    [snapshot, edits],
  );
  const orderedBookmarks = useMemo(() => orderBookmarks(bookmarks, order), [bookmarks, order]);
  const folders = snapshot?.folders ?? [];
  const groups = snapshot?.groups ?? [];
  const hasGroup = useCallback(
    (id: string) => groups.some((group) => group.id === id),
    [groups],
  );
  const fallbackCategory = groups[0]?.id ?? DEFAULT_CATEGORY;
  const effectiveCategory = hasGroup(category) ? category : fallbackCategory;
  const effectiveDefault = hasGroup(defaultCategory) ? defaultCategory : fallbackCategory;
  const pinnedIds = useMemo(() => Array.from(pinned), [pinned]);

  // 首屏之后读取 localStorage，保证服务端与客户端首帧一致（不会 hydration mismatch）。
  useEffect(() => {
    const savedDefault = loadCategory();
    setEdits(loadEdits());
    setOrder(loadOrder());
    setCustomPins(loadCustomPins());
    setCustomReady(true);
    setDefaultCategory(savedDefault);
    // 刷新时按「默认分类」打开；之后点右侧 tab 只改 category。
    setCategory(savedDefault);
  }, []);

  // 首次拿到快照后再合并置顶：先读本地记录，缺失时才自动置顶前 10 个。
  // 置顶初始化只做一次，避免 StrictMode 双执行 / 快照刷新把已有置顶覆盖掉。
  useEffect(() => {
    if (!snapshot || snapshot.items.length === 0 || !customReady || pinsInitialized.current) return;
    pinsInitialized.current = true;
    const validIds = new Set(snapshot.items.map((item) => item.id));
    // 自定义置顶与 Chrome 书签共享 10 个名额，首次自动置顶也要扣掉自定义占用。
    const capacity = Math.max(0, MAX_PINNED - customPins.length);
    const stored = loadPinned();
    let next = Array.from(stored)
      .filter((id) => validIds.has(id))
      .slice(0, capacity);
    if (stored.size === 0 && readStore(STORE_PINS) === null && snapshot.items.length > 0) {
      next = snapshot.items.slice(0, capacity).map((item) => item.id);
    }
    writeStore(STORE_PINS, JSON.stringify(next));
    setPinned(new Set(next));
    setPinsReady(true);
  }, [customPins.length, customReady, snapshot]);

  // 后续 Chrome 书签变化时，只清理已经失效的置顶与编辑记录。
  useEffect(() => {
    if (!snapshot || !pinsReady) return;
    const validIds = new Set(snapshot.items.map((item) => item.id));

    setPinned((previous) => {
      const valid = Array.from(previous).filter((id) => validIds.has(id)).slice(0, MAX_PINNED);
      if (valid.length === previous.size && valid.every((id) => previous.has(id))) return previous;
      writeStore(STORE_PINS, JSON.stringify(valid));
      return new Set(valid);
    });

    setEdits((previous) => {
      const next = Object.fromEntries(
        Object.entries(previous).filter(([id]) => validIds.has(id)),
      ) as Record<string, BookmarkEdit>;
      if (Object.keys(next).length === Object.keys(previous).length) return previous;
      writeStore(STORE_EDITS, JSON.stringify(next));
      return next;
    });
  }, [pinsReady, snapshot]);

  // 默认 tab 对应的 Chrome 根目录不存在时回到第一个根；当前临时筛选失效也一样。
  useEffect(() => {
    if (!snapshot) return;
    if (!hasGroup(defaultCategory)) {
      setDefaultCategory(fallbackCategory);
      setCategory(fallbackCategory);
      writeStore(STORE_DEFAULT, fallbackCategory);
      return;
    }
    if (!hasGroup(category)) setCategory(fallbackCategory);
  }, [category, defaultCategory, fallbackCategory, hasGroup, snapshot]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
      if (fontInvalidTimer.current !== null) window.clearTimeout(fontInvalidTimer.current);
    };
  }, []);

  const markFontInvalid = () => {
    setFontInvalid(true);
    if (fontInvalidTimer.current !== null) window.clearTimeout(fontInvalidTimer.current);
    fontInvalidTimer.current = window.setTimeout(() => {
      fontInvalidTimer.current = null;
      setFontInvalid(false);
    }, 1400);
  };

  const resetFont = () => {
    if (fontPreviewTimer.current !== null) {
      window.clearTimeout(fontPreviewTimer.current);
      fontPreviewTimer.current = null;
    }
    fontRequest.current += 1;
    setFontBusy(false);
    applyFontFamily(null);
    clearFontLinks();
    setFontName(null);
    setFontDraft(DEFAULT_FONT_LABEL);
    writeStore(STORE_FONT, "");
  };

  // 输入到可用的本机/网络字体后自动预览并保存，不需要用户再额外点一次应用。
  const scheduleFontPreview = (raw: string) => {
    if (fontPreviewTimer.current !== null) {
      window.clearTimeout(fontPreviewTimer.current);
      fontPreviewTimer.current = null;
    }
    const name = normalizeFontName(raw);
    if (!name) return;
    fontPreviewTimer.current = window.setTimeout(() => {
      fontPreviewTimer.current = null;
      const request = ++fontRequest.current;
      setFontBusy(true);
      void resolveFont(name).then((resolved) => {
        if (request !== fontRequest.current) return;
        setFontBusy(false);
        if (!resolved) return;
        if (resolved.source === "local") clearFontLinks();
        applyFontFamily(resolved.family);
        setFontName(resolved.family);
        setFontInvalid(false);
        writeStore(STORE_FONT, resolved.family);
      });
    }, 420);
  };

  const commitFont = async () => {
    if (fontPreviewTimer.current !== null) {
      window.clearTimeout(fontPreviewTimer.current);
      fontPreviewTimer.current = null;
    }
    const raw = fontDraft.trim();
    if (!raw || raw === DEFAULT_FONT_LABEL) {
      resetFont();
      setFontInvalid(false);
      return;
    }
    const name = normalizeFontName(raw);
    if (!name) {
      resetFont();
      markFontInvalid();
      return;
    }
    if (name === fontName) {
      setFontDraft(name);
      setFontInvalid(false);
      return;
    }

    const request = ++fontRequest.current;
    setFontBusy(true);
    const resolved = await resolveFont(name);
    if (request !== fontRequest.current) return;
    setFontBusy(false);
    if (!resolved) {
      resetFont();
      markFontInvalid();
      return;
    }
    if (resolved.source === "local") clearFontLinks();
    applyFontFamily(resolved.family);
    setFontName(resolved.family);
    setFontDraft(resolved.family);
    setFontInvalid(false);
    writeStore(STORE_FONT, resolved.family);
  };

  const showToast = useCallback((message: string) => {
    setToastText(message);
    setToastVisible(true);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      toastTimer.current = null;
      setToastVisible(false);
    }, 2200);
  }, []);

  const changeCategory = (next: string) => {
    if (next === effectiveCategory || !hasGroup(next)) return;
    // 右侧 tab 只影响当前浏览，不写入「默认分类」。
    setCategory(next);
  };

  const changeDefaultCategory = (next: string) => {
    if (!hasGroup(next)) return;
    setDefaultCategory(next);
    setCategory(next);
    writeStore(STORE_DEFAULT, next);
  };

  const togglePin = (id: string) => {
    if (!bookmarks.some((item) => item.id === id)) return;
    if (pinned.has(id)) {
      const next = new Set(pinned);
      next.delete(id);
      setPinned(next);
      writeStore(STORE_PINS, JSON.stringify(Array.from(next)));
      return;
    }
    if (pinned.size + customPins.length >= MAX_PINNED) {
      showToast(`置顶最多 ${MAX_PINNED} 个（含自定义），先取消一个再添加`);
      return;
    }
    const next = new Set(pinned);
    next.add(id);
    setPinned(next);
    writeStore(STORE_PINS, JSON.stringify(Array.from(next)));
  };

  const addCustomPin = (name: string, url: string): boolean => {
    const normalized = normalizeUrl(url);
    const trimmed = name.trim();
    if (!normalized) return false;
    if (pinned.size + customPins.length >= MAX_PINNED) {
      showToast(`置顶最多 ${MAX_PINNED} 个（含自定义），先取消一个再添加`);
      return false;
    }
    if (customPins.length >= MAX_CUSTOM_PINS) {
      showToast(`自定义置顶最多 ${MAX_CUSTOM_PINS} 个`);
      return false;
    }
    let displayName = trimmed;
    if (!displayName) {
      try {
        displayName = new URL(normalized).hostname.replace(/^www\./, "");
      } catch {
        return false;
      }
    }
    const item = createCustomBookmark(displayName, normalized);
    const next = [...customPins, item];
    saveCustomPins(next);
    setCustomPins(next);
    showToast("已添加到置顶");
    return true;
  };

  const removeCustomPin = (id: string) => {
    const next = customPins.filter((item) => item.id !== id);
    saveCustomPins(next);
    setCustomPins(next);
    showToast("已移除自定义置顶");
  };

  const performDelete = async (target: DeleteTarget, fromModal: boolean) => {
    setDeleting(true);
    setDeleteError("");
    try {
      if (target.kind === "folder") {
        const folder = target.folder;
        // 先收起确认框，让文件夹的“收拢”动画可见，再真正删除 Chrome 数据。
        setDeleteTarget(null);
        setRemovingFolderId(folder.id);
        try {
          await new Promise((resolve) => window.setTimeout(resolve, 340));
          await deleteChromeFolder(folder.chromeId);
          showToast(`已删除文件夹「${folder.name}」`);
          retry();
        } finally {
          setRemovingFolderId(null);
        }
        return;
      }

      const item = target.item;
      if (!item.chromeId) {
        const message = "这件书签没有对应的 Chrome 记录，无法删除。";
        setDeleteError(message);
        if (!fromModal) showToast(message);
        return;
      }
      await deleteChromeBookmark(item.chromeId);
      setPinned((previous) => {
        if (!previous.has(item.id)) return previous;
        const next = new Set(previous);
        next.delete(item.id);
        writeStore(STORE_PINS, JSON.stringify(Array.from(next)));
        return next;
      });
      setDeleteTarget(null);
      showToast("已从 Chrome 书签中删除");
      retry();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "删除失败，请稍后重试。";
      setDeleteError(message);
      showToast(message);
    } finally {
      setDeleting(false);
    }
  };

  const requestDelete = (target: DeleteTarget) => {
    deleteRequestRef.current = true;
    setDeleteError("");
    if (!confirmDeleteEnabled) {
      void performDelete(target, false);
      return;
    }
    setDeleteTarget(target);
  };

  const confirmDelete = () => {
    if (!deleteTarget || deleting) return;
    void performDelete(deleteTarget, true);
  };

  useEffect(() => {
    if (!deleteTarget) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleting) {
        setDeleteTarget(null);
        setDeleteError("");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [deleteTarget, deleting]);

  const saveEdit = (id: string, name: string, url: string): boolean => {
    const normalized = normalizeUrl(url);
    const trimmed = name.trim();
    if (!trimmed || !normalized) return false;
    const target = bookmarks.find((item) => item.id === id);
    const previous = edits;
    const next = { ...edits, [id]: { name: trimmed, url: normalized } };
    writeStore(STORE_EDITS, JSON.stringify(next));
    setEdits(next);

    if (target?.chromeId) {
      void updateChromeBookmark(target.chromeId, trimmed, normalized)
        .then(() => retry())
        .catch((caught) => {
          setEdits(previous);
          writeStore(STORE_EDITS, JSON.stringify(previous));
          showToast(caught instanceof Error ? caught.message : "Chrome 书签更新失败");
        });
    }
    return true;
  };

  /**
   * Drag uses the full visible-by-order list, so reordering inside a category
   * also preserves the relative order of bookmarks hidden by the filter.
   */
  const moveBookmark = useCallback(
    (dragId: string, targetId: string, before: boolean) => {
      if (dragId === targetId) return;
      const ids = orderedBookmarks.map((item) => item.id);
      const sourceIndex = ids.indexOf(dragId);
      const targetIndex = ids.indexOf(targetId);
      if (sourceIndex < 0 || targetIndex < 0) return;
      const [moved] = ids.splice(sourceIndex, 1);
      let insertIndex = ids.indexOf(targetId);
      if (!before) insertIndex += 1;
      ids.splice(insertIndex, 0, moved);
      // Browsers keep the same order if the pointer stays on the same side;
      // avoid a storage write / re-render in that case.
      if (ids.join("\u0000") === orderedBookmarks.map((item) => item.id).join("\u0000")) return;
      setOrder(ids);
      writeStore(STORE_ORDER, JSON.stringify(ids));
      pendingMove.current = { dragId, targetId, before };
    },
    [orderedBookmarks],
  );

  // 拖动过程中只改本地顺序；松手后一次性写回 Chrome，避免每个 dragover 都调用 API。
  const commitMove = useCallback(
    async (pending: { dragId: string; targetId: string; before: boolean }) => {
      const dragged = bookmarks.find((item) => item.id === pending.dragId);
      const target = bookmarks.find((item) => item.id === pending.targetId);
      if (!dragged?.chromeId || !target?.chromeId) return;

      const parentChromeId = target.folderId
        ? folders.find((folder) => folder.id === target.folderId)?.chromeId
        : rootChromeId(target.groupId);
      if (!parentChromeId) return;

      const children = await chrome.bookmarks.getChildren(parentChromeId);
      const sourceIndex = children.findIndex((node) => node.id === dragged.chromeId);
      const targetIndex = children.findIndex((node) => node.id === target.chromeId);
      if (targetIndex < 0) return;

      // Chrome 的 index 是插入位置，按原列表计算；往下移时不要提前减一。
      // 例如 [A, B, C] 把 A 移到 C 后面应传 index=3，传 2 会原地不动。
      const index = targetIndex + (pending.before ? 0 : 1);
      if (sourceIndex === index) return;
      await moveChromeBookmark(dragged.chromeId, parentChromeId, index);
      retry();
    },
    [bookmarks, folders, retry],
  );

  const handleDragStateChange = useCallback(
    (item: Bookmark | null) => {
      setDragItem(item);
      if (item) {
        deleteRequestRef.current = false;
        return;
      }
      const pending = pendingMove.current;
      pendingMove.current = null;
      if (!pending) return;
      void commitMove(pending).catch((caught) => {
        showToast(caught instanceof Error ? caught.message : "Chrome 书签位置保存失败");
      });
    },
    [commitMove, showToast],
  );

  const renameFolder = useCallback(
    async (folder: BookmarksFolder, name: string) => {
      const trimmed = name.trim();
      if (!trimmed || trimmed === folder.name) return;
      try {
        await renameChromeFolder(folder.chromeId, trimmed);
        showToast("文件夹已重命名");
        retry();
      } catch (caught) {
        showToast(caught instanceof Error ? caught.message : "文件夹重命名失败");
      }
    },
    [retry, showToast],
  );

  const moveToFolder = useCallback(
    async (bookmarkId: string, folderId: string) => {
      const item = bookmarks.find((entry) => entry.id === bookmarkId);
      const folder = folders.find((entry) => entry.id === folderId);
      if (!item?.chromeId || !folder?.chromeId) return;
      // 拖入文件夹优先于“插入到某张卡片前后”的待提交排序。
      pendingMove.current = null;
      setDragItem(null);
      try {
        await moveChromeBookmarkToFolder(item.chromeId, folder.chromeId);
        showToast(`已移动到「${folder.name}」`);
        retry();
      } catch (caught) {
        showToast(caught instanceof Error ? caught.message : "移动书签到文件夹失败");
      }
    },
    [bookmarks, folders, retry, showToast],
  );

  const moveOutOfFolder = useCallback(
    async (item: Bookmark, folder: BookmarksFolder) => {
      if (!item.chromeId || !folder.chromeId) return;
      const parentChromeId = folder.parentId ?? rootChromeId(folder.groupId);
      if (!parentChromeId) return;
      const willRemove = folder.count === 1;
      if (willRemove) setRemovingFolderId(folder.id);
      try {
        await moveChromeBookmarkToFolder(item.chromeId, parentChromeId);
        // 最后一个书签离开后，文件夹已经空了：等卡片收拢动画结束再删。
        if (willRemove) {
          await new Promise((resolve) => window.setTimeout(resolve, 340));
          await deleteChromeFolder(folder.chromeId);
          showToast("已移出最后一个书签，并删除空文件夹");
        } else {
          showToast("已移出文件夹");
        }
        retry();
      } catch (caught) {
        showToast(caught instanceof Error ? caught.message : "移出文件夹失败");
        retry();
      } finally {
        if (willRemove) setRemovingFolderId(null);
      }
    },
    [retry, showToast],
  );

  const dropOutOfFolder = useCallback(
    (item: Bookmark, folder: BookmarksFolder) => {
      if (deleteRequestRef.current) {
        deleteRequestRef.current = false;
        pendingMove.current = null;
        return;
      }
      const pending = pendingMove.current;
      pendingMove.current = null;
      setDragItem(null);
      if (pending) {
        void commitMove(pending).catch((caught) => {
          showToast(caught instanceof Error ? caught.message : "Chrome 书签位置保存失败");
        });
        return;
      }
      void moveOutOfFolder(item, folder);
    },
    [commitMove, moveOutOfFolder, showToast],
  );

  const moveFolderOutOfFolder = useCallback(
    async (folder: BookmarksFolder, parentFolder: BookmarksFolder) => {
      if (!folder.chromeId) return;
      const parentChromeId = parentFolder.parentId ?? rootChromeId(parentFolder.groupId);
      if (!parentChromeId) return;
      try {
        await moveChromeFolder(folder.chromeId, parentChromeId);
        showToast(`已将「${folder.name}」移出「${parentFolder.name}」`);
        retry();
      } catch (caught) {
        showToast(caught instanceof Error ? caught.message : "移出文件夹失败");
      }
    },
    [retry, showToast],
  );

  const createFolderFromBookmarks = useCallback(
    async (dragId: string, targetId: string) => {
      const dragged = bookmarks.find((entry) => entry.id === dragId);
      const target = bookmarks.find((entry) => entry.id === targetId);
      if (!dragged?.chromeId || !target?.chromeId) return null;

      const parentChromeId = target.folderId
        ? folders.find((folder) => folder.id === target.folderId)?.chromeId
        : rootChromeId(target.groupId);
      if (!parentChromeId) return null;

      const parentKey = target.folderId ?? target.groupId;
      const siblings = new Set(
        folders
          .filter((folder) => (folder.parentId ?? folder.groupId) === parentKey)
          .map((folder) => folder.name),
      );
      let name = "新建文件夹";
      let suffix = 2;
      while (siblings.has(name)) {
        name = `新建文件夹 ${suffix}`;
        suffix += 1;
      }

      pendingMove.current = null;
      setDragItem(null);
      try {
        const folderId = await createChromeFolder(name, parentChromeId);
        await moveChromeBookmarkToFolder(dragged.chromeId, folderId);
        await moveChromeBookmarkToFolder(target.chromeId, folderId);
        showToast(`已新建「${name}」并移入 2 个书签`);
        retry();
        return folderId;
      } catch (caught) {
        showToast(caught instanceof Error ? caught.message : "新建文件夹失败");
        return null;
      }
    },
    [bookmarks, folders, retry, showToast],
  );

  const updatedAt = snapshot
    ? new Date(snapshot.updatedAt).toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "--:--";

  return (
    <>
      <div className="page" style={{ paddingBottom: 10 }}>
        <header className="topbar">
          <PinMenu
            bookmarks={orderedBookmarks}
            pinnedIds={pinnedIds}
            customPins={customPins}
            onUnpin={togglePin}
            onAddCustom={addCustomPin}
            onRemoveCustom={removeCustomPin}
          />
          <SearchBar />
          <div className="tools">
            <ThemeToggle />
            <Clock />
          </div>
        </header>

        <main>
          <h1 id="pageTitle" className="sr-only">
            快捷启动页
          </h1>
          <BookmarkSection
            bookmarks={orderedBookmarks}
            groups={groups}
            folders={folders}
            category={effectiveCategory}
            defaultCategory={effectiveDefault}
            pinned={pinned}
            loading={loading}
            error={error}
            onRetry={retry}
            onCategoryChange={changeCategory}
            onDefaultChange={changeDefaultCategory}
            onTogglePin={togglePin}
            onSave={saveEdit}
            onMove={moveBookmark}
            onDragStateChange={handleDragStateChange}
            onFolderDragStateChange={(folder) => {
              if (folder) deleteRequestRef.current = false;
              setDragFolder(folder);
            }}
            onMoveToFolder={moveToFolder}
            onCreateFolder={createFolderFromBookmarks}
            onDropOutOfFolder={dropOutOfFolder}
            onMoveFolderOutOfFolder={moveFolderOutOfFolder}
            onRenameFolder={renameFolder}
            removingFolderId={removingFolderId}
          />
        </main>

        <footer className="footer">
          <span>
            共 <span id="totalCount">{snapshot?.count ?? 0}</span> 个书签
            {snapshot ? (
              <>
                {" "}· 更新于 {updatedAt}
              </>
            ) : (
              " · 正在读取…"
            )}
          </span>
          <div className="footer-tools">
            <label
              className="font-switch"
              title="输入本机字体或 Google Fonts 字体名，例如 微软雅黑、霞鹜新晰黑、Noto Sans SC；回车或移出焦点后应用"
            >
              <input
                className={fontInvalid ? "font-switch-input is-invalid" : "font-switch-input"}
                value={fontDraft}
                aria-label="网页字体"
                aria-busy={fontBusy}
                autoComplete="off"
                spellCheck={false}
                maxLength={60}
                onChange={(event) => {
                  const next = event.target.value;
                  setFontDraft(next);
                  if (fontInvalid) setFontInvalid(false);
                  scheduleFontPreview(next);
                }}
                onFocus={(event) => event.currentTarget.select()}
                onBlur={() => {
                  if (fontCancel.current) {
                    fontCancel.current = false;
                    return;
                  }
                  void commitFont();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.currentTarget.blur();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    if (fontPreviewTimer.current !== null) {
                      window.clearTimeout(fontPreviewTimer.current);
                      fontPreviewTimer.current = null;
                    }
                    fontCancel.current = true;
                    fontRequest.current += 1;
                    setFontBusy(false);
                    setFontDraft(fontName ?? DEFAULT_FONT_LABEL);
                    setFontInvalid(false);
                    event.currentTarget.blur();
                  }
                }}
              />
            </label>
            <label className="footer-confirm" title="删除书签或文件夹前先弹出确认">
              <input
                type="checkbox"
                role="switch"
                checked={confirmDeleteEnabled}
                onChange={(event) => {
                  const next = event.target.checked;
                  setConfirmDeleteEnabled(next);
                  writeStore(STORE_DELETE_CONFIRM, next ? "1" : "0");
                }}
              />
              <span className="footer-confirm-track" aria-hidden="true">
                <span />
              </span>
              <span>删除确认</span>
            </label>
          </div>
        </footer>
      </div>
      <DeleteDropZone
        active={Boolean(dragItem || dragFolder) && !deleteTarget}
        itemName={dragFolder?.name ?? dragItem?.name}
        kind={dragFolder ? "folder" : "bookmark"}
        onRequestDelete={() => {
          if (dragFolder) requestDelete({ kind: "folder", folder: dragFolder });
          else if (dragItem) requestDelete({ kind: "bookmark", item: dragItem });
        }}
      />
      {deleteTarget && typeof document !== "undefined"
        ? createPortal(
            <div
              className="modal-layer"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !deleting) {
                  setDeleteTarget(null);
                  setDeleteError("");
                }
              }}
            >
              <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="deleteTitle">
                <div className="modal-kicker">同步删除</div>
                <h2 id="deleteTitle">
                  {deleteTarget.kind === "folder" ? "从 Chrome 中删除文件夹？" : "从 Chrome 书签中删除？"}
                </h2>
                <p className="modal-name">
                  {deleteTarget.kind === "folder" ? deleteTarget.folder.name : deleteTarget.item.name}
                </p>
                <p className="modal-url">
                  {deleteTarget.kind === "folder"
                    ? `${deleteTarget.folder.count} 个书签 · ${deleteTarget.folder.path}`
                    : deleteTarget.item.url}
                </p>
                <p className="modal-note">
                  {deleteTarget.kind === "folder"
                    ? `确认后会删除这个文件夹及其中 ${deleteTarget.folder.count} 个书签，并同步到已登录 Chrome 的设备。此操作不可撤销。`
                    : "确认后会从 Chrome 书签中删除这一条，并立即同步到已登录 Chrome 的设备。"}
                </p>
                {deleteError ? <p className="modal-error">{deleteError}</p> : null}
                <div className="modal-actions">
                  <button
                    type="button"
                    className="modal-cancel"
                    disabled={deleting}
                    onClick={() => {
                      setDeleteTarget(null);
                      setDeleteError("");
                    }}
                  >
                    取消
                  </button>
                  <button type="button" className="modal-danger" disabled={deleting} onClick={confirmDelete}>
                    {deleting ? "正在删除…" : "确认删除"}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      <Toast text={toastText} visible={toastVisible} />
    </>
  );
}
