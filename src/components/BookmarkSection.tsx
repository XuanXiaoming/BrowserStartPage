"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from "react";
import { createPortal } from "react-dom";
import {
  buildBookmarkSearchIndex,
  searchBookmarks,
  type Bookmark,
} from "@/lib/bookmarks";
import type { BookmarksFolder, BookmarksGroup } from "@/lib/api";
import { classNames } from "@/lib/utils";
import { BookmarkCard } from "./BookmarkCard";
import { DefaultPicker, type CategoryOption } from "./DefaultPicker";
import { FolderCard } from "./FolderCard";
import { SearchIcon, XIcon } from "./icons";

interface BookmarkSectionProps {
  bookmarks: Bookmark[];
  groups: BookmarksGroup[];
  folders: BookmarksFolder[];
  category: string;
  defaultCategory: string;
  pinned: Set<string>;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onCategoryChange: (category: string) => void;
  onDefaultChange: (category: string) => void;
  onTogglePin: (id: string) => void;
  onSave: (id: string, name: string, url: string) => boolean;
  onMove: (dragId: string, targetId: string, before: boolean) => void;
  onDragStateChange: (item: Bookmark | null) => void;
  onFolderDragStateChange: (folder: BookmarksFolder | null) => void;
  onMoveToFolder: (bookmarkId: string, folderId: string) => void;
  onCreateFolder: (dragId: string, targetId: string) => Promise<string | null>;
  onDropOutOfFolder: (item: Bookmark, folder: BookmarksFolder) => void;
  onMoveFolderOutOfFolder: (folder: BookmarksFolder, parentFolder: BookmarksFolder) => void;
  onRenameFolder: (folder: BookmarksFolder, name: string) => void;
  removingFolderId: string | null;
}

type DropSide = "before" | "after";

const ROOT_BY_GROUP: Record<string, string> = {
  bar: "bookmark_bar",
  other: "other",
  synced: "synced",
};

const FALLBACK_OPTION: CategoryOption = { id: "bar", name: "书签栏", total: 0 };

export function BookmarkSection({
  bookmarks,
  groups,
  folders,
  category,
  defaultCategory,
  pinned,
  loading,
  error,
  onRetry,
  onCategoryChange,
  onDefaultChange,
  onTogglePin,
  onSave,
  onMove,
  onDragStateChange,
  onFolderDragStateChange,
  onMoveToFolder,
  onCreateFolder,
  onDropOutOfFolder,
  onMoveFolderOutOfFolder,
  onRenameFolder,
  removingFolderId,
}: BookmarkSectionProps) {
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; side: DropSide } | null>(null);
  const [folderCardDragId, setFolderCardDragId] = useState<string | null>(null);
  const [folderHoverId, setFolderHoverId] = useState<string | null>(null);
  const [folderDragId, setFolderDragId] = useState<string | null>(null);
  const [folderDropTarget, setFolderDropTarget] = useState<{ id: string; side: DropSide } | null>(null);
  const [renamingTitle, setRenamingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
  const titleCancelRef = useRef(false);
  const titleDoneRef = useRef(false);
  const [mergingIds, setMergingIds] = useState<string[]>([]);
  const [mergeOffsets, setMergeOffsets] = useState<Record<string, { x: number; y: number }>>({});
  const [bornOffset, setBornOffset] = useState<{ x: number; y: number } | null>(null);
  const [bornFolderId, setBornFolderId] = useState<string | null>(null);
  const [settling, setSettling] = useState(false);
  const [panelDragOut, setPanelDragOut] = useState(false);
  const [dragOutPreview, setDragOutPreview] = useState<Bookmark | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mergingRef = useRef(false);
  const settleTimer = useRef<number | null>(null);
  const bornTimer = useRef<number | null>(null);
  const mergeCenter = useRef<{ x: number; y: number } | null>(null);
  const foldersRef = useRef(folders);
  foldersRef.current = folders;
  const removalRects = useRef<Map<string, DOMRect> | null>(null);
  const panelExitTimer = useRef<number | null>(null);
  const panelFolderExitTimer = useRef<number | null>(null);
  const hoverTimer = useRef<number | null>(null);
  const hoverTarget = useRef<string | null>(null);
  const flipRects = useRef<Map<string, DOMRect> | null>(null);
  const flipAnimations = useRef<Animation[]>([]);
  const folderFlipRects = useRef<Map<string, DOMRect> | null>(null);
  const folderFlipAnimations = useRef<Animation[]>([]);
  const folderDragRef = useRef<string | null>(null);
  const dragOutRef = useRef<{ item: Bookmark; folder: BookmarksFolder } | null>(null);

  // 拖动完成时鼠标可能仍按着；短暂屏蔽悬停放大，并清掉 grabbing 光标，
  // 避免操作已经结束、界面却还像在拖动。
  const beginSettle = () => {
    setSettling(true);
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    const stop = () => {
      if (settleTimer.current !== null) {
        window.clearTimeout(settleTimer.current);
        settleTimer.current = null;
      }
      window.removeEventListener("mouseup", stop, true);
      window.removeEventListener("pointerup", stop, true);
      window.removeEventListener("dragend", stop, true);
      setSettling(false);
    };
    window.addEventListener("mouseup", stop, true);
    window.addEventListener("pointerup", stop, true);
    window.addEventListener("dragend", stop, true);
    settleTimer.current = window.setTimeout(stop, 300);
  };

  const setDraggingCursor = (active: boolean) => {
    document.body.classList.toggle("is-dragging", active);
  };

  useEffect(() => () => {
    document.body.classList.remove("is-dragging");
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    if (bornTimer.current !== null) window.clearTimeout(bornTimer.current);
    if (panelExitTimer.current !== null) window.clearTimeout(panelExitTimer.current);
    if (panelFolderExitTimer.current !== null) window.clearTimeout(panelFolderExitTimer.current);
  }, []);

  // 删除文件夹时先记录所有卡片的位置，等 Chrome 真正移除后用 FLIP
  // 把剩余卡片平滑地补到新位置，避免网格瞬间跳一格。
  useEffect(() => {
    if (!removingFolderId) return;
    const positions = new Map<string, DOMRect>();
    document.querySelectorAll<HTMLElement>(".folder-card, #grid .card").forEach((element) => {
      const id = element.dataset.folderId ?? element.dataset.id;
      if (id) positions.set(id, element.getBoundingClientRect());
    });
    removalRects.current = positions;
  }, [removingFolderId]);

  useLayoutEffect(() => {
    const previous = removalRects.current;
    if (!previous) return;
    removalRects.current = null;
    const elements = document.querySelectorAll<HTMLElement>(".folder-card, #grid .card");
    elements.forEach((element, index) => {
      const id = element.dataset.folderId ?? element.dataset.id;
      if (!id) return;
      const before = previous.get(id);
      if (!before) return;
      const after = element.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      const animation = element.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0)` },
          { transform: "translate3d(0, 0, 0)" },
        ],
        {
          duration: 340,
          delay: Math.min(index, 8) * 10,
          easing: "cubic-bezier(.22, 1, .36, 1)",
        },
      );
      folderFlipAnimations.current.push(animation);
    });
  }, [folders, bookmarks]);

  // Tab 只列 Chrome 的三个根，不再把根下面的文件夹拆成 tab。
  const options: CategoryOption[] = groups.map((group) => ({
    id: group.id,
    name: group.name,
    total: group.count,
  }));
  const fallback = options[0] ?? FALLBACK_OPTION;
  const current = options.find((option) => option.id === category) ?? fallback;
  const defaultOption = options.find((option) => option.id === defaultCategory) ?? fallback;
  const activeRoot = ROOT_BY_GROUP[current.id] ?? "bookmark_bar";

  // 当前 tab 的直接子文件夹 + 直属书签。文件夹内的书签只在弹层里出现，不拉平到根。
  const rootFolders = folders.filter(
    (folder) => folder.root === activeRoot && !folder.parentId,
  );
  const searchIndex = useMemo(() => buildBookmarkSearchIndex(bookmarks), [bookmarks]);
  const searchTerm = searchQuery.trim();
  const searchActive = searchTerm.length > 0;
  const { results: searchResults, total: searchTotal } = useMemo(
    () => searchBookmarks(searchIndex, searchTerm),
    [searchIndex, searchTerm],
  );
  const directBookmarks = bookmarks
    .filter(
      (item) =>
        (item.root === activeRoot && !item.folderId) ||
        (dragOutPreview !== null && item.id === dragOutPreview.id),
    )
    .map((item) =>
      dragOutPreview !== null && item.id === dragOutPreview.id ? dragOutPreview : item,
    );
  const visibleCount = searchActive
    ? searchResults.length
    : rootFolders.length + directBookmarks.length;
  const initialLoading = loading && bookmarks.length === 0;
  const blockingError = Boolean(error) && bookmarks.length === 0;

  const folderMap = new Map(folders.map((folder) => [folder.id, folder]));
  const openFolder = openFolderId ? folderMap.get(openFolderId) ?? null : null;

  const trail: BookmarksFolder[] = [];
  if (openFolder) {
    let cursor: BookmarksFolder | undefined = openFolder;
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor.id)) {
      guard.add(cursor.id);
      trail.unshift(cursor);
      cursor = cursor.parentId ? folderMap.get(cursor.parentId) : undefined;
    }
  }
  const childFolders = openFolder
    ? folders.filter((folder) => folder.parentId === openFolder.id)
    : [];
  const folderBookmarks = openFolder
    ? bookmarks.filter((bookmark) => bookmark.folderId === openFolder.id)
    : [];

  useEffect(() => {
    if (openFolderId && !folders.some((folder) => folder.id === openFolderId)) {
      setOpenFolderId(null);
    }
  }, [folders, openFolderId]);

  useEffect(() => {
    setRenamingTitle(false);
    titleCancelRef.current = false;
    setTitleDraft(openFolder?.name ?? "");
  }, [openFolderId, openFolder?.name]);

  useEffect(() => {
    if (!renamingTitle) return;
    const input = titleInputRef.current;
    input?.focus();
    input?.select();
  }, [renamingTitle]);

  useEffect(() => {
    return () => {
      if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
      if (panelExitTimer.current !== null) window.clearTimeout(panelExitTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!openFolderId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !renamingTitle) setOpenFolderId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [openFolderId, renamingTitle]);

  useEffect(() => {
    folderFlipRects.current = null;
    folderFlipAnimations.current.forEach((animation) => animation.cancel());
    folderFlipAnimations.current = [];
    if (!openFolderId) {
      folderDragRef.current = null;
      setFolderDragId(null);
      setFolderDropTarget(null);
      dragOutRef.current = null;
      setPanelDragOut(false);
      setDragOutPreview(null);
      if (panelExitTimer.current !== null) {
        window.clearTimeout(panelExitTimer.current);
        panelExitTimer.current = null;
      }
    }
  }, [openFolderId]);

  useEffect(() => {
    return () => {
      flipAnimations.current.forEach((animation) => animation.cancel());
      folderFlipAnimations.current.forEach((animation) => animation.cancel());
    };
  }, []);

  // FLIP：记录重排前的卡片位置，React 更新后从旧位置弹回新位置。
  useLayoutEffect(() => {
    const previous = flipRects.current;
    if (!previous) return;
    flipRects.current = null;

    flipAnimations.current.forEach((animation) => animation.cancel());
    flipAnimations.current = [];

    if (folderDragId) return;

    const cards = document.querySelectorAll<HTMLElement>("#grid .card");
    cards.forEach((element, index) => {
      const id = element.dataset.id;
      if (!id || id === dragId) return;
      const before = previous.get(id);
      if (!before) return;
      const after = element.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

      const animation = element.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0)` },
          { transform: "translate3d(0, 0, 0)" },
        ],
        {
          duration: 430,
          delay: Math.min(index, 8) * 12,
          easing: "cubic-bezier(.34, 1.56, .64, 1)",
          fill: "backwards",
        },
      );
      flipAnimations.current.push(animation);
    });
  }, [bookmarks, dragId, folderDragId]);

  // 文件夹弹层内的重排也要有同样的弹跳，但只测量弹层自己的卡片。
  useLayoutEffect(() => {
    const previous = folderFlipRects.current;
    if (!previous) return;
    folderFlipRects.current = null;

    folderFlipAnimations.current.forEach((animation) => animation.cancel());
    folderFlipAnimations.current = [];

    const cards = document.querySelectorAll<HTMLElement>(".folder-panel-grid .card");
    cards.forEach((element, index) => {
      const id = element.dataset.id;
      if (!id || id === folderDragId) return;
      const before = previous.get(id);
      if (!before) return;
      const after = element.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

      const animation = element.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0)` },
          { transform: "translate3d(0, 0, 0)" },
        ],
        {
          duration: 430,
          delay: Math.min(index, 8) * 12,
          easing: "cubic-bezier(.34, 1.56, .64, 1)",
          fill: "backwards",
        },
      );
      folderFlipAnimations.current.push(animation);
    });
  }, [folderBookmarks, folderDragId]);

  const selectCategory = (id: string) => {
    setOpenFolderId(null);
    setSearchQuery("");
    if (id === current.id) return;
    onCategoryChange(id);
  };

  const closeFolder = () => {
    if (!openFolder) return;
    if (openFolder.parentId && folderMap.has(openFolder.parentId)) {
      setOpenFolderId(openFolder.parentId);
      return;
    }
    setOpenFolderId(null);
  };

  const clearHoverFolder = () => {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
    hoverTarget.current = null;
  };

  const scheduleHoverFolder = (sourceId: string | null, targetId: string) => {
    if (!sourceId || sourceId === targetId || mergingRef.current) return;
    if (hoverTarget.current === targetId && hoverTimer.current !== null) return;
    clearHoverFolder();
    hoverTarget.current = targetId;
    hoverTimer.current = window.setTimeout(() => {
      hoverTimer.current = null;
      hoverTarget.current = null;
      mergingRef.current = true;

      // 先把两张卡的中点算出来，让它们朝同一个位置收拢；
      // 文件夹在 API 返回后才真正出现，所以卡片的收拢和文件夹的弹出
      // 可以共用同一个视觉中心，而不是各自原地缩小。
      const scope = openFolderId ? ".folder-panel-grid" : "#grid";
      const sourceEl = document.querySelector<HTMLElement>(
        `${scope} .card[data-id="${CSS.escape(sourceId)}"]`,
      );
      const targetEl = document.querySelector<HTMLElement>(
        `${scope} .card[data-id="${CSS.escape(targetId)}"]`,
      );
      const sourceRect = sourceEl?.getBoundingClientRect();
      const targetRect = targetEl?.getBoundingClientRect();
      if (sourceRect && targetRect) {
        const midX = (sourceRect.left + sourceRect.width / 2 + targetRect.left + targetRect.width / 2) / 2;
        const midY = (sourceRect.top + sourceRect.height / 2 + targetRect.top + targetRect.height / 2) / 2;
        mergeCenter.current = { x: midX, y: midY };
        setMergeOffsets({
          [sourceId]: {
            x: midX - (sourceRect.left + sourceRect.width / 2),
            y: midY - (sourceRect.top + sourceRect.height / 2),
          },
          [targetId]: {
            x: midX - (targetRect.left + targetRect.width / 2),
            y: midY - (targetRect.top + targetRect.height / 2),
          },
        });
      } else {
        mergeCenter.current = null;
      }
      setMergingIds([sourceId, targetId]);
      setDropTarget(null);
      setFolderDropTarget(null);

      // 卡片动画到 55% 左右时再让 Chrome 真正重建文件夹；
      // 如果创建得太早，列表会立刻重排，收拢动画会被截断。
      window.setTimeout(() => {
        folderDragRef.current = null;
        setDragId(null);
        setDropTarget(null);
        setFolderDragId(null);
        setFolderDropTarget(null);
        onDragStateChange(null);
        setDraggingCursor(false);
        beginSettle();

        // 返回的新文件夹 id 用来触发弹出生效，确保它不是在网格里凭空出现。
        void onCreateFolder(sourceId, targetId)
          .then((createdId) => {
            if (!createdId) return;
            if (bornTimer.current !== null) window.clearTimeout(bornTimer.current);
            let tries = 0;
            const announce = () => {
              const folder = foldersRef.current.find(
                (entry) => entry.chromeId === createdId || entry.id === createdId,
              );
              const element = folder
                ? document.querySelector<HTMLElement>(
                    `.folder-card[data-folder-id="${CSS.escape(folder.id)}"]`,
                  )
                : null;
              if (!element) {
                tries += 1;
                if (tries < 24) window.requestAnimationFrame(announce);
                return;
              }
              const rect = element.getBoundingClientRect();
              const center = mergeCenter.current;
              setBornOffset(
                center
                  ? {
                      x: center.x - (rect.left + rect.width / 2),
                      y: center.y - (rect.top + rect.height / 2),
                    }
                  : null,
              );
              setBornFolderId(createdId);
              bornTimer.current = window.setTimeout(() => {
                setBornFolderId(null);
                setBornOffset(null);
                bornTimer.current = null;
              }, 1000);
            };
            window.requestAnimationFrame(announce);
          })
          .catch(() => {
            // StartPage 已经负责 toast；动画状态在下方统一清理。
          });
      }, 240);

      window.setTimeout(() => {
        setMergingIds([]);
        setMergeOffsets({});
        mergingRef.current = false;
      }, 480);
    }, 1500);
  };

  const handleDragStart = (id: string) => {
    clearHoverFolder();
    setDraggingCursor(true);
    setDragId(id);
    setDropTarget(null);
    onDragStateChange(bookmarks.find((item) => item.id === id) ?? null);
  };

  const handleDragOver = (id: string, before: boolean) => {
    if (!dragId || dragId === id || mergingRef.current) return;
    const dragOut = dragOutRef.current;
    if (dragOut) {
      // 预览卡片代表“拖出后暂时放在这里”的位置；松手前不创建文件夹。
      setDragOutPreview((preview) =>
        preview ?? {
          ...dragOut.item,
          folderId: undefined,
          root: activeRoot,
          group: current.id,
          groupId: current.id,
        },
      );
    }
    setDropTarget({ id, side: before ? "before" : "after" });
    if (!dragOut) scheduleHoverFolder(dragId, id);

    const positions = new Map<string, DOMRect>();
    document.querySelectorAll<HTMLElement>("#grid .card").forEach((element) => {
      if (element.dataset.id) positions.set(element.dataset.id, element.getBoundingClientRect());
    });
    flipRects.current = positions;
    onMove(dragId, id, before);
  };

  const handleDragLeave = (id: string) => {
    if (hoverTarget.current === id) clearHoverFolder();
    setDropTarget((current) => (current?.id === id ? null : current));
  };

  const finishDragOut = (): boolean => {
    const dragOut = dragOutRef.current;
    if (!dragOut) return false;
    dragOutRef.current = null;
    clearPanelExitTimer();
    clearHoverFolder();
    setOpenFolderId(null);
    folderDragRef.current = null;
    setFolderDragId(null);
    setFolderDropTarget(null);
    setDragId(null);
    setDropTarget(null);
    setPanelDragOut(false);
    setDragOutPreview(null);
    onDropOutOfFolder(dragOut.item, dragOut.folder);
    setDraggingCursor(false);
    beginSettle();
    return true;
  };

  const handleDragEnd = () => {
    if (mergingRef.current) return;
    if (finishDragOut()) return;
    clearHoverFolder();
    setDragId(null);
    setDropTarget(null);
    onDragStateChange(null);
    setDraggingCursor(false);
  };

  const handleFolderDragStart = (id: string) => {
    clearHoverFolder();
    setDraggingCursor(true);
    folderDragRef.current = id;
    setFolderDragId(id);
    setDragId(id);
    setFolderDropTarget(null);
    onDragStateChange(bookmarks.find((item) => item.id === id) ?? null);
  };

  const handleFolderDragOver = (id: string, before: boolean) => {
    const dragIdNow = folderDragRef.current;
    if (!dragIdNow || dragIdNow === id || mergingRef.current) return;
    setFolderDropTarget({ id, side: before ? "before" : "after" });
    scheduleHoverFolder(dragIdNow, id);

    const positions = new Map<string, DOMRect>();
    document.querySelectorAll<HTMLElement>(".folder-panel-grid .card").forEach((element) => {
      if (element.dataset.id) positions.set(element.dataset.id, element.getBoundingClientRect());
    });
    folderFlipRects.current = positions;
    onMove(dragIdNow, id, before);
  };

  const handleFolderDragEnd = () => {
    if (mergingRef.current) return;
    if (finishDragOut()) return;
    clearHoverFolder();
    folderDragRef.current = null;
    setFolderDragId(null);
    setFolderDropTarget(null);
    setDragId(null);
    setDropTarget(null);
    onDragStateChange(null);
    setDraggingCursor(false);
  };

  const clearPanelExitTimer = () => {
    if (panelExitTimer.current !== null) {
      window.clearTimeout(panelExitTimer.current);
      panelExitTimer.current = null;
    }
    if (panelFolderExitTimer.current !== null) {
      window.clearTimeout(panelFolderExitTimer.current);
      panelFolderExitTimer.current = null;
    }
  };

  // 把文件夹里的书签/子文件夹拖到弹层外并停留 1.5s：
  // 关闭弹层，书签回到父级；子文件夹整体移到当前文件夹的父级。
  const handlePanelDragLeave = (event: DragEvent<HTMLDivElement>) => {
    const sourceId = folderDragRef.current;
    const folder = openFolder;
    const childFolder = folderCardDragId
      ? folders.find((entry) => entry.id === folderCardDragId) ?? null
      : null;
    if (!folder || (!sourceId && !childFolder)) return;
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    clearPanelExitTimer();

    if (childFolder) {
      panelFolderExitTimer.current = window.setTimeout(() => {
        panelFolderExitTimer.current = null;
        clearHoverFolder();
        setOpenFolderId(null);
        setFolderCardDragId(null);
        setFolderHoverId(null);
        onFolderDragStateChange(null);
        setDraggingCursor(false);
        beginSettle();
        onMoveFolderOutOfFolder(childFolder, folder);
      }, 1500);
      return;
    }

    panelExitTimer.current = window.setTimeout(() => {
      panelExitTimer.current = null;
      const item = bookmarks.find((bookmark) => bookmark.id === sourceId);
      if (!item) return;
      clearHoverFolder();
      // 只隐藏弹层，不关闭它，也不写 Chrome：源卡片必须留在 DOM 中，
      // 这样拖拽的 dragend 仍会正常触发。真正的落点在松手后才提交。
      dragOutRef.current = { item, folder };
      setPanelDragOut(true);
    }, 1500);
  };

  const handlePanelDragOver = () => {
    clearPanelExitTimer();
  };

  const handleDropOnFolder = (folder: BookmarksFolder) => {
    if (!dragId) return;
    const sourceId = dragId;
    clearHoverFolder();
    if (dragOutRef.current) {
      dragOutRef.current = null;
      clearPanelExitTimer();
      setOpenFolderId(null);
      setPanelDragOut(false);
      setDragOutPreview(null);
      folderDragRef.current = null;
      setFolderDragId(null);
      setFolderDropTarget(null);
    }
    setDragId(null);
    setDropTarget(null);
    setFolderHoverId(null);
    onMoveToFolder(sourceId, folder.id);
    onDragStateChange(null);
    setDraggingCursor(false);
    beginSettle();
  };

  const handleFolderCardDragStart = (folder: BookmarksFolder) => {
    clearHoverFolder();
    setDraggingCursor(true);
    setFolderCardDragId(folder.id);
    onFolderDragStateChange(folder);
  };

  const handleFolderCardDragEnd = () => {
    clearPanelExitTimer();
    setFolderCardDragId(null);
    setFolderHoverId(null);
    setDraggingCursor(false);
    // Chrome may dispatch dragend before drop when the source is a button.
    // Keep the trash mounted for one task so the drop can request deletion.
    window.setTimeout(() => onFolderDragStateChange(null), 0);
  };

  const beginRename = () => {
    if (!openFolder) return;
    titleCancelRef.current = false;
    titleDoneRef.current = false;
    setTitleDraft(openFolder.name);
    setRenamingTitle(true);
  };

  const saveTitle = () => {
    if (!openFolder || !renamingTitle || titleDoneRef.current) return;
    titleDoneRef.current = true;
    setRenamingTitle(false);
    const next = titleDraft.trim();
    if (next && next !== openFolder.name) onRenameFolder(openFolder, next);
  };

  const cancelTitle = () => {
    titleCancelRef.current = true;
    titleDoneRef.current = true;
    setRenamingTitle(false);
    setTitleDraft(openFolder?.name ?? "");
  };

  const renderFilter = (option: CategoryOption) => (
    <button
      key={option.id}
      type="button"
      className="filter"
      data-cat={option.id}
      aria-pressed={option.id === current.id}
      title={`${option.name} · ${option.total} 个书签`}
      onClick={() => selectCategory(option.id)}
    >
      <span>{option.name}</span>
      <span className="filter-n">{option.total}</span>
    </button>
  );

  return (
    <section className="bookmarks" id="bookmarks" aria-labelledby="bookmarksTitle">
      <div className="section-head">
        <div className="section-left">
          <h2 className="section-title" id="bookmarksTitle">
            书签索引
          </h2>
          <DefaultPicker
            value={defaultOption.id}
            valueLabel={defaultOption.name}
            total={defaultOption.total}
            options={options}
            onSelect={(id) => {
              setOpenFolderId(null);
              setSearchQuery("");
              onDefaultChange(id);
            }}
          />
          <div className="bookmark-search">
            <SearchIcon size={14} />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              placeholder="查找书签"
              aria-label="查找书签"
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && searchQuery) {
                  event.preventDefault();
                  setSearchQuery("");
                }
              }}
            />
            {searchQuery ? (
              <button
                type="button"
                className="bookmark-search-clear"
                aria-label="清空查找"
                onClick={() => {
                  setSearchQuery("");
                  window.requestAnimationFrame(() => searchInputRef.current?.focus());
                }}
              >
                <XIcon />
              </button>
            ) : null}
          </div>
        </div>
        <div
          className="filters"
          id="filters"
          role="group"
          aria-label="按 Chrome 根目录筛选书签"
          data-many={options.length > 6 ? "true" : "false"}
        >
          {options.map(renderFilter)}
        </div>
      </div>

      {error ? (
        <div className={blockingError ? "sync-banner is-blocking" : "sync-banner"} role="status">
          <span className="sync-banner-dot" aria-hidden="true" />
          <span className="sync-banner-text">
            {blockingError ? "暂时读不到 Chrome 书签。" : "书签同步中断，正在显示上次读取的数据。"}
          </span>
          <span className="sync-banner-detail" title={error}>
            {error}
          </span>
          <button type="button" className="sync-retry" onClick={onRetry}>
            立即重试
          </button>
        </div>
      ) : null}

      {initialLoading ? (
        <div className="grid is-loading" aria-busy="true" aria-label="正在读取 Chrome 书签" style={{ paddingTop: 20, paddingBottom: 26 }}>
          {Array.from({ length: 12 }).map((_, index) => (
            <div className="card skeleton-card" key={index} style={{ "--d": `${index * 26}ms` } as CSSProperties}>
              <span className="skeleton-mono" />
              <span className="skeleton-text">
                <span className="skeleton-line is-name" />
                <span className="skeleton-line is-host" />
              </span>
            </div>
          ))}
        </div>
      ) : (
        <>
          {searchActive && visibleCount > 0 ? (
            <div className="search-summary" role="status" aria-live="polite">
              找到 <b>{searchTotal}</b> 个书签
              {searchTotal > searchResults.length ? ` · 显示前 ${searchResults.length} 个` : ""}
            </div>
          ) : null}
          <div
            className="grid"
            id="grid"
            role="region"
            tabIndex={0}
            aria-label={
              searchActive
                ? `书签查找结果，共 ${searchTotal} 个`
                : `${current.name}的下一级书签和文件夹`
            }
            aria-busy={loading ? "true" : "false"}
            data-dragging={dragId || folderCardDragId ? "true" : undefined}
            data-settling={settling ? "true" : undefined}
            hidden={visibleCount === 0}
            style={{ paddingTop: 20, paddingBottom: 26 }}
          >
            {searchActive ? (
              searchResults.map((item, index) => (
                <BookmarkCard
                  key={item.id}
                  item={item}
                  index={index}
                  isPinned={pinned.has(item.id)}
                  onTogglePin={onTogglePin}
                  onSave={onSave}
                  draggable={false}
                />
              ))
            ) : (
              <>
                {rootFolders.map((folder) => (
                  <FolderCard
                    key={folder.id}
                    folder={folder}
                    onOpen={setOpenFolderId}
                    isDragging={folderCardDragId === folder.id}
                    isDropTarget={folderHoverId === folder.id}
                    isRemoving={removingFolderId === folder.id}
                    isBorn={bornFolderId === folder.id || bornFolderId === folder.chromeId}
                    bornOffset={bornOffset}
                    onFolderDragStart={handleFolderCardDragStart}
                    onFolderDragEnd={handleFolderCardDragEnd}
                    onDropBookmark={handleDropOnFolder}
                    onBookmarkDragOver={(target) => {
                      if (dragId) setFolderHoverId(target.id);
                    }}
                    onBookmarkDragLeave={(target) => {
                      setFolderHoverId((current) => (current === target.id ? null : current));
                    }}
                  />
                ))}
                {directBookmarks.map((item, index) => (
                  <BookmarkCard
                    key={item.id}
                    item={item}
                    index={rootFolders.length + index}
                    isPinned={pinned.has(item.id)}
                    onTogglePin={onTogglePin}
                    onSave={onSave}
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDragEnd={handleDragEnd}
                    draggable={dragOutPreview?.id !== item.id}
                    isDragging={dragId === item.id}
                    isMerging={mergingIds.includes(item.id)}
                    mergeOffset={mergeOffsets[item.id]}
                    dropSide={dropTarget?.id === item.id ? dropTarget.side : null}
                  />
                ))}
              </>
            )}
          </div>
          <p className="empty" id="empty" hidden={initialLoading || blockingError || visibleCount !== 0}>
            {searchActive
              ? `没有找到匹配「${searchTerm}」的书签。`
              : loading
                ? "正在同步 Chrome 书签…"
                : "这个目录下还没有书签。"}
          </p>
        </>
      )}

      {openFolder && typeof document !== "undefined"
        ? createPortal(
            <div
              className={classNames("folder-backdrop", panelDragOut && "is-drag-out")}
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setOpenFolderId(null);
              }}
            >
              <div
                className="folder-panel"
                role="dialog"
                aria-modal="true"
                aria-label={`${openFolder.name} 文件夹`}
                onDragOver={handlePanelDragOver}
                onDragLeave={handlePanelDragLeave}
              >
                <div className="folder-panel-head">
                  <button type="button" className="folder-back" onClick={closeFolder} aria-label="返回上一级">
                    <span aria-hidden="true">←</span>
                  </button>
                  <div className="folder-crumbs">
                    {trail.map((folder, index) => {
                      const isCurrent = index === trail.length - 1;
                      return (
                        <span className="folder-crumb" key={folder.id}>
                          {isCurrent && renamingTitle ? (
                            <input
                              ref={titleInputRef}
                              className="folder-title-input"
                              value={titleDraft}
                              aria-label="文件夹名称"
                              maxLength={120}
                              onChange={(event) => setTitleDraft(event.target.value)}
                              onBlur={() => {
                                if (titleDoneRef.current) {
                                  titleDoneRef.current = false;
                                  return;
                                }
                                if (titleCancelRef.current) {
                                  titleCancelRef.current = false;
                                  return;
                                }
                                saveTitle();
                              }}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  saveTitle();
                                  event.currentTarget.blur();
                                } else if (event.key === "Escape") {
                                  event.preventDefault();
                                  cancelTitle();
                                  event.currentTarget.blur();
                                }
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              className={isCurrent ? "is-current folder-title-button" : undefined}
                              title={isCurrent ? "点击重命名文件夹" : undefined}
                              onClick={() => {
                                if (isCurrent) beginRename();
                                else setOpenFolderId(folder.id);
                              }}
                            >
                              {folder.name}
                            </button>
                          )}
                          {index < trail.length - 1 ? <span className="folder-crumb-sep">/</span> : null}
                        </span>
                      );
                    })}
                  </div>
                  <button type="button" className="folder-close" onClick={() => setOpenFolderId(null)} aria-label="关闭文件夹">
                    ×
                  </button>
                </div>
                <div
                  className="folder-panel-grid"
                  data-dragging={folderDragId || folderCardDragId ? "true" : undefined}
                  data-settling={settling ? "true" : undefined}
                >
                  {childFolders.map((folder) => (
                    <FolderCard
                      key={folder.id}
                      folder={folder}
                      onOpen={setOpenFolderId}
                      compact
                      isDragging={folderCardDragId === folder.id}
                      isDropTarget={folderHoverId === folder.id}
                      isBorn={bornFolderId === folder.id || bornFolderId === folder.chromeId}
                      bornOffset={bornOffset}
                      onFolderDragStart={handleFolderCardDragStart}
                      onFolderDragEnd={handleFolderCardDragEnd}
                      onDropBookmark={handleDropOnFolder}
                      onBookmarkDragOver={(target) => {
                        if (dragId) setFolderHoverId(target.id);
                      }}
                      onBookmarkDragLeave={(target) => {
                        setFolderHoverId((current) => (current === target.id ? null : current));
                      }}
                    />
                  ))}
                  {folderBookmarks.map((item, index) => (
                    <BookmarkCard
                      key={item.id}
                      item={item}
                      index={childFolders.length + index}
                      isPinned={pinned.has(item.id)}
                      onTogglePin={onTogglePin}
                      onSave={onSave}
                      onDragStart={handleFolderDragStart}
                      onDragOver={handleFolderDragOver}
                      onDragLeave={handleDragLeave}
                      onDragEnd={handleFolderDragEnd}
                      isDragging={folderDragId === item.id}
                      isMerging={mergingIds.includes(item.id)}
                      mergeOffset={mergeOffsets[item.id]}
                      dropSide={folderDropTarget?.id === item.id ? folderDropTarget.side : null}
                      variant="folder"
                    />
                  ))}
                </div>
                {childFolders.length === 0 && folderBookmarks.length === 0 ? (
                  <p className="folder-panel-empty">这个文件夹是空的。</p>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
