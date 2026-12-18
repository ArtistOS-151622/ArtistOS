import { Suspense } from "react"

import { PageHeader } from "@/components/common/dashboard/dashboard-header-context"
import { InquiryManager } from "@/components/common/inquiries/inquiry-manager"
import { AppLoader } from "@/components/common/shared/app-loader"

export default function InquiriesPage() {
  return (
    <>
      <PageHeader
        title="Inquiries"
        description="Review service requests and course applications, then confirm bookings or enroll students."
      />
      <Suspense fallback={<AppLoader label="Loading inquiries" className="min-h-[52vh] rounded-[2rem] bg-white/45" />}>
        <InquiryManager />
      </Suspense>
    </>
  )
}
