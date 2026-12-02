"use client";
import {
  AppointmentServiceRecord,
  AppointmentReviewForm,
} from "@/components/appointment-service-record";
import type { ServiceRecord } from "@/lib/business/workflow-types";
import { useAppointmentRefresh } from "@/lib/business/use-appointment-refresh";
import { useBookingTarget } from "@/lib/use-booking-target";
import { salonDay } from "@/lib/business/dates";

import {
  AppointmentLookPreview,
  type AppointmentLook,
} from "@/components/appointment-look";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { CalendarDays, Clock, User, X, Loader2 } from "lucide-react";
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
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatusFilter] = useState("all");
  const [category, setCategory] = useState("all");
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
  const categories = [...new Set(rows.map((row) => row.serviceType).filter(Boolean))].sort();
  const filtered = rows.filter((r) => {
    const t = new Date(r.appointmentDate).getTime();
    const day = salonDay(new Date(r.appointmentDate));
    const words = `${r.serviceName} ${r.stylist?.name ?? ""}`.toLowerCase();
    if (query.trim() && !words.includes(query.trim().toLowerCase())) return false;
    if (from && day < from || to && day > to) return false;
    if (status !== "all" && r.status !== status) return false;
    if (category !== "all" && r.serviceType !== category) return false;
    if (filter === "upcoming")
      return r.status==="in_progress" || (t>=now-1800000 || !!r.tracking?.arrived_at) && ["pending","confirmed"].includes(r.status);
    if (filter === "past")
      return r.status!=="in_progress" && (t < now || ["cancelled", "completed", "no_show"].includes(r.status));
    return true;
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
      <div className="mb-6 flex gap-1 rounded-sm border border-purple-light/15 bg-surface/30 p-1">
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

      <div className="mb-6 grid gap-3 rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-4 sm:grid-cols-2 xl:grid-cols-6">
        <label className="text-xs font-medium text-[#3B2342] xl:col-span-2">Search service or aesthetician<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search appointments" className="mt-1 w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-3 py-2 text-[#4B1D52] placeholder:text-[#7A6680]" /></label>
        <label className="text-xs font-medium text-[#3B2342]">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-3 py-2 text-[#4B1D52]" /></label>
        <label className="text-xs font-medium text-[#3B2342]">Through<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-3 py-2 text-[#4B1D52]" /></label>
        <label className="text-xs font-medium text-[#3B2342]">Status<select value={status} onChange={(e) => setStatusFilter(e.target.value)} className="mt-1 w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-3 py-2 text-[#4B1D52]"><option value="all">All statuses</option>{["pending","confirmed","in_progress","completed","cancelled","no_show"].map((value) => <option key={value} value={value}>{value === "in_progress" ? "In session" : value.replace("_", " ")}</option>)}</select></label>
        <label className="text-xs font-medium text-[#3B2342]">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-3 py-2 text-[#4B1D52]"><option value="all">All categories</option>{categories.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <button type="button" className="rounded-lg border border-[#B89B5E] px-3 py-2 text-xs font-semibold text-[#4B1D52] sm:col-span-2 xl:col-span-6 xl:justify-self-end" onClick={() => { setFilter("all"); setQuery(""); setFrom(""); setTo(""); setStatusFilter("all"); setCategory("all"); }}>Clear Filters</button>
      </div>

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
                <Card className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-3">
                      <h3 className="font-serif text-lg text-white">
                        {r.serviceName}
                      </h3>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
                      <span className="flex items-center gap-1.5">
                        <CalendarDays size={12} />
                        {formatDate(r.appointmentDate)}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Clock size={12} />
                        {formatTime(r.appointmentDate)}
                      </span>
                      {r.stylist && (
                        <span className="flex items-center gap-1.5">
                          <User size={12} />
                          {r.stylist.name}
                        </span>
                      )}
                    </p>
                    <AppointmentLookPreview look={r.look} />
                    <AppointmentServiceRecord record={r} />
                    {r.status === "completed" && r.stylist && (
                      <AppointmentReviewForm
                        id={r.id}
                        review={r.review}
                        onSubmitted={load}
                      />
                    )}
                    {r.notes && (
                      <p className="mt-2 rounded-sm border border-purple-light/10 bg-surface/25 p-2.5 text-[12px] leading-relaxed text-secondary">
                        {r.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2.5">
                    <span className="text-[15px] font-medium text-white">
                      {r.totalPrice === null
                        ? "Price to be confirmed"
                        : formatPeso(r.totalPrice)}
                    </span>
                    {isUpcoming && (
                      <button
                        onClick={() => cancel(r.id)}
                        disabled={cancelling === r.id}
                        className="flex items-center gap-1.5 border border-error/30 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[1.5px] text-error transition-colors hover:bg-error/10 disabled:opacity-50"
                      >
                        {cancelling === r.id ? (
                          <Loader2 size={11} className="animate-spin" />
                        ) : (
                          <X size={11} />
                        )}
                        Cancel
                      </button>
                    )}
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </>
  );
}
