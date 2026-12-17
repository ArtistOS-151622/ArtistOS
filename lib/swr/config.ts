import type { SWRConfiguration } from "swr"

import { ApiError, api } from "@/lib/api"

const FOCUS_THROTTLE_MS = 60_000
const MAX_ERROR_RETRIES = 3

/**
 * SWR keys stay the "/api/..." path strings; requests go through the shared axios
 * client (base URL, cookies, 401 → login). Failures reject with ApiError, so SWR
 * treats them as errors instead of caching them as data.
 */
export async function jsonFetcher<T = unknown>(url: string): Promise<T> {
  const { data } = await api.get<T>(url)
  return data
}

/**
 * App-wide SWR defaults for the dashboard. Caching is off: SWR is used for
 * fetching, loading/error state, polling and retries only.
 * - No dedupe window: every mount fetches fresh data. Requests already in
 *   flight for the same key are still shared.
 * - Each page gets its own empty cache (PageSWRCache), so no page shows data
 *   from an earlier visit. Refresh keys with lib/swr/cache.ts, not swr's mutate.
 * - Focus revalidation is off: switching back to the tab/app does not refetch
 *   every key on screen. Hooks that need it (subscription status) opt in, and
 *   are throttled to once a minute.
 * - 4xx responses (unauthorized, not found, validation) are not retried; network
 *   errors (status 0) and 5xx are.
 */
export const swrConfig: SWRConfiguration = {
  fetcher: jsonFetcher,
  revalidateOnMount: true,
  dedupingInterval: 0,
  keepPreviousData: false,
  revalidateOnFocus: false,
  focusThrottleInterval: FOCUS_THROTTLE_MS,
  errorRetryCount: MAX_ERROR_RETRIES,
  shouldRetryOnError: (err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500),
}
