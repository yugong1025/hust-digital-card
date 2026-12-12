"use client";

import { useCallback, useRef, useState } from "react";
import { createHistory } from "@/lib/undoHistory";

// React 绑定：历史逻辑在 lib/undoHistory（纯函数，可单测）
export function useUndoRedo<T>(initial: T, limit = 30) {
  const engine = useRef(createHistory(initial, limit));
  const [present, setPresent] = useState(initial);
  const [flags, setFlags] = useState({ canUndo: false, canRedo: false });

  const sync = useCallback(() => {
    setPresent(engine.current.present);
    setFlags({ canUndo: engine.current.canUndo, canRedo: engine.current.canRedo });
  }, []);

  const commit = useCallback(
    (next: T) => {
      engine.current.commit(next);
      sync();
    },
    [sync],
  );

  const undo = useCallback(() => {
    engine.current.undo();
    sync();
  }, [sync]);

  const redo = useCallback(() => {
    engine.current.redo();
    sync();
  }, [sync]);

  const reset = useCallback(
    (value: T) => {
      engine.current.reset(value);
      sync();
    },
    [sync],
  );

  return { present, commit, undo, redo, reset, canUndo: flags.canUndo, canRedo: flags.canRedo };
}
