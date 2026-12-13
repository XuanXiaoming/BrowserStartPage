"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { classNames } from "@/lib/utils";
import { useOpenTransition } from "@/hooks/useOpenTransition";
import { ChevronDown } from "./icons";

export interface CategoryOption {
  id: string;
  name: string;
  total: number;
}

interface DefaultPickerProps {
  value: string;
  valueLabel: string;
  total: number;
  options: CategoryOption[];
  onSelect: (category: string) => void;
}

export function DefaultPicker({ value, valueLabel, total, options, onSelect }: DefaultPickerProps) {
  const { mounted, isOpen, show, hide } = useOpenTransition(200);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      hide();
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      hide();
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [hide, isOpen]);

  const open = (focusCurrent: boolean) => {
    show();
    if (focusCurrent) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const current = menuRef.current?.querySelector<HTMLElement>(`[data-cat="${value}"]`);
          (current ?? menuRef.current?.querySelector<HTMLElement>("[data-cat]"))?.focus();
        });
      });
    }
  };

  const close = (restoreFocus: boolean) => {
    hide();
    if (restoreFocus) triggerRef.current?.focus();
  };

  const choose = (category: string) => {
    onSelect(category);
    close(true);
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>("[data-cat]") ?? []);
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    const direction = event.key === "ArrowDown" ? 1 : -1;
    items[(current + direction + items.length) % items.length].focus();
  };

  return (
    <div
      className="default-picker"
      id="defaultPicker"
      title="设置默认打开页面时显示的书签分类"
      ref={rootRef}
      onClick={(event) => {
        if (menuRef.current?.contains(event.target as Node)) return;
        if (isOpen) close(false);
        else open(false);
      }}
    >
      <span className="default-label" id="defaultLabel">
        默认
      </span>
      <button
        type="button"
        className="default-trigger"
        id="defaultTrigger"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls="defaultMenu"
        aria-labelledby="defaultLabel defaultValue"
        aria-label={`默认分类：${valueLabel}，共 ${total} 个书签`}
        ref={triggerRef}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          if (!isOpen) open(true);
        }}
      >
        <span className="default-value" id="defaultValue">
          {valueLabel} · {total}
        </span>
        <ChevronDown className="default-caret" size={11} />
      </button>

      <div
        className={classNames("default-menu", isOpen && "is-open")}
        id="defaultMenu"
        role="listbox"
        aria-label="默认分类"
        hidden={!mounted}
        ref={menuRef}
        onKeyDown={onMenuKeyDown}
      >
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className="default-option"
            role="option"
            data-cat={option.id}
            aria-selected={option.id === value}
            onClick={(event) => {
              event.stopPropagation();
              choose(option.id);
            }}
          >
            <span>{option.name}</span>
            <span className="default-count">{option.total}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
