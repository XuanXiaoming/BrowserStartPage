"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MAX_CUSTOM_PINS, MAX_PINNED, type Bookmark } from "@/lib/bookmarks";
import { linkLabel, normalizeUrl } from "@/lib/utils";
import { useOpenTransition } from "@/hooks/useOpenTransition";
import { classNames } from "@/lib/utils";
import { CheckIcon, ChevronDown, PinIcon, PlusIcon, XIcon } from "./icons";

interface PinMenuProps {
  bookmarks: Bookmark[];
  pinnedIds: string[];
  customPins: Bookmark[];
  onUnpin: (id: string) => void;
  onAddCustom: (name: string, url: string) => boolean;
  onRemoveCustom: (id: string) => void;
}

export function PinMenu({
  bookmarks,
  pinnedIds,
  customPins,
  onUnpin,
  onAddCustom,
  onRemoveCustom,
}: PinMenuProps) {
  const { mounted, isOpen, show, hide } = useOpenTransition(220);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);
  const [bump, setBump] = useState(0);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [addError, setAddError] = useState("");
  const total = pinnedIds.length + customPins.length;
  const atPinLimit = total >= MAX_PINNED;
  const customFull = customPins.length >= MAX_CUSTOM_PINS;
  const addDisabled = atPinLimit || customFull;
  const previousCount = useRef(total);

  // 置顶数量变化时让数字弹一下（原页面是给 .bm-count 加 is-bump）。
  useEffect(() => {
    if (previousCount.current === total) return;
    previousCount.current = total;
    setBump((value) => value + 1);
  }, [total]);

  useEffect(() => {
    if (isOpen) return;
    setAdding(false);
    setAddError("");
    setNewName("");
    setNewUrl("");
  }, [isOpen]);

  useEffect(() => {
    if (!adding) return;
    const frame = window.requestAnimationFrame(() => urlInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [adding]);

  // 菜单里过长的名称跑马灯：测量真实溢出宽度后写入 CSS 变量。
  useEffect(() => {
    if (!isOpen) return;
    const sync = () => {
      menuRef.current?.querySelectorAll<HTMLElement>(".bm-name").forEach((label) => {
        const inner = label.firstElementChild as HTMLElement | null;
        if (!inner) return;
        const overflow = label.scrollWidth - label.clientWidth;
        if (overflow > 3) {
          const seconds = Math.min(9, 3.6 + overflow / 42);
          label.classList.add("is-marquee");
          label.style.setProperty("--shift", `-${overflow}px`);
          label.style.setProperty("--marquee-dur", `${seconds.toFixed(2)}s`);
        } else {
          label.classList.remove("is-marquee");
          label.style.removeProperty("--shift");
          label.style.removeProperty("--marquee-dur");
        }
      });
    };
    const frame = window.requestAnimationFrame(sync);
    window.addEventListener("resize", sync);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", sync);
    };
  }, [bookmarks, customPins, isOpen, pinnedIds, adding]);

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

  const items = [...pinnedIds]
    .map((id) => bookmarks.find((item) => item.id === id))
    .filter((item): item is Bookmark => Boolean(item))
    .reverse();
  const customItems = [...customPins].reverse();

  const open = (focusFirst: boolean) => {
    show();
    if (focusFirst) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          menuRef.current?.querySelector<HTMLElement>(".bm-link")?.focus();
        });
      });
    }
  };

  const close = (restoreFocus: boolean) => {
    hide();
    if (restoreFocus) triggerRef.current?.focus();
  };

  const focusFirstOrTrigger = () => {
    window.requestAnimationFrame(() => {
      const first = menuRef.current?.querySelector<HTMLElement>(".bm-link");
      if (first) first.focus();
      else triggerRef.current?.focus();
    });
  };

  const submitCustom = () => {
    const normalized = normalizeUrl(newUrl);
    if (!normalized) {
      setAddError("请输入有效的网址，例如 https://example.com");
      urlInputRef.current?.focus();
      return;
    }
    if (atPinLimit) {
      setAddError(`置顶最多 ${MAX_PINNED} 个；请先取消一个置顶`);
      return;
    }
    if (customFull) {
      setAddError(`自定义置顶最多 ${MAX_CUSTOM_PINS} 个`);
      return;
    }
    if (!onAddCustom(newName.trim(), normalized)) {
      setAddError("添加失败，请检查网址或置顶数量");
      return;
    }
    setAdding(false);
    setAddError("");
    setNewName("");
    setNewUrl("");
    focusFirstOrTrigger();
  };

  const renderEntry = (item: Bookmark, custom: boolean) => (
    <div className={classNames("bm-item", custom && "is-custom")} role="none" key={item.id}>
      <a
        className="bm-link"
        role="menuitem"
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        title={`${item.name} · ${linkLabel(item.url)}`}
      >
        <span className="bm-mono" style={{ "--h": item.hue } as CSSProperties} aria-hidden="true">
          {item.mark}
        </span>
        <span className="bm-text">
          <span className="bm-name">
            <span className="bm-name-inner">{item.name}</span>
          </span>
          <span className="bm-host">{linkLabel(item.url)}</span>
        </span>
      </a>
      <button
        type="button"
        className="bm-unpin"
        data-id={item.id}
        aria-label={custom ? `移除 ${item.name}` : `取消置顶 ${item.name}`}
        title={custom ? "移除自定义置顶" : "取消置顶"}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (custom) onRemoveCustom(item.id);
          else onUnpin(item.id);
          window.setTimeout(focusFirstOrTrigger, 0);
        }}
      >
        {custom ? <XIcon /> : <PinIcon size={14} />}
      </button>
    </div>
  );

  return (
    <div className="bm-picker" ref={rootRef}>
      <button
        type="button"
        className="bm-btn"
        id="bmBtn"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls="bmMenu"
        aria-label={`打开置顶书签，共 ${total} 个`}
        ref={triggerRef}
        onClick={() => {
          if (!isOpen) {
            show();
            return;
          }
          hide();
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          if (!isOpen) open(true);
          else menuRef.current?.querySelector<HTMLElement>(".bm-link")?.focus();
        }}
      >
        <PinIcon size={17} />
        <span key={bump} className={classNames("bm-count", bump > 0 && "is-bump")} id="bmCount">
          {total}
        </span>
        <ChevronDown className="bm-caret" size={12} />
      </button>

      <div
        className={classNames("bm-menu", isOpen && "is-open")}
        id="bmMenu"
        role="menu"
        aria-label="置顶书签"
        hidden={!mounted}
        ref={menuRef}
        style={{ width: 280 }}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest(".bm-link")) close(false);
        }}
        onKeyDown={(event) => {
          if ((event.target as HTMLElement).tagName === "INPUT") return;
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          const links = Array.from(menuRef.current?.querySelectorAll<HTMLElement>(".bm-link") ?? []);
          if (!links.length) return;
          const current = links.indexOf(document.activeElement as HTMLElement);
          const direction = event.key === "ArrowDown" ? 1 : -1;
          links[(current + direction + links.length) % links.length].focus();
        }}
      >
        {items.length === 0 && customItems.length === 0 ? (
          <p className="bm-empty">还没有置顶书签。把鼠标移到下方书签上，点右侧图钉即可置顶。</p>
        ) : (
          <>
            {items.map((item) => renderEntry(item, false))}
            {customItems.map((item) => renderEntry(item, true))}
          </>
        )}

        {adding ? (
          <form
            className="bm-add-form"
            onSubmit={(event) => {
              event.preventDefault();
              submitCustom();
            }}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              setAdding(false);
              setAddError("");
              window.requestAnimationFrame(() => urlInputRef.current?.blur());
            }}
          >
            <input
              className="bm-add-input"
              type="text"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="名称（可选，默认用域名）"
              aria-label="自定义置顶名称"
              autoComplete="off"
              spellCheck={false}
              ref={nameInputRef}
            />
            <input
              className={classNames("bm-add-input", addError && "is-invalid")}
              type="text"
              value={newUrl}
              onChange={(event) => {
                setNewUrl(event.target.value);
                setAddError("");
              }}
              placeholder="https://example.com"
              aria-label="自定义置顶网址"
              aria-invalid={Boolean(addError)}
              autoComplete="off"
              spellCheck={false}
              ref={urlInputRef}
            />
            {addError ? <p className="bm-add-error">{addError}</p> : null}
            <div className="bm-add-actions">
              <button type="submit" className="bm-add-confirm" title="保存">
                <CheckIcon size={14} />
                <span>保存</span>
              </button>
              <button
                type="button"
                className="bm-add-cancel"
                title="取消"
                onClick={() => {
                  setAdding(false);
                  setAddError("");
                }}
              >
                <XIcon />
                <span>取消</span>
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="bm-add"
            disabled={addDisabled}
            title={
              atPinLimit
                ? `置顶已满 ${MAX_PINNED} 个，先取消一个`
                : customFull
                  ? `自定义置顶已满 ${MAX_CUSTOM_PINS} 个`
                  : "添加自定义置顶网页"
            }
            onClick={() => {
              setAdding(true);
              setAddError("");
            }}
          >
            <PlusIcon size={16} />
            <span>
              {atPinLimit
                ? `置顶已满（${MAX_PINNED}）`
                : customFull
                  ? `自定义已满（${MAX_CUSTOM_PINS}）`
                  : "添加网页"}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
