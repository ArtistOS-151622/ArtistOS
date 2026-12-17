import { useMemo } from "react"
import useSWR from "swr"

import { revalidate } from "@/lib/swr/cache"

import type { Customer } from "@/components/common/customers/customer-types"
import type { ArtistService } from "@/components/common/services/service-types"
import type { QuotaInfo, StoragePlanRow } from "@/lib/portfolio/types"

/**
 * Shared lookups used by forms that open often (booking form, courses, booking
 * detail). Each key is one SWR entry shared by the components on screen; it is
 * fetched fresh on every mount (no dedupe window, see lib/swr/config.ts).
 */
export const SERVICES_URL = "/api/services"
/** First page (20 most recent) of customers, used for the booking form dropdown. */
export const CUSTOMER_LIST_URL = "/api/customers"
export const STORAGE_INFO_URL = "/api/portfolio/storage-info"

type ServicesResponse = { services?: ArtistService[] }
type CustomersResponse = { customers?: Customer[] }
type StorageInfoResponse = {
  status: boolean
  data?: { quota?: QuotaInfo | null; plans?: StoragePlanRow[] }
}

/** `enabled: false` skips loading (e.g. until the modal that needs it opens). */
export function useServices({ enabled = true }: { enabled?: boolean } = {}) {
  const { data, isLoading, mutate: mutateServices } = useSWR<ServicesResponse>(enabled ? SERVICES_URL : null)
  const services = useMemo(() => data?.services ?? [], [data])

  /** Show a just-created service everywhere without refetching the list. */
  function addService(service: ArtistService) {
    void mutateServices(
      (current) => ({
        ...current,
        services: [service, ...(current?.services ?? []).filter((s) => s.id !== service.id)],
      }),
      { revalidate: false }
    )
  }

  return { services, isLoading, addService }
}

export function useCustomerList() {
  const { data, mutate: mutateCustomers } = useSWR<CustomersResponse>(CUSTOMER_LIST_URL)
  const customers = useMemo(() => data?.customers ?? [], [data])

  /** Show a just-created customer everywhere without refetching the list. */
  function addCustomer(customer: Customer) {
    void mutateCustomers(
      (current) => ({
        ...current,
        customers: [customer, ...(current?.customers ?? []).filter((c) => c.id !== customer.id)],
      }),
      { revalidate: false }
    )
  }

  return { customers, addCustomer }
}

/**
 * Storage quota + plans. The booking form uses it to block uploads that would
 * not fit, so refresh it after every upload (invalidateStorageInfo).
 */
export function useStorageInfo() {
  const { data, mutate: mutateStorage } = useSWR<StorageInfoResponse>(STORAGE_INFO_URL)
  const quota = data?.status ? (data.data?.quota ?? null) : null
  const plans = useMemo(() => (data?.status ? (data.data?.plans ?? []) : []), [data])
  return { quota, plans, refresh: mutateStorage }
}

/**
 * Refetch a list after it changed somewhere else (Customers / Services pages,
 * quick-add). Only components on screen refetch; others load fresh on mount.
 */
export function invalidateServices() {
  revalidate(SERVICES_URL)
}

export function invalidateCustomerList() {
  revalidate(CUSTOMER_LIST_URL)
}

export function invalidateStorageInfo() {
  revalidate(STORAGE_INFO_URL)
}
