import type { ChromeBookmark } from "./api";
import { normalizeUrl } from "./utils";

export type BookmarkGroup = string;

export interface Bookmark {
  id: string;
  chromeId?: string;
  name: string;
  host: string;
  url: string;
  root: string;
  group: BookmarkGroup;
  groupId: string;
  folderId?: string;
  custom?: boolean;
  mark: string;
  hue: number;
}

export interface BookmarkEdit {
  name: string;
  url: string;
}

/** 分类 ID 直接来自服务端：bar / other / synced，显示名由服务端提供。 */
export const MAX_PINNED = 10;
/** 自定义置顶是附加项，不占用 Chrome 书签的 10 个置顶名额。 */
export const MAX_CUSTOM_PINS = 5;

export function markOf(name: string): string {
  const clean = String(name || "")
    .replace(/^[\s\-–—|·•]+/, "")
    .trim();
  const first = Array.from(clean)[0];
  if (!first) return "?";
  if (/[a-z0-9]/i.test(first)) {
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return `${words[0][0]}${words[1][0]}`.toUpperCase();
    }
    return first.toUpperCase();
  }
  return first;
}

export function hueOf(seed: string): number {
  let hash = 0;
  for (const char of seed || "bookmark") {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash % 360;
}

export function decorateBookmark(item: ChromeBookmark): Bookmark {
  const seed = item.host || item.url || item.name;
  return {
    id: item.id,
    chromeId: item.chromeId,
    name: item.name,
    host: item.host,
    url: item.url,
    root: item.root,
    group: item.group,
    groupId: item.groupId,
    folderId: item.folderId,
    mark: markOf(item.name),
    hue: hueOf(seed),
  };
}

/** A user-added shortcut that lives only in this browser, never in Chrome. */
export function createCustomBookmark(name: string, url: string): Bookmark {
  const parsed = new URL(url);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const title = name.trim() || host;
  return {
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: title,
    host,
    url: parsed.toString(),
    root: "custom",
    group: "自定义",
    groupId: "custom",
    custom: true,
    mark: markOf(title),
    hue: hueOf(host),
  };
}

/**
 * Applies the user's manual order while keeping live Chrome additions stable.
 * Unknown IDs (new bookmarks) keep their server order and are appended.
 */
export function orderBookmarks(bookmarks: Bookmark[], order: string[]): Bookmark[] {
  if (order.length === 0) return bookmarks;
  const rank = new Map(order.map((id, index) => [id, index]));
  return bookmarks
    .map((item, index) => ({ item, index, rank: rank.get(item.id) }))
    .sort((a, b) => {
      if (a.rank === undefined && b.rank === undefined) return a.index - b.index;
      if (a.rank === undefined) return 1;
      if (b.rank === undefined) return -1;
      return a.rank - b.rank;
    })
    .map((entry) => entry.item);
}

export function decorateBookmarks(items: ChromeBookmark[]): Bookmark[] {
  return items.map(decorateBookmark);
}

/** 把本地编辑记录合并进实时书签；非法记录忽略。 */
export function applyEdits(bookmarks: Bookmark[], edits: Record<string, BookmarkEdit>): Bookmark[] {
  return bookmarks.map((item) => {
    const record = edits[item.id];
    if (!record || typeof record !== "object") return { ...item };
    const next = { ...item };
    if (typeof record.name === "string" && record.name.trim()) {
      next.name = record.name.trim();
    }
    if (typeof record.url === "string" && record.url.trim()) {
      const url = normalizeUrl(record.url);
      if (url) next.url = url;
    }
    return next;
  });
}
