"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

// 分享按钮：生成当前页 URL 的二维码 + 复制链接
export default function ShareButton({ label = "分享" }: { label?: string }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setUrl(window.location.href);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 忽略（非安全上下文/无权限）
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
      >
        {label}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-20 flex flex-col items-center gap-2 rounded-xl bg-white p-4 shadow-xl">
          {url ? <QRCodeSVG value={url} size={160} /> : <div className="h-40 w-40" />}
          <div className="flex w-full items-center gap-2">
            <input
              value={url}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 rounded border border-gray-200 px-2 py-1 text-xs text-gray-600"
            />
            <button
              onClick={copy}
              className="shrink-0 rounded bg-[#2F6FED] px-3 py-1 text-xs font-medium text-white transition hover:bg-[#1E5BD8]"
            >
              {copied ? "已复制" : "复制"}
            </button>
          </div>
          <p className="text-[11px] text-gray-400">扫码或复制链接，打开对应名片/简历</p>
        </div>
      )}
    </div>
  );
}