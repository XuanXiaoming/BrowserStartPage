"use client";

const FONT_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .'+\-＋]*$/u;
const FONT_LINK_TIMEOUT = 8000;
const FALLBACK_FONT_STACK =
  '"Maple Mono NF CN", "Segoe UI Variable Text", "Segoe UI", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

export const DEFAULT_FONT_LABEL = "默认字体";

export interface FontResolution {
  family: string;
  source: "local" | "google";
}

interface LocalFontRule {
  match: string[];
  candidates: string[];
}

/**
 * 中文名通常只是系统字体的别名，真正用于 CSS 的 family 名往往不同。
 * candidates 按优先级排列，全部会通过 FontFace local() 真实探测。
 */
const LOCAL_FONT_RULES: LocalFontRule[] = [
  {
    match: ["微软雅黑", "Microsoft YaHei", "Microsoft YaHei UI"],
    candidates: ["Microsoft YaHei", "Microsoft YaHei UI", "微软雅黑"],
  },
  { match: ["微软雅黑 Light"], candidates: ["Microsoft YaHei Light", "微软雅黑 Light"] },
  { match: ["黑体", "SimHei"], candidates: ["SimHei", "黑体"] },
  { match: ["宋体", "SimSun"], candidates: ["SimSun", "宋体"] },
  { match: ["楷体", "KaiTi"], candidates: ["KaiTi", "楷体"] },
  { match: ["仿宋", "FangSong"], candidates: ["FangSong", "仿宋"] },
  { match: ["等线", "DengXian"], candidates: ["DengXian", "等线"] },
  { match: ["苹方", "苹方-简", "PingFang SC"], candidates: ["PingFang SC", "苹方-简", "苹方"] },
  {
    match: ["霞鹜新晰黑", "LXGW Neo XiHei"],
    candidates: ["LXGW Neo XiHei", "霞鹜新晰黑"],
  },
  {
    match: ["霞鹜新晰黑+", "霞鹜新晰黑＋", "LXGW Neo XiHei Plus"],
    candidates: ["LXGW Neo XiHei Plus", "霞鹜新晰黑＋", "霞鹜新晰黑+"],
  },
  { match: ["霞鹜文楷", "LXGW WenKai"], candidates: ["LXGW WenKai", "霞鹜文楷"] },
  {
    match: [
      "霞鹜文楷等宽",
      "霞鹜文楷等宽 GB",
      "霞鹜文楷等宽 GB 屏幕阅读版",
      "霞鹜文楷等宽GB屏幕阅读版",
      "霞鹜文楷等宽 GB 屏幕阅读版 Regular",
      "LXGW WenKai Mono",
      "LXGW WenKai Mono GB",
      "LXGW WenKai Mono GB Screen",
      "LXGWWenKaiMonoGBScreen",
    ],
    candidates: [
      "LXGW WenKai Mono GB Screen",
      "LXGWWenKaiMonoGBScreen",
      "LXGW WenKai Mono GB",
      "LXGW WenKai Mono",
      "霞鹜文楷等宽 GB 屏幕阅读版",
    ],
  },
  {
    match: ["更纱黑体", "Sarasa Gothic SC", "Sarasa UI SC"],
    candidates: ["Sarasa Gothic SC", "Sarasa UI SC", "更纱黑体"],
  },
  {
    match: ["思源黑体", "Source Han Sans SC"],
    candidates: ["Source Han Sans SC", "思源黑体"],
  },
  {
    match: ["思源宋体", "Source Han Serif SC"],
    candidates: ["Source Han Serif SC", "思源宋体"],
  },
  {
    match: ["鸿蒙黑体", "HarmonyOS Sans SC"],
    candidates: ["HarmonyOS Sans SC", "HarmonyOS Sans"],
  },
  { match: ["小米字体", "MiSans"], candidates: ["MiSans"] },
  { match: ["文泉驿微米黑", "WenQuanYi Micro Hei"], candidates: ["WenQuanYi Micro Hei"] },
];

/** 常见中文名到 Google Fonts 标准 family 名的映射。 */
const GOOGLE_FONT_ALIASES: Record<string, string> = {
  思源黑体: "Noto Sans SC",
  思源宋体: "Noto Serif SC",
  思源等宽: "Noto Sans Mono",
  站酷快乐体: "ZCOOL KuaiLe",
  站酷小薇体: "ZCOOL XiaoWei",
  站酷庆科黄油体: "ZCOOL QingKe HuangYou",
  庆科黄油体: "ZCOOL QingKe HuangYou",
  马善政毛笔楷书: "Ma Shan Zheng",
  龙藏体: "Long Cang",
  志莽行书: "Zhi Mang Xing",
  刘建毛草: "Liu Jian Mao Cao",
  霞鹜文楷TC: "LXGW WenKai TC",
};

const localProbeCache = new Map<string, Promise<boolean>>();

function normalizeKey(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/＋/g, "+")
    .toLowerCase();
}

function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizeFontName(value: string): string | null {
  const name = cleanName(value);
  if (!name || name.length > 60) return null;
  if (name === DEFAULT_FONT_LABEL) return null;
  if (!FONT_NAME_PATTERN.test(name)) return null;
  return name;
}

function fontSourceValue(family: string): string {
  return family.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function probeLocalFont(family: string): Promise<boolean> {
  if (typeof FontFace === "undefined") return Promise.resolve(false);
  const cached = localProbeCache.get(family);
  if (cached) return cached;
  const probe = new FontFace("__od_local_font_probe__", `local("${fontSourceValue(family)}")`)
    .load()
    .then(() => true)
    .catch(() => false);
  localProbeCache.set(family, probe);
  return probe;
}

async function resolveLocalFont(name: string): Promise<string | null> {
  const key = normalizeKey(name);
  const rule = LOCAL_FONT_RULES.find((entry) =>
    entry.match.some((alias) => normalizeKey(alias) === key),
  );

  if (rule) {
    for (const candidate of rule.candidates) {
      if (await probeLocalFont(candidate)) return candidate;
    }
    return null;
  }

  // 其他未列在别名表中的本机字体也可以直接输入真实 family 名。
  const direct = cleanName(name);
  return (await probeLocalFont(direct)) ? direct : null;
}

/**
 * 只接受能从 Google Fonts 真正加载出字体文件的 family。
 * 先让浏览器加载 CSS，再用 document.fonts.load 确认字体可用；失败时不修改页面。
 */
export async function loadWebFont(name: string): Promise<boolean> {
  if (typeof document === "undefined") return false;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.dataset.odFont = name;
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, "+")}&display=swap`;

  const stylesheetLoaded = await new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      link.onload = null;
      link.onerror = null;
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), FONT_LINK_TIMEOUT);
    link.onload = () => finish(true);
    link.onerror = () => finish(false);
    document.head.appendChild(link);
  });

  if (!stylesheetLoaded) {
    link.remove();
    return false;
  }

  let usable = false;
  try {
    // 用中英混合样本，避免只含 CJK 字形的字体被误判。
    const faces = await document.fonts.load(`400 16px "${name}"`, "永字Aa");
    usable = faces.length > 0;
  } catch {
    usable = false;
  }
  if (!usable) {
    link.remove();
    return false;
  }

  document.head
    .querySelectorAll<HTMLLinkElement>("link[data-od-font]")
    .forEach((previous) => {
      if (previous !== link) previous.remove();
    });
  return true;
}

/**
 * 字体解析顺序：本机已安装字体优先，其次 Google Fonts。
 * 返回值中的 family 是真正用于 CSS 的准确 family 名。
 */
export async function resolveFont(input: string): Promise<FontResolution | null> {
  const name = cleanName(input);
  if (!name) return null;

  const local = await resolveLocalFont(name);
  if (local) return { family: local, source: "local" };

  const googleName = GOOGLE_FONT_ALIASES[normalizeKey(name)] ?? name;
  if (await loadWebFont(googleName)) {
    return { family: googleName, source: "google" };
  }
  return null;
}

/** fontName 为空表示恢复 CSS 默认字体。 */
export function applyFontFamily(fontName: string | null): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (!fontName) {
    root.style.removeProperty("--font");
    return;
  }
  root.style.setProperty("--font", `"${fontName}", ${FALLBACK_FONT_STACK}`);
}

export function clearFontLinks(): void {
  if (typeof document === "undefined") return;
  document.head.querySelectorAll("link[data-od-font]").forEach((link) => link.remove());
}
