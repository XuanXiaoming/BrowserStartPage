import type { CSSProperties, ReactNode, SVGProps } from "react";
import { classNames } from "@/lib/utils";

type IconProps = Omit<SVGProps<SVGSVGElement>, "width" | "height"> & {
  size?: number;
  children: ReactNode;
};

/**
 * 所有图标沿用原页面的内联 SVG：24 网格、currentColor 描边、
 * 通过 --od-icon-size 控制尺寸，CSS 里的显隐规则依赖这些 class。
 */
function Svg({ size = 16, className, children, style, ...rest }: IconProps) {
  return (
    <svg
      className={classNames("od-icon", className)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ "--od-icon-size": `${size}px`, ...style } as CSSProperties}
      {...rest}
    >
      {children}
    </svg>
  );
}

export function PinIcon({ className, size = 14 }: { className?: string; size?: number }) {
  return (
    <Svg className={className} size={size} strokeWidth={1.8}>
      <path d="M9.5 3.5h5l-1 5.1 3 3.2v1.9H7.5v-1.9l3-3.2-1-5.1Z" />
      <path d="M12 13.7V21" />
    </Svg>
  );
}

export function ChevronDown({ className, size = 12 }: { className?: string; size?: number }) {
  return (
    <Svg className={className} size={size} strokeWidth={2}>
      <path d="m6 9.5 6 6 6-6" />
    </Svg>
  );
}

export function SearchIcon({ className, size = 18 }: { className?: string; size?: number }) {
  return (
    <Svg className={className} size={size} strokeWidth={1.8}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Svg>
  );
}

export function ArrowRightIcon({ className, size = 16 }: { className?: string; size?: number }) {
  return (
    <Svg className={className} size={size} strokeWidth={2}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </Svg>
  );
}

export function ThemeAutoIcon({ className }: { className?: string }) {
  return (
    <Svg className={className} size={16} strokeWidth={1.8}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function ThemeLightIcon({ className }: { className?: string }) {
  return (
    <Svg className={className} size={16} strokeWidth={1.8}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2.2M12 19.3v2.2M4.5 12H2.3M21.7 12h-2.2M6.2 6.2 4.7 4.7M19.3 19.3l-1.5-1.5M17.8 6.2l1.5-1.5M4.7 19.3l1.5-1.5" />
    </Svg>
  );
}

export function ThemeDarkIcon({ className }: { className?: string }) {
  return (
    <Svg className={className} size={16} strokeWidth={1.8}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
    </Svg>
  );
}

export function FolderIcon({ className, size = 18 }: { className?: string; size?: number }) {
  return (
    <Svg className={className} size={size} strokeWidth={1.7}>
      <path d="M3.2 7.2a2 2 0 0 1 2-2h4l2 2h7.6a2 2 0 0 1 2 2v8.4a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2V7.2Z" />
      <path d="M3.2 9.5h17.6" />
    </Svg>
  );
}

export function EditIcon({ className = "ico-edit" }: { className?: string }) {
  return (
    <Svg className={className} size={13} strokeWidth={1.8}>
      <path d="M14.5 5.5 18.5 9.5" />
      <path d="M4 20h4L20 8l-4-4L4 16v4Z" />
    </Svg>
  );
}

export function CheckIcon({ className = "ico-check", size = 14 }: { className?: string; size?: number }) {
  return (
    <Svg className={className} size={size} strokeWidth={2.4}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Svg>
  );
}

export function XIcon({ className = "ico-x" }: { className?: string }) {
  return (
    <Svg className={className} size={14} strokeWidth={2.2}>
      <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
    </Svg>
  );
}

export function EngineCheck({ className = "check" }: { className?: string }) {
  return (
    <Svg className={className} size={14} strokeWidth={2.2}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Svg>
  );
}

export function PlusIcon({ className, size = 14 }: { className?: string; size?: number }) {
  return (
    <Svg className={className} size={size} strokeWidth={2}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

export function TrashIcon({ className, size = 64 }: { className?: string; size?: number }) {
  return (
    <Svg className={className} size={size} strokeWidth={1.5}>
      <path d="M4 7h16" />
      <path d="M9 7V4.8h6V7" />
      <path d="m6.5 7 1 12.2h9L17.5 7" />
      <path d="M10 10.5v5M14 10.5v5" />
    </Svg>
  );
}
