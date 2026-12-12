// 撤销/重做历史引擎（纯逻辑，便于单元测试）
// 规则：commit 入栈并截断未来；undo/redo 移动游标；历史上限默认 30，超出丢弃最旧
export interface HistoryEngine<T> {
  readonly present: T;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  commit(next: T): void;
  undo(): void;
  redo(): void;
  reset(value: T): void;
}

export function createHistory<T>(initial: T, limit = 30): HistoryEngine<T> {
  let present = initial;
  const past: T[] = [];
  const future: T[] = [];

  return {
    get present() {
      return present;
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    commit(next) {
      past.push(present);
      if (past.length > limit) past.shift();
      future.length = 0;
      present = next;
    },
    undo() {
      if (past.length === 0) return;
      future.push(present);
      present = past.pop() as T;
    },
    redo() {
      if (future.length === 0) return;
      past.push(present);
      if (past.length > limit) past.shift();
      present = future.pop() as T;
    },
    reset(value) {
      past.length = 0;
      future.length = 0;
      present = value;
    },
  };
}
