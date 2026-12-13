export interface BookmarksGroup {
  id: string;
  name: string;
  count: number;
}

export interface ChromeBookmark {
  id: string;
  chromeId?: string;
  name: string;
  url: string;
  host: string;
  root: string;
  groupId: string;
  group: string;
  folderId?: string;
}

export interface BookmarksFolder {
  id: string;
  chromeId: string;
  name: string;
  parentId?: string;
  path: string;
  root: string;
  groupId: string;
  group: string;
  depth: number;
  count: number;
  direct: number;
}

export interface BookmarksSnapshot {
  profile: string;
  source: string;
  version: string;
  updatedAt: string;
  syncedAt: string;
  count: number;
  skipped: number;
  stale?: boolean;
  error?: string;
  groups: BookmarksGroup[];
  folders: BookmarksFolder[];
  items: ChromeBookmark[];
}

interface RootDefinition {
  id: string;
  chromeId: string;
  name: string;
}

const ROOT_DEFINITIONS: RootDefinition[] = [
  { id: "bar", chromeId: "1", name: "书签栏" },
  { id: "other", chromeId: "2", name: "其他书签" },
  { id: "synced", chromeId: "3", name: "移动设备书签" },
];

const ROOT_ID = new Map(ROOT_DEFINITIONS.map((root) => [root.id, root.chromeId]));
const ROOT_VALUE = new Map(ROOT_DEFINITIONS.map((root) => [root.id, root.id === "bar" ? "bookmark_bar" : root.id]));

export class BookmarksApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "BookmarksApiError";
    this.status = status;
  }
}

export function hasChromeBookmarks(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.bookmarks);
}

export function rootChromeId(groupId: string): string {
  return ROOT_ID.get(groupId) ?? "1";
}

function folderKey(id: string): string {
  return `f-${id}`;
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function folderCounts(node: chrome.bookmarks.BookmarkTreeNode): { total: number; direct: number } {
  let total = 0;
  let direct = 0;
  for (const child of node.children ?? []) {
    if (child.url) {
      if (isHttpUrl(child.url)) {
        total += 1;
        direct += 1;
      }
    } else {
      total += folderCounts(child).total;
    }
  }
  return { total, direct };
}

/**
 * Chrome 的 bookmarks 树只有节点 id 和标题，没有根类型字段。
 * 这里优先按稳定的根 id（1/2/3）识别，异常时退回前三个根的顺序。
 */
function resolveRoots(tree: chrome.bookmarks.BookmarkTreeNode[]): Array<{ def: RootDefinition; node: chrome.bookmarks.BookmarkTreeNode }> {
  const root = tree[0];
  const children = root?.children ?? [];
  const byId = new Map(children.map((node) => [node.id, node]));
  return ROOT_DEFINITIONS.map((def, index) => ({
    def,
    node: byId.get(def.chromeId) ?? children[index],
  })).filter((entry): entry is { def: RootDefinition; node: chrome.bookmarks.BookmarkTreeNode } => Boolean(entry.node));
}

export async function fetchBookmarks(): Promise<BookmarksSnapshot> {
  if (!hasChromeBookmarks()) {
    if (import.meta.env.DEV) {
      const { mockSnapshot } = await import("./mock");
      return mockSnapshot();
    }
    throw new BookmarksApiError("当前环境没有 chrome.bookmarks 权限。");
  }

  const tree = await chrome.bookmarks.getTree();
  const roots = resolveRoots(tree);
  const groups: BookmarksGroup[] = [];
  const folders: BookmarksFolder[] = [];
  const items: ChromeBookmark[] = [];
  let skipped = 0;

  const walk = (
    node: chrome.bookmarks.BookmarkTreeNode,
    root: RootDefinition,
    parentFolder: BookmarksFolder | undefined,
    depth: number,
  ) => {
    const counts = folderCounts(node);
    const folder: BookmarksFolder = {
      id: folderKey(node.id),
      chromeId: node.id,
      name: node.title || "未命名文件夹",
      parentId: parentFolder?.id,
      path: parentFolder ? `${parentFolder.path} / ${node.title || "未命名文件夹"}` : root.name,
      root: ROOT_VALUE.get(root.id) ?? root.id,
      groupId: root.id,
      group: root.name,
      depth,
      count: counts.total,
      direct: counts.direct,
    };
    folders.push(folder);

    for (const child of node.children ?? []) {
      if (child.url) {
        if (!isHttpUrl(child.url)) {
          skipped += 1;
          continue;
        }
        const cleanUrl = child.url;
        items.push({
          id: child.id,
          chromeId: child.id,
          name: child.title || hostOf(cleanUrl) || "未命名书签",
          url: cleanUrl,
          host: hostOf(cleanUrl),
          root: ROOT_VALUE.get(root.id) ?? root.id,
          groupId: root.id,
          group: root.name,
          folderId: folder.id,
        });
      } else {
        walk(child, root, folder, depth + 1);
      }
    }
  };

  for (const { def, node } of roots) {
    const rootCounts = folderCounts(node);
    groups.push({ id: def.id, name: def.name, count: rootCounts.total });
    // 根节点本身不作为 Folder 记录，只遍历它的子文件夹和直属书签。
    for (const child of node.children ?? []) {
      if (child.url) {
        if (!isHttpUrl(child.url)) {
          skipped += 1;
          continue;
        }
        items.push({
          id: child.id,
          chromeId: child.id,
          name: child.title || hostOf(child.url) || "未命名书签",
          url: child.url,
          host: hostOf(child.url),
          root: ROOT_VALUE.get(def.id) ?? def.id,
          groupId: def.id,
          group: def.name,
        });
      } else {
        walk(child, def, undefined, 1);
      }
    }
  }

  const now = new Date().toISOString();
  return {
    profile: "Chrome",
    source: "chrome.bookmarks",
    version: now,
    updatedAt: now,
    syncedAt: now,
    count: items.length,
    skipped,
    groups,
    folders,
    items,
  };
}

export async function deleteBookmark(chromeId: string): Promise<void> {
  if (!hasChromeBookmarks()) throw new BookmarksApiError("当前环境没有 chrome.bookmarks 权限。");
  try {
    await chrome.bookmarks.remove(chromeId);
  } catch (cause) {
    throw new BookmarksApiError(cause instanceof Error ? cause.message : "删除 Chrome 书签失败。");
  }
}

export async function updateBookmark(chromeId: string, name: string, url: string): Promise<void> {
  if (!hasChromeBookmarks()) throw new BookmarksApiError("当前环境没有 chrome.bookmarks 权限。");
  try {
    await chrome.bookmarks.update(chromeId, { title: name, url });
  } catch (cause) {
    throw new BookmarksApiError(cause instanceof Error ? cause.message : "更新 Chrome 书签失败。");
  }
}

export async function moveBookmark(chromeId: string, parentChromeId: string, index: number): Promise<void> {
  if (!hasChromeBookmarks()) throw new BookmarksApiError("当前环境没有 chrome.bookmarks 权限。");
  try {
    await chrome.bookmarks.move(chromeId, { parentId: parentChromeId, index });
  } catch (cause) {
    throw new BookmarksApiError(cause instanceof Error ? cause.message : "移动 Chrome 书签失败。");
  }
}

export async function moveBookmarkToFolder(chromeId: string, parentChromeId: string): Promise<void> {
  if (!hasChromeBookmarks()) throw new BookmarksApiError("当前环境没有 chrome.bookmarks 权限。");
  try {
    await chrome.bookmarks.move(chromeId, { parentId: parentChromeId });
  } catch (cause) {
    throw new BookmarksApiError(cause instanceof Error ? cause.message : "移动书签到文件夹失败。");
  }
}

export async function moveFolder(chromeId: string, parentChromeId: string): Promise<void> {
  if (!hasChromeBookmarks()) throw new BookmarksApiError("当前环境没有 chrome.bookmarks 权限。");
  try {
    await chrome.bookmarks.move(chromeId, { parentId: parentChromeId });
  } catch (cause) {
    throw new BookmarksApiError(cause instanceof Error ? cause.message : "移动 Chrome 文件夹失败。");
  }
}

export async function deleteFolder(chromeId: string): Promise<void> {
  if (!hasChromeBookmarks()) throw new BookmarksApiError("当前环境没有 chrome.bookmarks 权限。");
  try {
    await chrome.bookmarks.removeTree(chromeId);
  } catch (cause) {
    throw new BookmarksApiError(cause instanceof Error ? cause.message : "删除 Chrome 文件夹失败。");
  }
}

export async function renameFolder(chromeId: string, name: string): Promise<void> {
  if (!hasChromeBookmarks()) throw new BookmarksApiError("当前环境没有 chrome.bookmarks 权限。");
  try {
    await chrome.bookmarks.update(chromeId, { title: name });
  } catch (cause) {
    throw new BookmarksApiError(cause instanceof Error ? cause.message : "重命名 Chrome 文件夹失败。");
  }
}

export async function createFolder(name: string, parentChromeId: string): Promise<string> {
  if (!hasChromeBookmarks()) throw new BookmarksApiError("当前环境没有 chrome.bookmarks 权限。");
  try {
    const folder = await chrome.bookmarks.create({ parentId: parentChromeId, title: name });
    return folder.id;
  } catch (cause) {
    throw new BookmarksApiError(cause instanceof Error ? cause.message : "新建 Chrome 文件夹失败。");
  }
}
