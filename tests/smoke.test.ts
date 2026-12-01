import { describe, expect, test } from "bun:test";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";

describe("scaffold environment smoke test", () => {
  test("node:sqlite works under bun test", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE cohort_probe (id INTEGER PRIMARY KEY, label TEXT NOT NULL)");
    db.prepare("INSERT INTO cohort_probe (label) VALUES (?)").run("solana");
    const row = db.prepare("SELECT label FROM cohort_probe WHERE id = 1").get() as
      | { label: string }
      | undefined;

    expect(row?.label).toBe("solana");
    db.close();
  });

  test("zod runtime schema validation works", () => {
    const schema = z.object({
      network: z.literal("solana"),
      status: z.enum(["thriving", "surviving", "zombie", "dead"]),
    });

    const parsed = schema.parse({ network: "solana", status: "surviving" });
    expect(parsed.status).toBe("surviving");
  });
});
