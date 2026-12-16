"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ENGINE_IDS, ENGINES, isEngineId, type EngineId } from "@/lib/engines";
import { readStore, STORE_ENGINE, writeStore } from "@/lib/storage";
import { classNames } from "@/lib/utils";
import { useOpenTransition } from "@/hooks/useOpenTransition";
import { ArrowRightIcon, ChevronDown, EngineCheck, SearchIcon } from "./icons";

export function SearchBar() {
  const [engine, setEngine] = useState<EngineId>("google");
  const [query, setQuery] = useState("");
  const { mounted, isOpen, show, hide } = useOpenTransition(220);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const focusOnOpen = useRef(false);

  useEffect(() => {
    const saved = readStore(STORE_ENGINE);
    if (isEngineId(saved)) setEngine(saved);
  }, []);

  useEffect(() => {
    if (!isOpen || !focusOnOpen.current) return;
    focusOnOpen.current = false;
    const current = optionRefs.current[ENGINE_IDS.indexOf(engine)] ?? optionRefs.current[0];
    current?.focus();
  }, [engine, isOpen]);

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

  // 原页面的自动聚焦：仅在支持 hover 的精确指针设备上抢焦点。
  useEffect(() => {
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, []);

  // "/" 与 Ctrl/Cmd + K 聚焦搜索框。
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const typing =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable);
      if (typing) return;
      if (event.key === "/") {
        event.preventDefault();
        inputRef.current?.focus();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const openMenu = (focusFirst: boolean) => {
    focusOnOpen.current = focusFirst;
    show();
  };

  const closeMenu = (restoreFocus: boolean) => {
    hide();
    if (restoreFocus) triggerRef.current?.focus();
  };

  const selectEngine = (id: EngineId) => {
    setEngine(id);
    writeStore(STORE_ENGINE, id);
    closeMenu(true);
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      closeMenu(false);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = optionRefs.current.filter((item): item is HTMLButtonElement => Boolean(item));
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = 0;
    if (event.key === "End") next = items.length - 1;
    else if (event.key === "ArrowDown") next = (current + 1 + items.length) % items.length;
    else if (event.key === "ArrowUp") next = (current - 1 + items.length) % items.length;
    items[next].focus();
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = query.trim();
    if (!value) {
      inputRef.current?.focus();
      return;
    }
    window.open(`${ENGINES[engine].url}${encodeURIComponent(value)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <form
      className="search"
      id="searchForm"
      role="search"
      aria-label="网页搜索"
      noValidate
      onSubmit={onSubmit}
    >
      <div className="engine" ref={rootRef}>
        <button
          type="button"
          className="engine-btn"
          id="engineBtn"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          aria-controls="engineMenu"
          aria-label="切换搜索引擎"
          ref={triggerRef}
          onClick={() => (isOpen ? closeMenu(false) : openMenu(false))}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            if (!isOpen) {
              openMenu(true);
            } else {
              const current = optionRefs.current[ENGINE_IDS.indexOf(engine)] ?? optionRefs.current[0];
              current?.focus();
            }
          }}
        >
          <span id="engineLabel">{ENGINES[engine].name}</span>
          <ChevronDown size={12} />
        </button>
        <div
          className={classNames("engine-menu", isOpen && "is-open")}
          id="engineMenu"
          role="menu"
          aria-label="选择搜索引擎"
          hidden={!mounted}
          ref={menuRef}
          style={{ width: 160 }}
          onKeyDown={onMenuKeyDown}
        >
          {ENGINE_IDS.map((id, index) => (
            <button
              key={id}
              type="button"
              className="engine-option"
              role="menuitemradio"
              aria-checked={id === engine}
              data-engine={id}
              ref={(node) => {
                optionRefs.current[index] = node;
              }}
              onClick={() => selectEngine(id)}
            >
              <span>{ENGINES[id].name}</span>
              <EngineCheck />
            </button>
          ))}
        </div>
      </div>

      <span className="engine-divider" aria-hidden="true" />

      <SearchIcon className="search-glyph" size={18} />

      <input
        id="searchInput"
        ref={inputRef}
        type="search"
        name="q"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="搜索网页"
        aria-label="搜索关键字"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
      />

      <button
        type="submit"
        className="search-submit"
        aria-label="搜索"
        title="搜索（/ 或 Ctrl+K 聚焦）"
      >
        <ArrowRightIcon size={16} />
      </button>
    </form>
  );
}
