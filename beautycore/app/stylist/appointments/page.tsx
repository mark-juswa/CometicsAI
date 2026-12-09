"use client";
import { useAppliedFilters, FilterActions } from "@/components/applied-filters";
import { WorkspaceDetailDialog } from "@/components/workspace-detail-dialog";
import { ServiceControls } from "@/components/service-controls";
import {
  PortalWorkspace,
  PortalMetrics,
  PortalPagination,
} from "@/components/portal-workspace";
import { businessRequest } from "@/lib/business/client";
import { salonDay } from "@/lib/business/dates";
import { AppointmentServiceRecord } from "@/components/appointment-service-record";
import type { ServiceRecord } from "@/lib/business/workflow-types";
import { useAppointmentRefresh } from "@/lib/business/use-appointment-refresh";
import { useBookingTarget } from "@/lib/use-booking-target";

import {
  AppointmentLookPreview,
  type AppointmentLook,
} from "@/components/appointment-look";

import { ServiceCompletion } from "@/components/service-completion";
import { useState, useEffect, useMemo } from "react";
import {
  Search,
  CalendarDays,
  Clock,
  CheckCircle2,
  Users,
  ArrowUpRight,
} from "lucide-react";
import {
  PageHeader,
  StatusBadge,
  EmptyState,
  Skeleton,
  formatDate,
  formatTime,
  formatPeso,
} from "@/components/ui";
import { type AppointmentStatus } from "@/db/schema";

interface Row extends ServiceRecord {
  look?: AppointmentLook | null;
  id: string;
  serviceName: string;
  serviceType: string;
  appointmentDate: string;
  status: AppointmentStatus;
  totalPrice: number | null;
  notes: string | null;
  client: { id: string; name: string; email: string } | null;
}

type Range = "upcoming" | "past" | "all";

export default function StylistAppointmentsPage() {
  const searchFilters = useAppliedFilters({query: "", dateFilter: "", dateThrough: "", statusFilter: "all", categoryFilter: "all"}, () => setPage(1));

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = searchFilters.field("query");
  const [range, setRange] = useState<Range>("upcoming");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [dateFilter, setDateFilter] = searchFilters.field("dateFilter");
  const [dateThrough, setDateThrough] = searchFilters.field("dateThrough");
  const [statusFilter, setStatusFilter] = searchFilters.field("statusFilter");
  const [categoryFilter, setCategoryFilter] = searchFilters.field("categoryFilter");
  const [page, setPage] = useState(1);
  const [completionBusy, setCompletionBusy] = useState(false);
  useEffect(
    () => setPage(1),
    [query, range, dateFilter, dateThrough, statusFilter, categoryFilter],
  );

  const load = () => {
    businessRequest("/api/appointments")
      .then((d) => setRows(d.appointments ?? []))
      .catch((e) => setActionError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);
  useAppointmentRefresh(load);

  const setStatus = async (id: string, status: AppointmentStatus) => {
    if (busy || completionBusy) return;
    setBusy(id);
    setActionError("");
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok)
        throw new Error(
          (await res.json()).error || "Could not update the appointment.",
        );
      if (res.ok) {
        const data = await res.json();
        setRows((rs) =>
          rs.map((r) =>
            r.id === id ? { ...r, status: data.appointment.status } : r,
          ),
        );
      }
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "Could not update the appointment.",
      );
    } finally {
      setBusy(null);
    }
  };

  const now = Date.now();
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => {
        const day = salonDay(new Date(r.appointmentDate));
        if (
          (dateFilter && day < dateFilter) ||
          (dateThrough && day > dateThrough)
        )
          return false;
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        if (categoryFilter !== "all" && r.serviceType !== categoryFilter)
          return false;
        const t = new Date(r.appointmentDate).getTime();
        if (range === "upcoming")
          return (
            r.status === "in_progress" ||
            ((t >= now - 1800000 || !!r.tracking?.arrived_at) &&
              ["pending", "confirmed"].includes(r.status))
          );
        if (range === "past")
          return (
            r.status !== "in_progress" &&
            (t < now ||
              ["cancelled", "completed", "no_show"].includes(r.status))
          );
        return true;
      })
      .filter(
        (r) =>
          !q ||
          r.serviceName.toLowerCase().includes(q) ||
          r.client?.name.toLowerCase().includes(q),
      )
      .sort(
        (a, b) =>
          new Date(a.appointmentDate).getTime() -
          new Date(b.appointmentDate).getTime(),
      );
  }, [
    rows,
    query,
    range,
    now,
    dateFilter,
    dateThrough,
    statusFilter,
    categoryFilter,
  ]);
  const categories = [
    ...new Set(rows.map((row) => row.serviceType).filter(Boolean)),
  ].sort();

  const pages = Math.max(1, Math.ceil(filtered.length / 10)),
    current = Math.min(page, pages),
    visible = filtered.slice((current - 1) * 10, current * 10);
  const selectedAppointment = rows.find((row) => row.id === selectedId);
  const bookingTarget = useBookingTarget(visible, (id) => {
    setSelectedId(id);
    searchFilters.reset();
    setDateThrough("");
    setCategoryFilter("all");
    setRange("all");
    setQuery("");
    setDateFilter("");
    setStatusFilter("all");
    const index = [...rows]
      .sort(
        (a, b) => Date.parse(a.appointmentDate) - Date.parse(b.appointmentDate),
      )
      .findIndex((row) => row.id === id);
    setPage(index >= 0 ? Math.floor(index / 10) + 1 : 1);
  });
  useEffect(() => {
    if (!bookingTarget) return;
    const index = [...rows]
      .sort(
        (a, b) => Date.parse(a.appointmentDate) - Date.parse(b.appointmentDate),
      )
      .findIndex((row) => row.id === bookingTarget);
    if (index >= 0) setPage(Math.floor(index / 10) + 1);
  }, [bookingTarget, rows]);
  return (
    <PortalWorkspace>
      <PageHeader
        title="My Appointments"
        subtitle="Your assigned visits, client references, and service records in one place."
      />
      <PortalMetrics
        items={[
          {
            label: "Today",
            value: loading
              ? "—"
              : rows.filter(
                  (r) =>
                    salonDay(new Date(r.appointmentDate)) === salonDay() &&
                    r.status !== "cancelled",
                ).length,
            icon: CalendarDays,
            note: "Scheduled visits · Philippine time",
          },
          {
            label: "Upcoming",
            value: loading
              ? "—"
              : rows.filter(
                  (r) =>
                    Date.parse(r.appointmentDate) >= now &&
                    ["pending", "confirmed", "in_progress"].includes(r.status),
                ).length,
            icon: Clock,
            note: "Pending and confirmed",
          },
          {
            label: "Completed",
            value: loading
              ? "—"
              : rows.filter((r) => r.status === "completed").length,
            icon: CheckCircle2,
            note: "Your completed services",
          },
          {
            label: "Clients",
            value: loading
              ? "—"
              : new Set(rows.map((r) => r.client?.id).filter(Boolean)).size,
            icon: Users,
            note: "From your assigned bookings",
          },
        ]}
      />
      {actionError && (
        <p role="alert" className="portal-alert">
          {actionError}
        </p>
      )}
      <section className="portal-panel">
        <div className="portal-panel-heading">
          <div>
            <h2>Your schedule</h2>
            <p>
              Open a visit to view its selected look, notes, and service
              actions.
            </p>
          </div>
          <span className="portal-pill">{rows.length} assigned</span>
        </div>
        <div className="portal-tabs" aria-label="Appointment range">
          {(["upcoming", "past", "all"] as const).map((value) => (
            <button
              key={value}
              aria-pressed={range === value}
              className="capitalize"
              onClick={() => setRange(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="portal-toolbar" onKeyDown={searchFilters.onKeyDown}>
          <label className="portal-search">
            <Search size={16} />
            <input
              aria-label="Search appointments"
              value={searchFilters.draft.query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search client or service"
            />
          </label>
          <label className="text-xs text-muted">
            From date
            <input
              type="date"
              value={searchFilters.draft.dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </label>
          <label className="text-xs text-[#3B2342]">
            Through date
            <input
              type="date"
              value={searchFilters.draft.dateThrough}
              onChange={(e) => setDateThrough(e.target.value)}
            />
          </label>
          <label className="text-xs text-muted">
            Status
            <select
              value={searchFilters.draft.statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {[
                "all",
                "pending",
                "confirmed",
                "in_progress",
                "completed",
                "no_show",
                "cancelled",
              ].map((value) => (
                <option key={value} value={value}>
                  {value === "all" ? "All statuses" : value}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-[#3B2342]">
            Service category
            <select
              value={searchFilters.draft.categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All categories</option>
              {categories.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>

        <FilterActions filters={searchFilters} />
</div>
        {loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : !visible.length ? (
          <EmptyState
            icon={CalendarDays}
            title="No visits in this view"
            body="Try another range or reset your filters."
          />
        ) : (
          <div className="workspace-appointment-cards">
            {visible.map((r) => (
              <button
                key={r.id}
                id={"booking-" + r.id}
                type="button"
                className="workspace-record-card workspace-appointment-card"
                aria-label={
                  "View visit: " +
                  r.serviceName +
                  ", " +
                  (r.client?.name ?? "Unknown client")
                }
                aria-haspopup="dialog"
                onClick={() => setSelectedId(r.id)}
              >
                <span className="workspace-visit-date">
                  <CalendarDays size={18} aria-hidden="true" />
                  <span>{formatDate(r.appointmentDate)}</span>
                  <strong>{formatTime(r.appointmentDate)}</strong>
                </span>
                <span className="workspace-visit-summary">
                  <span role="heading" aria-level={3}>
                    {r.serviceName}
                  </span>
                  <span>{r.client?.name ?? "Unknown client"}</span>
                  <span className="workspace-card-action">
                    View appointment{" "}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </span>
                </span>
                <span className="workspace-visit-status">
                  <StatusBadge status={r.status} />
                  <span>
                    {r.totalPrice === null
                      ? "Price to be confirmed"
                      : formatPeso(r.totalPrice)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
        <PortalPagination
          page={current}
          pages={pages}
          total={filtered.length}
          onChange={setPage}
        />
      </section>
      {selectedAppointment && (
        <WorkspaceDetailDialog
          key={selectedAppointment.id}
          title={selectedAppointment.serviceName}
          eyebrow="Appointment details"
          wide
          busy={!!busy || completionBusy}
          onClose={() => setSelectedId(null)}
        >
          <div className="workspace-detail-summary">
            <span>
              {selectedAppointment.client?.name ?? "Unknown client"} ·{" "}
              {formatDate(selectedAppointment.appointmentDate)} ·{" "}
              {formatTime(selectedAppointment.appointmentDate)}
            </span>
            <StatusBadge status={selectedAppointment.status} />
          </div>
          <div className="workspace-client-totals">
            <div>
              <span>Service category</span>
              <strong className="capitalize">
                {selectedAppointment.serviceType}
              </strong>
            </div>
            <div>
              <span>Recorded service amount</span>
              <strong>
                {selectedAppointment.totalPrice === null
                  ? "Price to be confirmed"
                  : formatPeso(selectedAppointment.totalPrice)}
              </strong>
            </div>
            <div>
              <span>Booking reference</span>
              <strong className="break-all">{selectedAppointment.id}</strong>
            </div>
          </div>
          {actionError && (
            <p role="alert" className="portal-alert">
              {actionError}
            </p>
          )}
          <div className="appointment-manage-layout">
            <div>
              <h4 className="portal-section-title mb-3">Visit details</h4>
              <p className="portal-help">
                {selectedAppointment.client?.email ??
                  "No client email available"}
              </p>
              <AppointmentLookPreview look={selectedAppointment.look} />
              <AppointmentServiceRecord record={selectedAppointment} />
              <ServiceControls
                id={selectedAppointment.id}
                status={selectedAppointment.status}
                appointmentDate={selectedAppointment.appointmentDate}
                record={selectedAppointment}
                onUpdated={load}
              />
              {selectedAppointment.notes && (
                <p className="mt-4 whitespace-pre-wrap rounded-lg bg-surface/30 p-4 text-sm text-secondary">
                  {selectedAppointment.notes}
                </p>
              )}
            </div>
            <div>
              {["pending", "confirmed", "in_progress"].includes(
                selectedAppointment.status,
              ) ? (
                <div className="rounded-lg border border-purple-light/20 p-4">
                  <h4 className="portal-section-title mb-3">Manage service</h4>
                  <p className="portal-help mb-4">
                    Record products used when completing the visit.
                  </p>
                  <ServiceCompletion
                    id={selectedAppointment.id}
                    status={selectedAppointment.status}
                    disabled={!!busy}
                    onCompleted={load}
                    onBusyChange={setCompletionBusy}
                  />
                  <label className="mt-4 block text-xs text-muted">
                    Appointment status
                    <select
                      aria-label="Appointment status"
                      value={selectedAppointment.status}
                      onChange={(e) => {
                        if (
                          e.target.value !== "cancelled" ||
                          confirm(
                            "Cancel this appointment? This cannot be undone.",
                          )
                        )
                          void setStatus(
                            selectedAppointment.id,
                            e.target.value as AppointmentStatus,
                          );
                      }}
                      disabled={
                        !!busy ||
                        completionBusy ||
                        selectedAppointment.status === "in_progress"
                      }
                    >
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </label>
                </div>
              ) : (
                <p className="portal-help rounded-lg border border-purple-light/15 p-4">
                  This visit is {selectedAppointment.status}. Its service
                  history is preserved.
                </p>
              )}
            </div>
          </div>
        </WorkspaceDetailDialog>
      )}
    </PortalWorkspace>
  );
}
