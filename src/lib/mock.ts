import type { BookmarksSnapshot } from "./api";

/** 仅用于 `npm run dev` 在普通浏览器里预览，扩展运行时不会被打包使用。 */
export function mockSnapshot(): BookmarksSnapshot {
  const now = new Date().toISOString();
  const items = [
    { id: "m1", name: "GitHub", url: "https://github.com/", host: "github.com", groupId: "bar", group: "书签栏", root: "bookmark_bar" },
    { id: "m2", name: "MDN Web Docs", url: "https://developer.mozilla.org/", host: "developer.mozilla.org", groupId: "bar", group: "书签栏", root: "bookmark_bar" },
    { id: "m3", name: "知乎", url: "https://www.zhihu.com/", host: "zhihu.com", groupId: "bar", group: "书签栏", root: "bookmark_bar" },
    { id: "m4", name: "YouTube", url: "https://www.youtube.com/", host: "youtube.com", groupId: "bar", group: "书签栏", root: "bookmark_bar" },
    { id: "m5", name: "Figma", url: "https://www.figma.com/", host: "figma.com", groupId: "bar", group: "书签栏", root: "bookmark_bar" },
    { id: "m6", name: "Next.js 文档", url: "https://nextjs.org/docs", host: "nextjs.org", groupId: "other", group: "其他书签", root: "other", folderId: "f-mf1" },
    { id: "m7", name: "React", url: "https://react.dev/", host: "react.dev", groupId: "other", group: "其他书签", root: "other", folderId: "f-mf1" },
    { id: "m8", name: "Vite", url: "https://vite.dev/", host: "vite.dev", groupId: "other", group: "其他书签", root: "other", folderId: "f-mf1" },
    { id: "m9", name: "Chrome 扩展文档", url: "https://developer.chrome.com/docs/extensions/", host: "developer.chrome.com", groupId: "other", group: "其他书签", root: "other" },
  ].map((item) => ({ ...item, chromeId: item.id }));

  return {
    profile: "Chrome",
    source: "chrome.bookmarks",
    version: now,
    updatedAt: now,
    syncedAt: now,
    count: items.length,
    skipped: 0,
    groups: [
      { id: "bar", name: "书签栏", count: 5 },
      { id: "other", name: "其他书签", count: 4 },
      { id: "synced", name: "移动设备书签", count: 0 },
    ],
    folders: [
      {
        id: "f-mf1",
        chromeId: "mf1",
        name: "开发文档",
        path: "其他书签 / 开发文档",
        root: "other",
        groupId: "other",
        group: "其他书签",
        depth: 1,
        count: 3,
        direct: 3,
      },
    ],
    items,
  };
}

