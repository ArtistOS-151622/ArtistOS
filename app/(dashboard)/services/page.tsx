import { PageHeader } from "@/components/common/dashboard/dashboard-header-context"
import { ServiceTabs } from "@/components/common/services/packages"

export default function ServicesPage() {
  return (
    <>
      <PageHeader
        title="Services"
        description="Create your service menu with duration and pricing for mehendi, nails, bridal, and beauty work."
      />
      <ServiceTabs />
    </>
  )
}
