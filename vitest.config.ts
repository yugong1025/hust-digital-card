import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // 多个测试文件共享同一个 SQLite 测试库，串行执行避免跨文件写冲突
    fileParallelism: false,
    env: {
      // 测试库与正式库物理隔离
      DATABASE_URL: "file:./test.db?connection_limit=1",
      // 测试中认领等待时间缩短，避免用例长时间轮询
      SCAN_CLAIM_WAIT_MS: "400",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
