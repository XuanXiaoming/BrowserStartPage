import { useCallback, useEffect, useState } from "react";
import { readStore, STORE_THEME, writeStore } from "@/lib/storage";

export const THEME_CHOICES = ["auto", "light", "dark"] as const;

export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const THEME_LABEL: Record<ThemeChoice, string> = {
  auto: "自动",
  light: "白天",
  dark: "黑夜",
};

function isThemeChoice(value: string | null): value is ThemeChoice {
  return value === "auto" || value === "light" || value === "dark";
}

function prefersDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function syncMetaColor(choice: ThemeChoice): void {
  const dark = choice === "dark" || (choice === "auto" && prefersDark());
  document.getElementById("themeColor")?.setAttribute("content", dark ? "#070a12" : "#eef0f4");
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeChoice>("auto");

  const applyTheme = useCallback((choice: ThemeChoice, persist: boolean) => {
    const root = document.documentElement;
    root.setAttribute("data-theme", choice);
    // auto 必须清掉手动主题留下的内联 color-scheme，否则系统切回浅色时仍停留深色。
    if (choice === "auto") {
      root.style.removeProperty("color-scheme");
    } else {
      root.style.colorScheme = choice;
    }
    setTheme(choice);
    syncMetaColor(choice);
    if (persist) writeStore(STORE_THEME, choice);
  }, []);

  // 首屏主题已由 layout 里的内联脚本设置，这里只同步 React 状态，避免闪烁。
  useEffect(() => {
    const saved = readStore(STORE_THEME);
    const initial: ThemeChoice = isThemeChoice(saved) ? saved : "auto";
    setTheme(initial);
    syncMetaColor(initial);
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (theme === "auto") syncMetaColor("auto");
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [theme]);

  const cycleTheme = useCallback(() => {
    const index = THEME_CHOICES.indexOf(theme);
    const next = THEME_CHOICES[(index + 1) % THEME_CHOICES.length];
    applyTheme(next, true);
  }, [applyTheme, theme]);

  return { theme, cycleTheme };
}
