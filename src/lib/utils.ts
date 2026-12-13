/** 与原 index.html 完全一致的 URL 展示规则：去掉协议、www 前缀和末尾斜杠。 */
export function linkLabel(url: string): string {
  return String(url || "")
    .trim()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");
}

/** 仅接受 http / https，裸域名自动补 https://。 */
export function normalizeUrl(raw: string): string | null {
  let value = String(raw || "").trim();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  return parsed.href;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * 扩展环境只使用 Chrome 官方的 _favicon 接口：它直接复用浏览器自己的
 * favicon 缓存，不联网、不读 SQLite，和地址栏/tab 上的图标一致。
 * 普通浏览器 dev 预览没有该接口，才退回公共 favicon 服务。
 */
export function faviconSources(rawUrl: string): string[] {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return [];
    const host = parsed.hostname.replace(/^www\./, "");
    const origin = parsed.origin;

    if (typeof chrome !== "undefined" && chrome.runtime?.id && chrome.bookmarks) {
      const pageUrl = encodeURIComponent(rawUrl);
      return [`${chrome.runtime.getURL("_favicon/")}?pageUrl=${pageUrl}&size=64`];
    }

    return [
      `https://favicon.im/${host}?larger=true`,
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`,
      `https://icons.duckduckgo.com/ip3/${host}.ico`,
      `${origin}/favicon.ico`,
    ];
  } catch {
    return [];
  }
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
