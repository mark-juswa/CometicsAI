"use client";

import ProtectedRoute from "@/components/ProtectedRoute";
import ClientSidebar from "@/components/ClientSidebar";
import { BookingNotifications } from "@/components/booking-notifications";
import { GenerationProvider } from "@/components/generation-provider";
import AiProviderSelect from "@/components/ai-provider-select";

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute role="client">
      <div className="dashboard-theme dashboard-theme-client flex h-dvh flex-col">
        <div className="portal-header-stack">
          <ClientSidebar />
          <BookingNotifications />
        </div>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain scroll-smooth lg:pl-60 lg:pt-16">
          <main className="min-h-full min-w-0 px-3 py-5 pb-12 sm:px-6 sm:py-8 sm:pb-12 lg:px-10">
            <GenerationProvider><AiProviderSelect />{children}</GenerationProvider>
          </main>
        </div>
      </div>
    </ProtectedRoute>
  );
}
