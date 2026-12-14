"use client";

import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import type { Bookmark } from "@/lib/bookmarks";
import { normalizeUrl, linkLabel, classNames, faviconSources } from "@/lib/utils";
import { CheckIcon, EditIcon, PinIcon, XIcon } from "./icons";

interface BookmarkCardProps {
  item: Bookmark;
  index: number;
  isPinned: boolean;
  onTogglePin: (id: string) => void;
  onSave: (id: string, name: string, url: string) => boolean;
  onDragStart?: (id: string) => void;
  onDragOver?: (id: string, before: boolean) => void;
  onDragLeave?: (id: string) => void;
  onDragEnd?: () => void;
  isDragging?: boolean;
  dropSide?: "before" | "after" | null;
  draggable?: boolean;
  variant?: "grid" | "folder";
  isMerging?: boolean;
  mergeOffset?: { x: number; y: number };
  isArriving?: boolean;
}

// Chrome 在卡片换位/文件夹操作时会重挂图标 DOM；把已经解码的图标缓存成
// data URL，重挂时直接命中，避免短暂退回字母占位。
const iconCache = new Map<string, string>();

function rememberIcon(cacheKey: string, image: HTMLImageElement) {
  try {
    if (!image.naturalWidth || !image.naturalHeight) return;
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(image, 0, 0, size, size);
    const data = canvas.toDataURL("image/png");
    if (data && data.length < 200_000) iconCache.set(cacheKey, data);
  } catch {
    // 第三方图标可能跨域污染 canvas；缓存失败时继续用原 <img>。
  }
}

function iconSignature(image: HTMLImageElement): string | null {
  try {
    const canvas = document.createElement("canvas");
    const size = 32;
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(image, 0, 0, size, size);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

// Chrome 对没有 favicon 缓存的网页会返回一张 32px 的默认地球图。
// 它和真实 32px 图标尺寸相同，必须按内容比对，不能只看尺寸。
let chromeDefaultIcon: Promise<string | null> | null = null;

function getChromeDefaultIcon(): Promise<string | null> {
  if (typeof chrome === "undefined" || !chrome.runtime?.id) return Promise.resolve(null);
  if (!chromeDefaultIcon) {
    chromeDefaultIcon = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(iconSignature(image));
      image.onerror = () => resolve(null);
      image.src = `${chrome.runtime.getURL("_favicon/")}?pageUrl=${encodeURIComponent(
        "https://od-start-page-default-icon.invalid/",
      )}&size=48`;
    });
  }
  return chromeDefaultIcon;
}

export function CardIcon({
  item,
  eager = false,
}: {
  item: Bookmark;
  eager?: boolean;
}) {
  const sources = faviconSources(item.url);
  const cacheKey = item.url;
  const [sourceIndex, setSourceIndex] = useState(0);
  const [cachedSrc, setCachedSrc] = useState<string | null>(() => iconCache.get(cacheKey) ?? null);
  const [loaded, setLoaded] = useState(() => Boolean(iconCache.get(cacheKey)));
  const [weakIndex, setWeakIndex] = useState<number | null>(null);
  const [acceptWeak, setAcceptWeak] = useState(false);
  const source = cachedSrc ?? sources[sourceIndex] ?? "";
  const sourceRef = useRef(source);
  sourceRef.current = source;

  useEffect(() => {
    setSourceIndex(0);
    setWeakIndex(null);
    setAcceptWeak(false);
    const cached = iconCache.get(cacheKey) ?? null;
    setCachedSrc(cached);
    // data URL 可能在 React 绑定 onLoad 之前就已经解码完成，
    // 直接按缓存命中标记，避免 img 已显示但卡片仍是字母占位。
    setLoaded(Boolean(cached));
  }, [cacheKey, item.url]);

  // 第三方 favicon 偶尔会挂起且不触发 onError；每个源最多等 1.5s。
  useEffect(() => {
    if (!source || loaded) return;
    const timer = window.setTimeout(() => {
      if (sourceIndex >= sources.length - 1) {
        if (weakIndex !== null) {
          setAcceptWeak(true);
          setSourceIndex(weakIndex);
          setLoaded(true);
        } else {
          setSourceIndex(sources.length);
        }
      } else {
        setSourceIndex((index) => index + 1);
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [source, sourceIndex, loaded, weakIndex, sources.length]);

  return (
    <span className={classNames("mono", loaded && "has-favicon")} aria-hidden="true">
      <span className="mono-mark">{item.mark}</span>
      {source ? (
        <img
          key={source}
          className="site-favicon"
          src={source}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={async (event) => {
            const image = event.currentTarget;
            const currentSource = source;
            const isChromeFavicon = currentSource.includes("/_favicon/");
            if (isChromeFavicon) {
              const [defaultIcon, currentIcon] = await Promise.all([
                getChromeDefaultIcon(),
                Promise.resolve(iconSignature(image)),
              ]);
              if (sourceRef.current !== currentSource) return;
              if (defaultIcon && currentIcon === defaultIcon) {
                iconCache.delete(cacheKey);
                setLoaded(false);
                setSourceIndex(sources.length);
                return;
              }
            }
            if (!cachedSrc) rememberIcon(cacheKey, image);
            const isTooSmall = isChromeFavicon ? false : image.naturalWidth < 32;
            if (!isTooSmall || acceptWeak || sourceIndex >= sources.length - 1) {
              setLoaded(true);
            } else {
              setWeakIndex(sourceIndex);
              setLoaded(false);
              setSourceIndex((index) => index + 1);
            }
          }}
          onError={() => {
            if (cachedSrc) {
              // 缓存数据失效时丢弃，回到正常的源链。
              iconCache.delete(cacheKey);
              setCachedSrc(null);
              setSourceIndex(0);
              setLoaded(false);
              return;
            }
            setLoaded(false);
            if (sourceIndex >= sources.length - 1) {
              if (weakIndex !== null) {
                setAcceptWeak(true);
                setSourceIndex(weakIndex);
                setLoaded(true);
              } else {
                setSourceIndex(sources.length);
              }
            } else {
              setSourceIndex((index) => index + 1);
            }
          }}
        />
      ) : null}
    </span>
  );
}

export function BookmarkCard({
  item,
  index,
  isPinned,
  onTogglePin,
  onSave,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDragEnd,
  isDragging = false,
  dropSide = null,
  draggable = true,
  variant = "grid",
  isMerging = false,
  mergeOffset,
  isArriving = false,
}: BookmarkCardProps) {
  const [editing, setEditing] = useState(false);
  const [entering, setEntering] = useState(true);
  const [name, setName] = useState(item.name);
  const [url, setUrl] = useState(item.url);
  const [nameInvalid, setNameInvalid] = useState(false);
  const [urlInvalid, setUrlInvalid] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const didDragRef = useRef(false);
  const dragBlockedRef = useRef(false);

  const delay = Math.min(index, 18) * 26;

  useEffect(() => {
    if (!editing) return;
    const input = nameRef.current;
    input?.focus();
    input?.select();
  }, [editing]);

  useEffect(() => {
    if (isArriving) setEntering(false);
  }, [isArriving]);

  const startEdit = () => {
    setName(item.name);
    setUrl(item.url);
    setNameInvalid(false);
    setUrlInvalid(false);
    setEntering(false);
    setEditing(true);
  };

  const cancelEdit = () => {
    const hadFocus = Boolean(cardRef.current?.contains(document.activeElement));
    setEditing(false);
    setNameInvalid(false);
    setUrlInvalid(false);
    if (hadFocus) {
      window.requestAnimationFrame(() => linkRef.current?.focus());
    }
  };

  const saveEdit = () => {
    const nextName = name.trim();
    const nextUrl = normalizeUrl(url);
    setNameInvalid(!nextName);
    setUrlInvalid(!nextUrl);
    if (!nextName) {
      nameRef.current?.focus();
      return;
    }
    if (!nextUrl) {
      cardRef.current?.querySelector<HTMLInputElement>(".edit-url")?.focus();
      return;
    }
    if (onSave(item.id, nextName, nextUrl)) {
      setEditing(false);
      window.requestAnimationFrame(() => linkRef.current?.focus());
    }
  };

  const onCardClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("a, button, input")) return;
    if (editing || didDragRef.current) return;
    window.open(item.url, "_blank", "noopener,noreferrer");
  };

  const handleDragStart = (event: DragEvent<HTMLDivElement>) => {
    if (!draggable || !onDragStart || editing || dragBlockedRef.current) {
      event.preventDefault();
      return;
    }
    didDragRef.current = true;
    setEntering(false);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", item.id);
    onDragStart(item.id);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!onDragOver || editing) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const rect = event.currentTarget.getBoundingClientRect();
    const before = event.clientX < rect.left + rect.width / 2;
    onDragOver(item.id, before);
  };

  const handleDragEnd = () => {
    onDragEnd?.();
    window.setTimeout(() => {
      didDragRef.current = false;
    }, 80);
  };

  const onCardKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!editing) return;
    if (event.key === "Enter" && (event.target as HTMLElement).tagName === "INPUT") {
      event.preventDefault();
      saveEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancelEdit();
    }
  };

  return (
    <div
      className={classNames(
        "card",
        variant === "folder" && "is-folder-card",
        entering && !isArriving && "enter",
        editing && "is-editing",
        isDragging && "is-dragging",
        isMerging && "is-merging",
        isArriving && "is-arriving",
        dropSide === "before" && "drop-before",
        dropSide === "after" && "drop-after",
      )}
      data-id={item.id}
      data-dragging={isDragging ? "true" : undefined}
      style={
        {
          "--d": `${delay}ms`,
          "--h": item.hue,
          "--merge-x": `${mergeOffset?.x ?? 0}px`,
          "--merge-y": `${mergeOffset?.y ?? 0}px`,
        } as CSSProperties
      }
      ref={cardRef}
      draggable={draggable && !editing}
      onClick={onCardClick}
      onKeyDown={onCardKeyDown}
      onMouseDownCapture={(event) => {
        const target = event.target as HTMLElement;
        dragBlockedRef.current = Boolean(target.closest("button, input"));
      }}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragLeave={(event) => {
        if (!onDragLeave) return;
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        onDragLeave(item.id);
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDragEnd?.();
      }}
      onDragEnd={handleDragEnd}
      onAnimationEnd={(event) => {
        if (event.animationName !== "card-in") return;
        setEntering(false);
      }}
    >
      <div className="card-main">
        <CardIcon item={item} />
        <a
          className="card-link"
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          title={`${item.name} · ${linkLabel(item.url)}`}
          ref={linkRef}
          draggable={false}
        >
          <span className="card-text">
            <span className="card-name od-truncate">{item.name}</span>
            <span className="card-host od-truncate">{linkLabel(item.url)}</span>
          </span>
        </a>

        <div className="card-edit">
          <div className="card-fields">
            <input
              className={classNames("edit-name", nameInvalid && "is-invalid")}
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameInvalid(false);
              }}
              aria-label="网页名称"
              autoComplete="off"
              spellCheck={false}
              ref={nameRef}
            />
            <input
              className={classNames("edit-url", urlInvalid && "is-invalid")}
              type="text"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                setUrlInvalid(false);
              }}
              aria-label="网页链接"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        </div>
      </div>

      <div className="card-actions">
        <button
          type="button"
          className="edit-btn"
          data-id={item.id}
          aria-label={editing ? "保存修改" : `编辑 ${item.name}`}
          title={editing ? "保存" : "编辑"}
          onClick={(event) => {
            event.preventDefault();
            if (editing) saveEdit();
            else startEdit();
          }}
        >
          <EditIcon />
          <CheckIcon />
        </button>

        <button
          type="button"
          className="pin-btn"
          data-id={item.id}
          aria-pressed={editing ? undefined : isPinned}
          aria-label={editing ? "取消编辑" : `${isPinned ? "取消置顶 " : "置顶 "}${item.name}`}
          title={editing ? "取消" : isPinned ? "取消置顶" : "置顶"}
          onClick={(event) => {
            event.preventDefault();
            if (editing) cancelEdit();
            else onTogglePin(item.id);
          }}
        >
          <PinIcon className="ico-pin" size={14} />
          <XIcon className="ico-x" />
        </button>
      </div>
    </div>
  );
}
