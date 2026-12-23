/** Read the full stable-order snapshot in bounded pages, without dropping the tail. */
export async function collectSnapshotPages<T>(
  pageSize: number,
  readPage: (offset: number) => Promise<T[]>,
): Promise<T[]> {
  if (!Number.isSafeInteger(pageSize) || pageSize <= 0) throw new Error("Invalid snapshot page size");
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await readPage(offset);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

/** Source freshness comes from indexed token records, not a sync attempt's finish time. */
export function latestTokenSnapshotAt(tokens: readonly { snapshotAt: string | null }[]): string | null {
  let latest: string | null = null;
  let latestMs = -Infinity;
  for (const token of tokens) {
    if (!token.snapshotAt) continue;
    const ms = Date.parse(token.snapshotAt);
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
      latest = token.snapshotAt;
    }
  }
  return latest;
}
