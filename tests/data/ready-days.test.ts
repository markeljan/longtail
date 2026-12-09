import { describe, expect, test } from "bun:test";
import { formatIsoDayLabel, isIsoDay } from "@/lib/contracts";
import { buildDayHref } from "@/components/TrenchDayPicker";

describe("day-only trench calendar helpers", () => {
  test("isIsoDay accepts valid UTC calendar dates and rejects malformed or impossible dates", () => {
    expect(isIsoDay("2026-12-09")).toBe(true);
    expect(isIsoDay("2026-12-02")).toBe(true);
    expect(isIsoDay("2026-02-29")).toBe(false);
    expect(isIsoDay("2024-02-29")).toBe(true);
    expect(isIsoDay("2026-13-01")).toBe(false);
    expect(isIsoDay("daily")).toBe(false);
    expect(isIsoDay("")).toBe(false);
  });

  test("formatIsoDayLabel formats UTC dates deterministically", () => {
    expect(formatIsoDayLabel("2026-12-09")).toBe("Dec 9, 2026");
    expect(formatIsoDayLabel("2026-01-05")).toBe("Jan 5, 2026");
  });

  test("buildDayHref maps latest ready day to canonical root and past days to day URLs", () => {
    expect(buildDayHref("2026-12-09", "2026-12-09", "map")).toBe("/");
    expect(buildDayHref("2026-12-08", "2026-12-09", "map")).toBe("/day/2026-12-08");
    expect(buildDayHref("2026-12-09", "2026-12-09", "traders")).toBe("/traders");
    expect(buildDayHref("2026-12-08", "2026-12-09", "traders")).toBe("/traders?day=2026-12-08");
    expect(
      buildDayHref("2026-12-09", "2026-12-09", "wallet", "9BMzTpSo4URse1oN666pmexhdjpU1vA5p7LtroCFQdLU"),
    ).toBe("/wallet/9BMzTpSo4URse1oN666pmexhdjpU1vA5p7LtroCFQdLU");
    expect(
      buildDayHref("2026-12-08", "2026-12-09", "wallet", "9BMzTpSo4URse1oN666pmexhdjpU1vA5p7LtroCFQdLU"),
    ).toBe("/wallet/9BMzTpSo4URse1oN666pmexhdjpU1vA5p7LtroCFQdLU?day=2026-12-08");
  });
});
