"use client";

import { classNames } from "@/lib/utils";

export function Toast({ text, visible }: { text: string; visible: boolean }) {
  return (
    <div className={classNames("toast", visible && "is-show")} id="toast" role="status" aria-live="polite">
      {text}
    </div>
  );
}
