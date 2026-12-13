import { useEffect, useState } from "react";

export interface ClockValue {
  date: string;
  time: string;
  label: string;
}

const PLACEHOLDER: ClockValue = {
  date: "----",
  time: "--:--",
  label: "当前日期和时间",
};

export function useClock(): ClockValue {
  const [value, setValue] = useState<ClockValue>(PLACEHOLDER);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      const date = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
      const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      setValue({ date, time, label: `当前日期和时间：${date} ${time}` });
    };
    update();
    const timer = window.setInterval(update, 20000);
    return () => window.clearInterval(timer);
  }, []);

  return value;
}
