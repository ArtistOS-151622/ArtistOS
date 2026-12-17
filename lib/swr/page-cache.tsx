"use client"

import { usePathname } from "next/navigation"
import { useEffect, type ReactNode } from "react"
import { SWRConfig, useSWRConfig, type SWRConfiguration } from "swr"

import { registerPageMutate } from "@/lib/swr/cache"

/** A new Map per mount = an empty cache for every page visit. */
const pageCacheConfig: SWRConfiguration = { provider: () => new Map() }

/** Lets revalidate()/updateCached() in lib/swr/cache.ts reach this page's cache. */
function PageMutateBridge() {
  const { mutate } = useSWRConfig()
  useEffect(() => registerPageMutate(mutate), [mutate])
  return null
}

/**
 * Wraps the page content (not the layout) in its own SWR cache, recreated
 * whenever the path changes. Search params are not part of the path, so
 * filters on the same page keep their cache.
 */
export function PageSWRCache({ children }: { children: ReactNode }) {
  const pathname = usePathname() || ""

  return (
    <SWRConfig key={pathname} value={pageCacheConfig}>
      <PageMutateBridge />
      {children}
    </SWRConfig>
  )
}
