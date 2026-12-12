"use client";

import { useCallback, useState } from "react";
import { useUndoRedo } from "./useUndoRedo";
import type { ShowcaseItemView } from "@/components/showcase/ShowcaseItems";

export const MAX_ITEMS = 8;

// 删除后选中回落：优先原选中，否则第一件
export function nextSelected(prev: string | null, items: ShowcaseItemView[]): string | null {
  if (prev && items.some((i) => i.id === prev)) return prev;
  return items[0]?.id ?? null;
}

// 新展品：稳定本地 ID、默认私密、自动布局位置
export function newItem(modelUrl: string, count: number): ShowcaseItemView {
  const angle = (count / Math.max(1, MAX_ITEMS)) * Math.PI * 2;
  const r = 0.9 + (count % 2) * 0.15;
  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    modelUrl,
    pos: count === 0 ? [0, 0, 0] : [Math.cos(angle) * r, 0, Math.sin(angle) * r],
    rot: [0, 0, 0],
    scale: 1,
    title: "新展品",
    category: null,
    description: null,
    imageUrl: null,
    isPublic: false,
    projectId: null,
  };
}

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export interface ShowcaseEditorState {
  items: ShowcaseItemView[];
  selectedId: string | null;
  version: number;
  dirty: boolean;
  saveStatus: SaveStatus;
  saveError: string;
  canUndo: boolean;
  canRedo: boolean;
  load: (items: ShowcaseItemView[], version: number) => void;
  select: (id: string) => void;
  add: (modelUrl: string) => boolean;
  remove: (id: string) => void;
  update: (id: string, patch: Partial<ShowcaseItemView>) => void;
  move: (id: string, dir: -1 | 1) => void;
  undo: () => void;
  redo: () => void;
  save: () => Promise<void>;
}

export function useShowcaseEditor(
  initial: { items: ShowcaseItemView[]; version: number } = { items: [], version: 0 },
): ShowcaseEditorState {
  const { present: items, commit, undo, redo, reset, canUndo, canRedo } = useUndoRedo<ShowcaseItemView[]>(
    initial.items,
  );
  const [selectedId, setSelectedId] = useState<string | null>(initial.items[0]?.id ?? null);
  const [version, setVersion] = useState(initial.version);
  const [dirty, setDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState("");

  const load = useCallback(
    (nextItems: ShowcaseItemView[], nextVersion: number) => {
      reset(nextItems);
      setSelectedId(nextItems[0]?.id ?? null);
      setVersion(nextVersion);
      setDirty(false);
      setSaveStatus("idle");
      setSaveError("");
    },
    [reset],
  );

  const select = useCallback((id: string) => setSelectedId(id), []);

  const add = useCallback(
    (modelUrl: string): boolean => {
      if (items.length >= MAX_ITEMS) return false;
      const it = newItem(modelUrl, items.length);
      commit([...items, it]);
      setSelectedId(it.id);
      setDirty(true);
      return true;
    },
    [items, commit],
  );

  const remove = useCallback(
    (id: string) => {
      const next = items.filter((i) => i.id !== id);
      commit(next);
      setSelectedId(nextSelected(selectedId, next));
      setDirty(true);
    },
    [items, selectedId, commit],
  );

  const update = useCallback(
    (id: string, patch: Partial<ShowcaseItemView>) => {
      commit(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
      setDirty(true);
    },
    [items, commit],
  );

  const move = useCallback(
    (id: string, dir: -1 | 1) => {
      const i = items.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= items.length) return;
      const next = [...items];
      [next[i], next[j]] = [next[j], next[i]];
      commit(next);
      setDirty(true);
    },
    [items, commit],
  );

  const undoDirty = useCallback(() => {
    undo();
    setDirty(true);
  }, [undo]);

  const redoDirty = useCallback(() => {
    redo();
    setDirty(true);
  }, [redo]);

  const save = useCallback(async () => {
    setSaveStatus("saving");
    setSaveError("");
    try {
      const token = localStorage.getItem("token") ?? "";
      const payload = items.map((it, i) => ({
        id: it.id.startsWith("local-") ? undefined : it.id,
        title: it.title ?? null,
        category: it.category ?? null,
        description: it.description ?? null,
        imageUrl: it.imageUrl ?? null,
        modelUrl: it.modelUrl,
        pos: it.pos,
        rot: it.rot,
        scale: it.scale,
        sortOrder: i,
        isPublic: it.isPublic === true,
        projectId: it.projectId ?? null,
      }));
      const r = await fetch("/api/showcase", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ version, items: payload }),
      });
      const d = await r.json();
      if (r.status === 409) {
        setSaveStatus("error");
        setSaveError(`服务器数据已更新（最新 v${d.currentVersion}），请先重新加载再保存；本地修改已保留`);
        return;
      }
      if (!r.ok) throw new Error(d?.error ?? "保存失败");
      setVersion(d.version);
      setDirty(false);
      setSaveStatus("saved");
    } catch (e) {
      setSaveStatus("error");
      setSaveError(e instanceof Error ? e.message : "保存失败");
    }
  }, [items, version]);

  return {
    items,
    selectedId,
    version,
    dirty,
    saveStatus,
    saveError,
    canUndo,
    canRedo,
    load,
    select,
    add,
    remove,
    update,
    move,
    undo: undoDirty,
    redo: redoDirty,
    save,
  };
}
