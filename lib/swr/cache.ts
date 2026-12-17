import { mutate as mutateLayoutCache, type ScopedMutator } from "swr"

/**
 * The dashboard has two SWR caches (see PageSWRCache):
 * - the layout cache (SWR's default): sidebar, topbar, user menu, quick-add,
 *   subscription guard. These stay mounted across pages and poll.
 * - the page cache: a new, empty cache for every page visit, so a page never
 *   shows data left over from an earlier visit.
 *
 * `mutate` imported from "swr" only reaches the layout cache. Use these
 * helpers instead, so a refresh reaches whichever cache holds the key.
 */

type KeyMatcher = (key: unknown) => boolean

let pageMutate: ScopedMutator | null = null

/** Called by PageSWRCache when a page cache mounts; returns its cleanup. */
export function registerPageMutate(mutate: ScopedMutator) {
  pageMutate = mutate
  return () => {
    if (pageMutate === mutate) pageMutate = null
  }
}

/**
 * Refetch a key (or every key the matcher accepts) in both caches. Only keys
 * used on screen send a request. Resolves once those refetches finish.
 */
export async function revalidate(key: string | KeyMatcher): Promise<void> {
  await Promise.all([mutateLayoutCache(key), pageMutate?.(key)])
}

/** Change a key's data in place, without a request (optimistic update). */
export function updateCached<T>(key: string, update: (current: T | undefined) => T | undefined) {
  void mutateLayoutCache<T>(key, update, { revalidate: false })
  if (pageMutate) void pageMutate<T>(key, update, { revalidate: false })
}
