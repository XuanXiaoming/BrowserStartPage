"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Bookmark } from "@/lib/bookmarks";
import type { BookmarksFolder, BookmarksGroup } from "@/lib/api";
import { BookmarkCard } from "./BookmarkCard";
import { DefaultPicker, type CategoryOption } from "./DefaultPicker";
import { FolderCard } from "./FolderCard";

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
}: BookmarkSectionProps) {
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; side: DropSide } | null>(null);
  const [folderDragId, setFolderDragId] = useState<string | null>(null);
  const [folderDropTarget, setFolderDropTarget] = useState<{ id: string; side: DropSide } | null>(null);
  const flipRects = useRef<Map<string, DOMRect> | null>(null);
  const flipAnimations = useRef<Animation[]>([]);
  const folderFlipRects = useRef<Map<string, DOMRect> | null>(null);
  const folderFlipAnimations = useRef<Animation[]>([]);
  const folderDragRef = useRef<string | null>(null);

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
    (folder) => folder.root === activeRoot && !folder.parentId && folder.count > 0,
  );
  const directBookmarks = bookmarks.filter(
    (item) => item.root === activeRoot && !item.folderId,
  );
  const visibleCount = rootFolders.length + directBookmarks.length;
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
    ? folders.filter((folder) => folder.parentId === openFolder.id && folder.count > 0)
    : [];
  const folderBookmarks = openFolder
    ? bookmarks.filter((bookmark) => bookmark.folderId === openFolder.id)
    : [];

  useEffect(() => {
    if (!openFolderId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenFolderId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [openFolderId]);

  useEffect(() => {
    if (openFolderId && !folders.some((folder) => folder.id === openFolderId)) {
      setOpenFolderId(null);
    }
  }, [folders, openFolderId]);

  useEffect(() => {
    folderFlipRects.current = null;
    folderFlipAnimations.current.forEach((animation) => animation.cancel());
    folderFlipAnimations.current = [];
    if (!openFolderId) {
      folderDragRef.current = null;
      setFolderDragId(null);
      setFolderDropTarget(null);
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

  const handleDragStart = (id: string) => {
    setDragId(id);
    setDropTarget(null);
    onDragStateChange(bookmarks.find((item) => item.id === id) ?? null);
  };

  const handleDragOver = (id: string, before: boolean) => {
    if (!dragId || dragId === id) return;
    setDropTarget({ id, side: before ? "before" : "after" });

    const positions = new Map<string, DOMRect>();
    document.querySelectorAll<HTMLElement>("#grid .card").forEach((element) => {
      if (element.dataset.id) positions.set(element.dataset.id, element.getBoundingClientRect());
    });
    flipRects.current = positions;
    onMove(dragId, id, before);
  };

  const handleDragEnd = () => {
    setDragId(null);
    setDropTarget(null);
    onDragStateChange(null);
  };

  const handleFolderDragStart = (id: string) => {
    folderDragRef.current = id;
    setFolderDragId(id);
    setFolderDropTarget(null);
    onDragStateChange(bookmarks.find((item) => item.id === id) ?? null);
  };

  const handleFolderDragOver = (id: string, before: boolean) => {
    const dragIdNow = folderDragRef.current;
    if (!dragIdNow || dragIdNow === id) return;
    setFolderDropTarget({ id, side: before ? "before" : "after" });

    const positions = new Map<string, DOMRect>();
    document.querySelectorAll<HTMLElement>(".folder-panel-grid .card").forEach((element) => {
      if (element.dataset.id) positions.set(element.dataset.id, element.getBoundingClientRect());
    });
    folderFlipRects.current = positions;
    onMove(dragIdNow, id, before);
  };

  const handleFolderDragEnd = () => {
    folderDragRef.current = null;
    setFolderDragId(null);
    setFolderDropTarget(null);
    onDragStateChange(null);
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
              onDefaultChange(id);
            }}
          />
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
          <div
            className="grid"
            id="grid"
            role="region"
            tabIndex={0}
            aria-label={`${current.name}的下一级书签和文件夹`}
            aria-busy={loading ? "true" : "false"}
            data-dragging={dragId ? "true" : undefined}
            hidden={visibleCount === 0}
            style={{ paddingTop: 20, paddingBottom: 26 }}
          >
            {rootFolders.map((folder) => (
              <FolderCard key={folder.id} folder={folder} onOpen={setOpenFolderId} />
            ))}
            {directBookmarks.map((item, index) => (
              <BookmarkCard
                key={`${current.id}:${item.id}`}
                item={item}
                index={rootFolders.length + index}
                isPinned={pinned.has(item.id)}
                onTogglePin={onTogglePin}
                onSave={onSave}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDragEnd={handleDragEnd}
                isDragging={dragId === item.id}
                dropSide={dropTarget?.id === item.id ? dropTarget.side : null}
              />
            ))}
          </div>
          <p className="empty" id="empty" hidden={initialLoading || blockingError || visibleCount !== 0}>
            {loading ? "正在同步 Chrome 书签…" : "这个目录下还没有书签。"}
          </p>
        </>
      )}

      {openFolder && typeof document !== "undefined"
        ? createPortal(
            <div
              className="folder-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setOpenFolderId(null);
              }}
            >
              <div className="folder-panel" role="dialog" aria-modal="true" aria-label={`${openFolder.name} 文件夹`}>
                <div className="folder-panel-head">
                  <button type="button" className="folder-back" onClick={closeFolder} aria-label="返回上一级">
                    <span aria-hidden="true">←</span>
                  </button>
                  <div className="folder-crumbs">
                    {trail.map((folder, index) => (
                      <span className="folder-crumb" key={folder.id}>
                        <button
                          type="button"
                          className={index === trail.length - 1 ? "is-current" : undefined}
                          onClick={() => setOpenFolderId(folder.id)}
                        >
                          {folder.name}
                        </button>
                        {index < trail.length - 1 ? <span className="folder-crumb-sep">/</span> : null}
                      </span>
                    ))}
                  </div>
                  <button type="button" className="folder-close" onClick={() => setOpenFolderId(null)} aria-label="关闭文件夹">
                    ×
                  </button>
                </div>
                <div className="folder-panel-meta">
                  <span>
                    {openFolder.count} 个书签 · {openFolder.direct} 个直属
                  </span>
                  <span className="folder-panel-path">{openFolder.path}</span>
                </div>
                <div
                  className="folder-panel-grid"
                  data-dragging={folderDragId ? "true" : undefined}
                >
                  {childFolders.map((folder) => (
                    <FolderCard key={folder.id} folder={folder} onOpen={setOpenFolderId} compact />
                  ))}
                  {folderBookmarks.map((item, index) => (
                    <BookmarkCard
                      key={`${openFolder.id}:${item.id}`}
                      item={item}
                      index={childFolders.length + index}
                      isPinned={pinned.has(item.id)}
                      onTogglePin={onTogglePin}
                      onSave={onSave}
                      onDragStart={handleFolderDragStart}
                      onDragOver={handleFolderDragOver}
                      onDragEnd={handleFolderDragEnd}
                      isDragging={folderDragId === item.id}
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
