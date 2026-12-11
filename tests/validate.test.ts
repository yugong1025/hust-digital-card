import { describe, it, expect } from "vitest";
import { isValidQrMatrix } from "@/lib/cardService";

const grid = (n: number) => Array.from({ length: n }, () => Array(n).fill(0));

describe("QR 矩阵合法性（按 QR 版本 4v+17 校验）", () => {
  it("接受版本 1/2/3/5/10/40 的合法尺寸", () => {
    for (const n of [21, 25, 29, 37, 57, 177]) {
      expect(isValidQrMatrix(grid(n))).toBe(true);
    }
  });

  it("拒绝非法尺寸（20/22/23/0）", () => {
    for (const n of [20, 22, 23, 0]) {
      expect(isValidQrMatrix(grid(n))).toBe(false);
    }
  });

  it("拒绝非 0/1 的值", () => {
    const m = grid(21);
    m[0][0] = 2;
    expect(isValidQrMatrix(m)).toBe(false);
  });

  it("拒绝空矩阵", () => {
    expect(isValidQrMatrix([])).toBe(false);
    expect(isValidQrMatrix(null)).toBe(false);
  });
});
