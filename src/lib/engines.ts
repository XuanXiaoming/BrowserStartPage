export const ENGINES = {
  google: { name: "Google", url: "https://www.google.com/search?q=" },
  bing: { name: "Bing", url: "https://www.bing.com/search?q=" },
  baidu: { name: "百度", url: "https://www.baidu.com/s?wd=" },
  duckduckgo: { name: "DuckDuckGo", url: "https://duckduckgo.com/?q=" },
} as const;

export type EngineId = keyof typeof ENGINES;

export const ENGINE_IDS: EngineId[] = ["google", "bing", "baidu", "duckduckgo"];

export function isEngineId(value: string | null): value is EngineId {
  return value !== null && Object.prototype.hasOwnProperty.call(ENGINES, value);
}
