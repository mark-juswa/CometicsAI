"use client";

import ProtectedRoute from "@/components/ProtectedRoute";
import ClientSidebar from "@/components/ClientSidebar";
import { BookingNotifications } from "@/components/booking-notifications";
import { GenerationProvider } from "@/components/generation-provider";

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute role="client">
      <div className="dashboard-theme dashboard-theme-client min-h-screen">
        <ClientSidebar />
        <BookingNotifications />
        <div className="h-dvh overflow-y-auto overscroll-y-contain scroll-smooth pt-16 lg:pl-60">
          <main className="min-h-full px-6 py-8 pb-12 lg:px-10 lg:pb-12">
            <GenerationProvider>{children}</GenerationProvider>
          </main>
        </div>
      </div>
    </ProtectedRoute>
  );
}
