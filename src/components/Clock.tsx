"use client";

import { useClock } from "@/hooks/useClock";

export function Clock() {
  const clock = useClock();

  return (
    <span className="clock" id="clock" aria-label={clock.label}>
      <span className="clock-stack">
        <span className="clock-date" id="clockDate" style={{ fontSize: 11, fontWeight: 300 }}>
          {clock.date}
        </span>
        <span className="clock-time" id="clockTime" style={{ fontWeight: 600 }}>
          {clock.time}
        </span>
      </span>
    </span>
  );
}
