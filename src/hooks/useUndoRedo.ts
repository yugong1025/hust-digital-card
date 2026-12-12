"use client";

import { useCallback, useRef, useState } from "react";

// 历史快照：限制数量，防止大量模型数据导致内存持续增长
export function useUndoRedo<T>(initial: T, limit = 30) {
  const [present, setPresent] = useState<T>(initial);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);

  const commit = useCallback(
    (next: T) => {
      setPresent((cur) => {
        past.current.push(cur);
        if (past.current.length > limit) past.current.shift();
        future.current = [];
        return next;
      });
      setCanUndo(true);
      setCanRedo(false);
    },
    [limit],
  );

  const undo = useCallback(() => {
    if (past.current.length === 0) return;
    const prev = past.current.pop() as T;
    setPresent((cur) => {
      future.current.push(cur);
      return prev;
    });
    setCanUndo(past.current.length > 0);
    setCanRedo(true);
  }, []);

  const redo = useCallback(() => {
    if (future.current.length === 0) return;
    const next = future.current.pop() as T;
    setPresent((cur) => {
      past.current.push(cur);
      return next;
    });
    setCanUndo(true);
    setCanRedo(future.current.length > 0);
  }, []);

  const reset = useCallback((value: T) => {
    past.current = [];
    future.current = [];
    setPresent(value);
    setCanUndo(false);
    setCanRedo(false);
  }, []);

  return { present, commit, undo, redo, reset, canUndo, canRedo };
}
