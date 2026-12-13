"use client";
import { useAppliedFilters, FilterActions } from "@/components/applied-filters";
import {
  AppointmentServiceRecord,
  AppointmentReviewForm,
} from "@/components/appointment-service-record";
import type { ServiceRecord } from "@/lib/business/workflow-types";
import { useAppointmentRefresh } from "@/lib/business/use-appointment-refresh";
import { useBookingTarget } from "@/lib/use-booking-target";

import {
  AppointmentLookPreview,
  type AppointmentLook,
} from "@/components/appointment-look";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Clock,
  User,
  X,
  Loader2,
  Search,
  ArrowUpRight,
} from "lucide-react";
import {
  PageHeader,
  Card,
  StatusBadge,
  EmptyState,
  Skeleton,
  formatDate,
  formatTime,
  formatPeso,
} from "@/components/ui";
import type { AppointmentStatus } from "@/db/schema";
import { salonDay } from "@/lib/business/dates";

interface Row extends ServiceRecord {
  look?: AppointmentLook | null;
  id: string;
  serviceName: string;
  serviceType: string;
  appointmentDate: string;
  status: AppointmentStatus;
  totalPrice: number | null;
  notes: string | null;
  stylist: { id: string; name: string } | null;
}

type Filter = "upcoming" | "past" | "all";

export default function ClientAppointmentsPage() {
  const searchFilters = useAppliedFilters({query: "", from: "", to: "", status: ""});

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [query, setQuery] = searchFilters.field("query");
  const [from, setFrom] = searchFilters.field("from");
  const [to, setTo] = searchFilters.field("to");
  const [status, setStatus] = searchFilters.field("status");
  const [selected, setSelected] = useState<Row | null>(null);
  const openedVisit = useRef("");
  const [cancelling, setCancelling] = useState<string | null>(null);
  const bookingTarget = useBookingTarget(rows, () => setFilter("all"));

  const load = () => {
    fetch("/api/appointments")
      .then((r) => r.json())
      .then((d) => setRows(d.appointments ?? []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);
  useAppointmentRefresh(load);
  useEffect(() => {
    const visitId = new URLSearchParams(window.location.search).get("visit");
    if (!visitId || !/^[0-9a-f-]{36}$/i.test(visitId) || openedVisit.current === visitId) return;
    const visit = rows.find((row) => row.id === visitId);
    if (!visit) return;
    openedVisit.current = visitId;
    setFilter("past");
    setSelected(visit);
  }, [rows]);

  const cancel = async (id: string) => {
    if (!confirm("Cancel this appointment?")) return;
    setCancelling(id);
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (res.ok) load();
    } finally {
      setCancelling(null);
    }
  };

  const now = Date.now();
  const filtered = rows.filter((r) => {
    const t = new Date(r.appointmentDate).getTime();
    const day = salonDay(new Date(r.appointmentDate));
    const matchesTab =
      filter === "upcoming"
        ? r.status === "in_progress" ||
          ((t >= now - 1800000 || !!r.tracking?.arrived_at) &&
            ["pending", "confirmed"].includes(r.status))
        : filter === "past"
          ? r.status !== "in_progress" &&
            (t < now ||
              ["cancelled", "completed", "no_show"].includes(r.status))
          : true;
    const q = query.trim().toLowerCase();
    return (
      matchesTab &&
      (!status || r.status === status) &&
      (!from || day >= from) &&
      (!to || day <= to) &&
      (!q ||
        `${r.serviceName} ${r.stylist?.name ?? ""} ${r.status} ${r.notes ?? ""}`
          .toLowerCase()
          .includes(q))
    );
  });

  const filters: Array<{ key: Filter; label: string }> = [
    { key: "upcoming", label: "Upcoming" },
    { key: "past", label: "Past" },
    { key: "all", label: "All" },
  ];

  return (
    <>
      <PageHeader
        title="My Appointments"
        subtitle="Everything you've booked with us."
        action={
          <Link
            href="/booking"
            className="bg-gold px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[1.5px] text-card transition-colors hover:bg-gold-hover"
          >
            Book New
          </Link>
        }
      />

      {/* Filters */}
      <div className="mb-4 flex gap-1 rounded-sm border border-purple-light/15 bg-surface/30 p-1">
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`relative flex-1 rounded-sm py-2 text-[11px] font-medium uppercase tracking-[1.5px] transition-colors ${
              filter === f.key
                ? "text-white"
                : "text-muted hover:text-secondary"
            }`}
          >
            {filter === f.key && (
              <motion.span
                layoutId="appt-filter"
                className="absolute inset-0 rounded-sm bg-purple/30"
              />
            )}
            <span className="relative">{f.label}</span>
          </button>
        ))}
      </div>

      <section className="appointment-filters" aria-label="Filter appointments" onKeyDown={searchFilters.onKeyDown}>
        <label className="appointment-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search appointments</span>
          <input
            type="search"
            value={searchFilters.draft.query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search service, aesthetician, or notes"
          />
        </label>
        <label>
          Status
          <select value={searchFilters.draft.status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {[
              "pending",
              "confirmed",
              "in_progress",
              "completed",
              "cancelled",
              "no_show",
            ].map((v) => (
              <option key={v} value={v}>
                {v.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            value={searchFilters.draft.from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={searchFilters.draft.to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>

      <FilterActions filters={searchFilters} />
</section>

      {loading ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title={
              filter === "upcoming"
                ? "No upcoming appointments"
                : "Nothing here"
            }
            body={
              filter === "upcoming"
                ? "Book a service and it will appear here."
                : "Try a different filter."
            }
            action={
              filter === "upcoming" ? (
                <Link
                  href="/booking"
                  className="bg-gold px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[1.5px] text-card transition-colors hover:bg-gold-hover"
                >
                  Book Now
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((r, i) => {
            const isUpcoming =
              new Date(r.appointmentDate).getTime() >= now &&
              ["pending", "confirmed"].includes(r.status);
            return (
              <motion.div
                key={r.id}
                id={"booking-" + r.id}
                className={`scroll-mt-36 ${bookingTarget === r.id ? "rounded-lg ring-1 ring-gold/60" : ""}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: Math.min(i * 0.05, 0.3) }}
              >
                <Card className="appointment-summary-card">
                  <button
                    type="button"
                    className="appointment-summary-open"
                    onClick={() => setSelected(r)}
                    aria-label={`View details for ${r.serviceName}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="mb-2 flex flex-wrap items-center gap-3">
                        <strong className="font-serif text-lg text-white">
                          {r.serviceName}
                        </strong>
                        <StatusBadge status={r.status} />
                      </span>
                      <span className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={12} />
                          {formatDate(r.appointmentDate)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock size={12} />
                          {formatTime(r.appointmentDate)}
                        </span>
                        {r.stylist && (
                          <span className="inline-flex items-center gap-1.5">
                            <User size={12} />
                            {r.stylist.name}
                          </span>
                        )}
                      </span>
                      <span className="block text-sm font-medium text-gold">
                        {r.totalPrice === null
                          ? "Price to be confirmed"
                          : formatPeso(r.totalPrice)}
                      </span>
                    </span>
                    <span className="appointment-open-hint">
                      Details <ArrowUpRight size={15} />
                    </span>
                  </button>
                  {isUpcoming && (
                    <button
                      onClick={() => cancel(r.id)}
                      disabled={cancelling === r.id}
                      className="appointment-cancel"
                    >
                      {cancelling === r.id ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <X size={11} />
                      )}{" "}
                      Cancel appointment
                    </button>
                  )}
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
      {selected && (
        <AppointmentDetailsDialog
          appointment={selected}
          onClose={() => setSelected(null)}
          onCancel={() => {
            setSelected(null);
            void cancel(selected.id);
          }}
          onUpdated={load}
          cancelling={cancelling === selected.id}
        />
      )}
    </>
  );
}

function AppointmentDetailsDialog({
  appointment: r,
  onClose,
  onCancel,
  onUpdated,
  cancelling,
}: {
  appointment: Row;
  onClose: () => void;
  onCancel: () => void;
  onUpdated: () => void;
  cancelling: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="appointment-detail-dialog"
      aria-labelledby="appointment-detail-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <div className="appointment-detail-head">
        <div>
          <p className="portal-eyebrow">Appointment details</p>
          <h2 id="appointment-detail-title">{r.serviceName}</h2>
        </div>
        <button
          type="button"
          aria-label="Close details"
          onClick={() => ref.current?.close()}
        >
          ×
        </button>
      </div>
      <div className="appointment-detail-body">
        <div className="appointment-detail-grid">
          <div>
            <span>Status</span>
            <StatusBadge status={r.status} />
          </div>
          <div>
            <span>Date and time</span>
            <strong>
              {formatDate(r.appointmentDate)} · {formatTime(r.appointmentDate)}
            </strong>
          </div>
          <div>
            <span>Aesthetician</span>
            <strong>{r.stylist?.name ?? "To be assigned"}</strong>
          </div>
          <div>
            <span>Service total</span>
            <strong>
              {r.totalPrice === null
                ? "Price to be confirmed"
                : formatPeso(r.totalPrice)}
            </strong>
          </div>
        </div>
        {r.notes && (
          <section>
            <h3>Your notes</h3>
            <p>{r.notes}</p>
          </section>
        )}
        <AppointmentLookPreview look={r.look} />
        <AppointmentServiceRecord record={r} clientView />
        {r.status === "completed" && r.stylist && (
          <AppointmentReviewForm
            id={r.id}
            review={r.review}
            onSubmitted={onUpdated}
          />
        )}
      </div>
      <div className="appointment-detail-actions">
        {["pending", "confirmed"].includes(r.status) &&
          new Date(r.appointmentDate).getTime() >= Date.now() && (
            <button
              type="button"
              className="appointment-cancel"
              onClick={onCancel}
              disabled={cancelling}
            >
              {cancelling ? "Cancelling…" : "Cancel appointment"}
            </button>
          )}
        <button
          type="button"
          className="portal-button"
          onClick={() => ref.current?.close()}
        >
          Done
        </button>
      </div>
    </dialog>
  );
}
