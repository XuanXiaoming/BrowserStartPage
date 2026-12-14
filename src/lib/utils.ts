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
 * Chrome 的 _favicon 接口在没有缓存图标时会返回一张默认地球图，不能据此
 * 判断网页真的没有 logo。置顶菜单只有少量条目，优先走公共 favicon 服务
 * 保证收藏和自定义添加的网页都能拿到真实图标，最后再回退到 _favicon。
 * 普通书签卡片仍优先使用本机 _favicon 缓存，避免大量外网请求。
 */
export function faviconSources(rawUrl: string, preferExternal = false): string[] {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return [];
    const host = parsed.hostname.replace(/^www\./, "");
    const origin = parsed.origin;

    const external = [
      `https://favicon.im/${host}?larger=true`,
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`,
      `https://icons.duckduckgo.com/ip3/${host}.ico`,
      `${origin}/favicon.ico`,
    ];

    if (typeof chrome !== "undefined" && chrome.runtime?.id && chrome.bookmarks) {
      const pageUrl = encodeURIComponent(rawUrl);
      const chromeIcon = `${chrome.runtime.getURL("_favicon/")}?pageUrl=${pageUrl}&size=48`;
      return preferExternal ? [...external, chromeIcon] : [chromeIcon, ...external];
    }

    return external;
  } catch {
    return [];
  }
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
