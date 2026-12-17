"use client";

import { DashboardSidebar } from "@/components/common/dashboard/dashboard-sidebar";
import { DashboardTopbar } from "@/components/common/dashboard/dashboard-topbar";
import { HeaderProvider } from "@/components/common/dashboard/dashboard-header-context";
import { SubscriptionGuardProvider } from "@/components/common/subscription/subscription-guard-provider";
import { usePathname } from "next/navigation";
import { SWRConfig } from "swr";
import { swrConfig } from "@/lib/swr/config";
import { PageSWRCache } from "@/lib/swr/page-cache";
import { getDashboardSection } from "@/lib/dashboard/sections";
import type { ReactNode } from "react";

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "";

  const active = getDashboardSection(pathname)

  return (
    <SWRConfig value={swrConfig}>
      <HeaderProvider>
        <SubscriptionGuardProvider>
          <main className="relative h-svh bg-gradient-to-br from-[#d2d9f9] via-[#e7ebf8] to-[#d7ebd8] p-3 sm:p-4 lg:p-6 text-[#15172e] overflow-hidden max-w-full">
            <div className="relative z-10 grid gap-4 lg:gap-5 lg:grid-cols-[62px_1fr] h-full w-full max-w-full min-w-0">
              <DashboardSidebar active={active} />
              <section className="relative w-full max-w-full min-w-0 h-full flex flex-col min-h-0 overflow-hidden">
                <div className="shrink-0 z-30 w-full max-w-full min-w-0">
                  <DashboardTopbar />
                </div>
                <div className="mt-3 sm:mt-4 lg:mt-6 flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar pr-0.5 sm:pr-1 pb-24 lg:pb-0 w-full max-w-full min-w-0">
                  <PageSWRCache>{children}</PageSWRCache>
                </div>
              </section>
            </div>
          </main>
        </SubscriptionGuardProvider>
      </HeaderProvider>
    </SWRConfig>
  );
}
