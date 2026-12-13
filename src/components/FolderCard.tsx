import { useRef, type CSSProperties, type DragEvent } from "react";
import type { BookmarksFolder } from "@/lib/api";
import type { Bookmark } from "@/lib/bookmarks";
import { linkLabel } from "@/lib/utils";
import { CardIcon } from "./BookmarkCard";
import { FolderIcon } from "./icons";

type FolderCardProps = {
  folder: BookmarksFolder;
  onOpen: (id: string) => void;
  compact?: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
  isRemoving?: boolean;
  isBorn?: boolean;
  bornOffset?: { x: number; y: number } | null;
  onFolderDragStart?: (folder: BookmarksFolder) => void;
  onFolderDragEnd?: () => void;
  onDropBookmark?: (folder: BookmarksFolder) => void;
  onBookmarkDragOver?: (folder: BookmarksFolder) => void;
  onBookmarkDragLeave?: (folder: BookmarksFolder) => void;
};

/** Chrome 文件夹卡片：点击进入该文件夹，也可以被整体拖动删除或接收书签。 */
export function FolderCard({
  folder,
  onOpen,
  compact = false,
  isDragging = false,
  isDropTarget = false,
  isRemoving = false,
  isBorn = false,
  bornOffset,
  onFolderDragStart,
  onFolderDragEnd,
  onDropBookmark,
  onBookmarkDragOver,
  onBookmarkDragLeave,
}: FolderCardProps) {
  const dragged = useRef(false);
  const hasDragPayload = (event: DragEvent<HTMLElement>) => {
    const types = Array.from(event.dataTransfer.types);
    return types.includes("text/plain") && !types.includes("application/x-od-folder");
  };

  return (
    <div
      role="button"
      tabIndex={0}
      className={`folder-card${compact ? " is-compact" : ""}${isDragging ? " is-dragging" : ""}${isDropTarget ? " is-drop-target" : ""}${isRemoving ? " is-removing" : ""}${isBorn ? " is-born" : ""}`}
      data-folder-id={folder.id}
      style={
        {
          "--born-x": `${bornOffset?.x ?? 0}px`,
          "--born-y": `${bornOffset?.y ?? 0}px`,
        } as CSSProperties
      }
      draggable={Boolean(onFolderDragStart)}
      onClick={(event) => {
        if (dragged.current) {
          event.preventDefault();
          return;
        }
        onOpen(folder.id);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(folder.id);
        }
      }}
      onDragStart={(event) => {
        if (!onFolderDragStart) return;
        dragged.current = true;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-od-folder", folder.id);
        // Some Chromium builds refuse to finish a native drop when the payload
        // only has a custom MIME type; text/plain also makes the trash target work.
        event.dataTransfer.setData("text/plain", folder.id);
        onFolderDragStart(folder);
      }}
      onDragEnd={() => {
        onFolderDragEnd?.();
        window.setTimeout(() => {
          dragged.current = false;
        }, 160);
      }}
      onDragOver={(event) => {
        if (!hasDragPayload(event)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
        onBookmarkDragOver?.(folder);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        onBookmarkDragLeave?.(folder);
      }}
      onDrop={(event) => {
        if (!hasDragPayload(event)) return;
        event.preventDefault();
        event.stopPropagation();
        onDropBookmark?.(folder);
      }}
      title={folder.path}
    >
      <span className="folder-glyph">
        <FolderIcon size={17} />
      </span>
      <span className="folder-text">
        <span className="folder-name">{folder.name}</span>
        <span className="folder-path">{folder.path === folder.name ? "书签栏" : folder.path}</span>
      </span>
      <span className="folder-count">{folder.count}</span>
    </div>
  );
}

/** 文件夹弹层里的直接书签条目。 */
export function FolderBookmarkTile({ item }: { item: Bookmark }) {
  return (
    <a
      className="folder-bookmark"
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      title={`${item.name} · ${linkLabel(item.url)}`}
      data-id={item.id}
    >
      <CardIcon item={item} />
      <span className="folder-bookmark-text">
        <span className="folder-bookmark-name">{item.name}</span>
        <span className="folder-bookmark-host">{linkLabel(item.url)}</span>
      </span>
    </a>
  );
}
