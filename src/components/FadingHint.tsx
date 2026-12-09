"use client";

import { useEffect, useState } from "react";

// 自动淡出的底部提示条（首次显示几秒后淡出，不挡场景）
export default function FadingHint({
  text,
  delay = 5000,
}: {
  text: string;
  delay?: number;
}) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setVisible(false), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return (
    <div
      className={`pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/50 px-4 py-2 text-sm text-white backdrop-blur transition-opacity duration-1000 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {text}
    </div>
  );
}
