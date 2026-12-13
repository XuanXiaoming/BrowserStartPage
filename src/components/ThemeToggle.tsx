"use client";

import { THEME_LABEL, useTheme } from "@/hooks/useTheme";
import { ThemeAutoIcon, ThemeDarkIcon, ThemeLightIcon } from "./icons";

export function ThemeToggle() {
  const { theme, cycleTheme } = useTheme();

  return (
    <button
      type="button"
      className="theme-toggle"
      id="themeToggle"
      data-choice={theme}
      aria-label={`切换颜色主题，当前：${THEME_LABEL[theme]}`}
      onClick={cycleTheme}
      suppressHydrationWarning
    >
      <ThemeAutoIcon className="theme-ico theme-ico-auto" />
      <ThemeLightIcon className="theme-ico theme-ico-light" />
      <ThemeDarkIcon className="theme-ico theme-ico-dark" />
    </button>
  );
}
