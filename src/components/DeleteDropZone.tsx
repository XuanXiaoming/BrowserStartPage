"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { classNames } from "@/lib/utils";
import { TrashIcon } from "./icons";

interface DeleteDropZoneProps {
  active: boolean;
  itemName?: string;
  kind?: "bookmark" | "folder";
  onRequestDelete: () => void;
}

/**
 * The trash can only exists while a bookmark is being dragged. It is rendered
 * in a body portal so a transformed/overflow grid can never clip it.
 */
export function DeleteDropZone({ active, itemName, kind = "bookmark", onRequestDelete }: DeleteDropZoneProps) {
  const [over, setOver] = useState(false);
  const requestedRef = useRef(false);

  useEffect(() => {
    if (!active) {
      setOver(false);
      requestedRef.current = false;
      return;
    }
    const requestOnce = () => {
      if (!over || requestedRef.current) return;
      requestedRef.current = true;
      onRequestDelete();
    };
    // Chromium sometimes ends an HTML5 drag without a drop event when the
    // source is inside a transformed grid; releasing over the trash must still
    // open the confirmation instead of silently doing nothing.
    window.addEventListener("dragend", requestOnce, true);
    return () => window.removeEventListener("dragend", requestOnce, true);
  }, [active, over, onRequestDelete]);

  if (!active || typeof document === "undefined") return null;

  const allowDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    setOver(true);
  };

  return createPortal(
    <div className="delete-zone-layer">
      <div
        className={classNames("delete-zone", over && "is-over")}
        data-testid="delete-zone"
        role="presentation"
        onDragEnter={allowDrop}
        onDragOver={allowDrop}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setOver(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOver(false);
          if (active) {
            requestedRef.current = true;
            onRequestDelete();
          }
        }}
      >
        <TrashIcon className="delete-zone-icon" size={58} />
        <span className="delete-zone-title">{kind === "folder" ? "删除文件夹" : "删除书签"}</span>
        <span className="delete-zone-hint">
          松开删除
          <br />
          <b>{itemName}</b>
        </span>
      </div>
    </div>,
    document.body,
  );
}
