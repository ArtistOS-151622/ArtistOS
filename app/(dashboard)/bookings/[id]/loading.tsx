import { BookingDetailsSkeleton } from "@/components/common/bookings/booking-details-skeleton"

/**
 * Shown the moment a booking link is clicked, inside the dashboard shell, while the
 * route's server response is in flight (this route is dynamic, so it isn't prerendered).
 */
export default function Loading() {
  return <BookingDetailsSkeleton />
}
