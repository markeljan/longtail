import { unstable_cache } from "next/cache";
import { isPostgresConfigured } from "./storage";

// This deployment is a portfolio demo: historical data can be served for a week.
// Keep local SQLite workflows uncached across requests and keep private/user-specific
// inputs out of the shared persistent cache.
export const DEMO_DATA_TTL_SECONDS = 7 * 24 * 60 * 60;
export const DEMO_DATA_TAG = "longtail-demo-data-v1";

export function demoDataCache<Args extends unknown[], Result>(
  key: string,
  read: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  const cached = unstable_cache(read, [DEMO_DATA_TAG, key], {
    revalidate: DEMO_DATA_TTL_SECONDS,
    tags: [DEMO_DATA_TAG],
  });
  return (...args: Args) => process.env.NODE_ENV === "production" && isPostgresConfigured()
    ? cached(...args)
    : read(...args);
}
