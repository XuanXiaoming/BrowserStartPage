import { MAX_CUSTOM_PINS, MAX_PINNED, type Bookmark, type BookmarkEdit } from "./bookmarks";

/** 沿用原页面的 key，老用户的主题 / 引擎 / 置顶 / 编辑记录可以无缝带过来。 */
export const STORE_THEME = "od-start-theme";
export const STORE_ENGINE = "od-start-engine";
export const STORE_PINS = "od-start-pins";
export const STORE_EDITS = "od-start-edits";
export const STORE_DEFAULT = "od-start-default-cat";
export const STORE_ORDER = "od-start-order";
export const STORE_CUSTOM = "od-start-custom-pins";
export const STORE_DELETE_CONFIRM = "od-start-delete-confirm";
export const STORE_FONT = "od-start-font";

export function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStore(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 私密模式 / 配额满时静默失败，和原页面一致 */
  }
}

export function loadEdits(): Record<string, BookmarkEdit> {
  const raw = readStore(STORE_EDITS);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, BookmarkEdit>;
  } catch {
    return {};
  }
}

/** 只保留字符串 ID；是否仍存在于 Chrome 书签里由 StartPage 再校验。 */
export function parsePinned(raw: string | null): Set<string> {
  if (raw !== null) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const ids = parsed.filter((entry): entry is string => typeof entry === "string" && entry.length > 0);
        return new Set(ids.slice(0, MAX_PINNED));
      }
    } catch {
      /* fall through */
    }
  }
  return new Set();
}

export function loadPinned(): Set<string> {
  return parsePinned(readStore(STORE_PINS));
}

/** 用户手动拖拽后的全局顺序；只保存 ID，失效 ID 由页面过滤掉。 */
export function loadOrder(): string[] {
  const raw = readStore(STORE_ORDER);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const entry of parsed) {
      if (typeof entry !== "string" || !entry || seen.has(entry)) continue;
      seen.add(entry);
      ids.push(entry);
    }
    return ids;
  } catch {
    return [];
  }
}

export function loadCategory(): string {
  const saved = readStore(STORE_DEFAULT);
  // 旧版的「全部」以及已失效的示例分类都回退到 Chrome 书签栏；
  // 有效根目录由 StartPage 用实时分组再校验。
  if (!saved || saved === "全部" || saved === "all") return "bar";
  return saved;
}

/** 自定义置顶完全存在本地；字段做一次校验，坏记录静默丢弃。 */
export function loadCustomPins(): Bookmark[] {
  const raw = readStore(STORE_CUSTOM);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const pins: Bookmark[] = [];
    const seen = new Set<string>();
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Partial<Bookmark>;
      if (
        typeof item.id !== "string" ||
        typeof item.name !== "string" ||
        typeof item.url !== "string" ||
        !item.id ||
        !item.name ||
        !item.url ||
        seen.has(item.id)
      ) {
        continue;
      }
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(item.url);
      } catch {
        continue;
      }
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") continue;
      seen.add(item.id);
      pins.push({
        ...item,
        id: item.id,
        name: item.name,
        host: typeof item.host === "string" ? item.host : parsedUrl.hostname,
        url: parsedUrl.toString(),
        root: "custom",
        group: "自定义",
        groupId: "custom",
        custom: true,
        mark: typeof item.mark === "string" && item.mark ? item.mark : "★",
        hue: typeof item.hue === "number" ? item.hue : 24,
      });
      if (pins.length >= MAX_CUSTOM_PINS) break;
    }
    return pins;
  } catch {
    return [];
  }
}

export function saveCustomPins(pins: Bookmark[]): void {
  writeStore(STORE_CUSTOM, JSON.stringify(pins.slice(0, MAX_CUSTOM_PINS)));
}

/** 删除前的二次确认默认开启；只有用户明确关闭时才写 "0"。 */
export function loadDeleteConfirm(): boolean {
  return readStore(STORE_DELETE_CONFIRM) !== "0";
}

/** 留空的字体名表示使用页面默认字体。 */
export function loadFont(): string {
  const value = readStore(STORE_FONT)?.trim() ?? "";
  return value.length <= 60 ? value : "";
}
