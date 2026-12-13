import type { BookmarksFolder } from "@/lib/api";
import type { Bookmark } from "@/lib/bookmarks";
import { linkLabel } from "@/lib/utils";
import { CardIcon } from "./BookmarkCard";
import { FolderIcon } from "./icons";

type FolderCardProps = {
  folder: BookmarksFolder;
  onOpen: (id: string) => void;
  compact?: boolean;
};

/** Chrome 文件夹卡片：点击进入该文件夹。 */
export function FolderCard({ folder, onOpen, compact = false }: FolderCardProps) {
  return (
    <button
      type="button"
      className={`folder-card${compact ? " is-compact" : ""}`}
      data-folder-id={folder.id}
      onClick={() => onOpen(folder.id)}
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
    </button>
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
