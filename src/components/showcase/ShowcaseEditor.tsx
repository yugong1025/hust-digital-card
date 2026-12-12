"use client";

import { useEffect, useState } from "react";
import type { ShowcaseEditorState } from "@/hooks/useShowcaseEditor";
import { MAX_ITEMS } from "@/hooks/useShowcaseEditor";

type ProjectOption = { id: string; title: string };

const inputCls =
  "w-full rounded border border-white/10 bg-white/5 px-2 py-1 text-xs text-white outline-none placeholder:text-white/25 focus:border-[#2F6FED]";

export function ShowcaseEditor({
  editor,
  open,
  transformMode,
  onTransformMode,
}: {
  editor: ShowcaseEditorState;
  open: boolean;
  transformMode: "translate" | "rotate" | "scale";
  onTransformMode: (m: "translate" | "rotate" | "scale") => void;
}) {
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [newUrl, setNewUrl] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!open) return;
    const token = localStorage.getItem("token");
    if (!token) return;
    fetch("/api/projects", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) =>
        setProjects(
          (d.items ?? []).map((p: { id: string; title: string }) => ({ id: p.id, title: p.title })),
        ),
      )
      .catch(() => {});
  }, [open]);

  if (!open) return null;
  const sel = editor.items.find((i) => i.id === editor.selectedId) ?? null;

  function addItem() {
    const url = newUrl.trim();
    if (!url) return;
    if (!/^(https:\/\/|\/uploads\/|\/api\/files\/)/.test(url)) {
      setNotice("模型地址必须是 https:// 或本站上传资源");
      return;
    }
    if (!editor.add(url)) {
      setNotice(`最多 ${MAX_ITEMS} 件展品`);
      return;
    }
    setNewUrl("");
    setNotice("");
  }

  return (
    <div className="pointer-events-auto fixed right-4 top-20 bottom-4 z-40 flex w-80 max-w-[94vw] flex-col gap-2 overflow-y-auto rounded-2xl bg-[#0F2342]/95 p-3 text-white shadow-2xl backdrop-blur max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:h-[58vh] max-sm:w-full max-sm:rounded-b-none">
      {/* 工具栏 */}
      <div className="flex items-center gap-1">
        <div className="flex gap-1">
          {(["translate", "rotate", "scale"] as const).map((m) => (
            <button
              key={m}
              onClick={() => onTransformMode(m)}
              className={`rounded px-2 py-1 text-xs ${
                transformMode === m ? "bg-[#2F6FED] text-white" : "bg-white/10"
              }`}
            >
              {m === "translate" ? "移动" : m === "rotate" ? "旋转" : "缩放"}
            </button>
          ))}
        </div>
        <button
          onClick={editor.undo}
          disabled={!editor.canUndo}
          className="rounded bg-white/10 px-2 py-1 text-xs disabled:opacity-30"
        >
          撤销
        </button>
        <button
          onClick={editor.redo}
          disabled={!editor.canRedo}
          className="rounded bg-white/10 px-2 py-1 text-xs disabled:opacity-30"
        >
          重做
        </button>
        <button
          onClick={() => editor.save()}
          disabled={editor.saveStatus === "saving"}
          className="ml-auto rounded bg-[#2F6FED] px-3 py-1 text-xs font-semibold disabled:opacity-60"
        >
          {editor.saveStatus === "saving" ? "保存中…" : "保存"}
        </button>
      </div>
      {editor.dirty && <p className="text-[11px] text-amber-400">有未保存修改</p>}
      {editor.saveStatus === "saved" && <p className="text-[11px] text-emerald-400">已保存</p>}
      {editor.saveStatus === "error" && (
        <div className="text-[11px] text-red-400">
          {editor.saveError}
          {editor.saveError.includes("重新加载") && (
            <button onClick={() => location.reload()} className="ml-1 underline">
              重新加载服务器版本
            </button>
          )}
        </div>
      )}

      {/* 新增 */}
      <div className="flex gap-1">
        <input
          value={newUrl}
          onChange={(e) => setNewUrl(e.target.value)}
          placeholder="模型 GLTF/GLB 地址"
          className={inputCls}
        />
        <button
          onClick={addItem}
          disabled={editor.items.length >= MAX_ITEMS}
          className="shrink-0 rounded bg-white/10 px-2 py-1 text-xs hover:bg-white/20 disabled:opacity-40"
        >
          新增
        </button>
      </div>
      {notice && <p className="text-[11px] text-red-400">{notice}</p>}

      {/* 列表 */}
      <div className="space-y-1">
        {editor.items.map((it, i) => (
          <div
            key={it.id}
            className={`flex items-center gap-1 rounded-lg p-1.5 text-xs ${
              it.id === editor.selectedId ? "bg-[#2F6FED]/40" : "bg-white/5"
            }`}
          >
            <button onClick={() => editor.select(it.id)} className="min-w-0 flex-1 truncate text-left">
              {it.title || "未命名"}
            </button>
            <button onClick={() => editor.move(it.id, -1)} disabled={i === 0} className="px-1 disabled:opacity-20">
              ↑
            </button>
            <button
              onClick={() => editor.move(it.id, 1)}
              disabled={i === editor.items.length - 1}
              className="px-1 disabled:opacity-20"
            >
              ↓
            </button>
            <button
              onClick={() => {
                if (window.confirm("删除该展品？")) editor.remove(it.id);
              }}
              className="px-1 text-red-400"
            >
              删除
            </button>
          </div>
        ))}
        {editor.items.length === 0 && <p className="text-xs text-white/40">暂无展品</p>}
      </div>

      {/* 属性面板 */}
      {sel && (
        <div className="space-y-2 border-t border-white/10 pt-2">
          <label className="block text-[11px] text-white/60">
            名称
            <input
              value={sel.title ?? ""}
              onChange={(e) => editor.update(sel.id, { title: e.target.value })}
              className={`mt-0.5 ${inputCls}`}
            />
          </label>
          <label className="block text-[11px] text-white/60">
            介绍
            <textarea
              rows={2}
              value={sel.description ?? ""}
              onChange={(e) => editor.update(sel.id, { description: e.target.value })}
              className={`mt-0.5 ${inputCls}`}
            />
          </label>
          <label className="block text-[11px] text-white/60">
            分类
            <input
              value={sel.category ?? ""}
              onChange={(e) => editor.update(sel.id, { category: e.target.value })}
              className={`mt-0.5 ${inputCls}`}
            />
          </label>
          <label className="flex items-center gap-2 text-[11px] text-white/70">
            <input
              type="checkbox"
              checked={sel.isPublic === true}
              onChange={(e) => editor.update(sel.id, { isPublic: e.target.checked })}
            />
            公开到主页（与关联项目独立）
          </label>
          <label className="block text-[11px] text-white/60">
            关联项目
            <select
              value={sel.projectId ?? ""}
              onChange={(e) => editor.update(sel.id, { projectId: e.target.value || null })}
              className={`mt-0.5 ${inputCls}`}
            >
              <option value="">不关联</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1">
            <div className="text-[11px] text-white/40">位置（x / y / z）</div>
            <div className="grid grid-cols-3 gap-1">
              {[0, 1, 2].map((k) => (
                <input
                  key={`p${k}`}
                  type="number"
                  step={0.05}
                  value={Number(sel.pos[k].toFixed(2))}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isNaN(v)) return;
                    const pos = [...sel.pos] as [number, number, number];
                    pos[k] = Math.max(-2, Math.min(2, v));
                    editor.update(sel.id, { pos });
                  }}
                  className={inputCls}
                />
              ))}
            </div>
            <div className="text-[11px] text-white/40">旋转（度）</div>
            <div className="grid grid-cols-3 gap-1">
              {[0, 1, 2].map((k) => (
                <input
                  key={`r${k}`}
                  type="number"
                  step={5}
                  value={Math.round((sel.rot[k] * 180) / Math.PI)}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isNaN(v)) return;
                    const rad = Math.max(-6.2832, Math.min(6.2832, (v * Math.PI) / 180));
                    const rot = [...sel.rot] as [number, number, number];
                    rot[k] = rad;
                    editor.update(sel.id, { rot });
                  }}
                  className={inputCls}
                />
              ))}
            </div>
            <div className="text-[11px] text-white/40">缩放</div>
            <input
              type="number"
              step={0.05}
              min={0.01}
              max={100}
              value={Number(sel.scale.toFixed(2))}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isNaN(v)) return;
                editor.update(sel.id, { scale: Math.max(0.01, Math.min(100, v)) });
              }}
              className={inputCls}
            />
          </div>
        </div>
      )}
    </div>
  );
}
