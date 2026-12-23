import { describe, expect, test } from "bun:test";
import { collectSnapshotPages, latestTokenSnapshotAt } from "@/lib/snapshot-pages";

describe("bounded persistent demo snapshot pages", () => {
  test("preserves stable order and all rows including the final partial page", async () => {
    const rows = Array.from({ length: 123 }, (_, i) => ({ id: i }));
    const reads: number[] = [];
    const result = await collectSnapshotPages(50, async (offset) => {
      reads.push(offset);
      return rows.slice(offset, offset + 50);
    });
    expect(result).toEqual(rows);
    expect(reads).toEqual([0, 50, 100]);
  });
  test("handles empty or fully populated final pages without truncation", async () => {
    expect(await collectSnapshotPages(50, async () => [])).toEqual([]);
    const rows = Array.from({ length: 100 }, (_, i) => i);
    expect(await collectSnapshotPages(50, async (offset) => rows.slice(offset, offset + 50))).toEqual(rows);
  });
  test("fails on unavailable page rather than silently reporting partial data", async () => {
    await expect(collectSnapshotPages(2, async (offset) => {
      if (!offset) return [1, 2];
      throw new Error("quota unavailable");
    })).rejects.toThrow("quota unavailable");
  });
});

test("display freshness follows the latest dated token, not ordering or wall clock", () => {
  expect(latestTokenSnapshotAt([
    { snapshotAt: "2026-12-09T03:00:00Z" },
    { snapshotAt: "2026-12-05T10:00:00Z" },
    { snapshotAt: "invalid" },
    { snapshotAt: "2026-12-10T01:00:00Z" },
  ])).toBe("2026-12-10T01:00:00Z");
  expect(latestTokenSnapshotAt([{ snapshotAt: null }])).toBeNull();
});
