"use client";
import { PortalWorkspace, PortalMetrics } from "@/components/portal-workspace";
import {
  AppointmentServiceRecord,
  AppointmentReviewForm,
  ReviewSummary,
} from "@/components/appointment-service-record";
import type { ServiceRecord } from "@/lib/business/workflow-types";
import { businessRequest } from "@/lib/business/client";
import { useAppointmentRefresh } from "@/lib/business/use-appointment-refresh";
import {
  AppointmentLookPreview,
  type AppointmentLook,
} from "@/components/appointment-look";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Sparkles,
  CalendarDays,
  Heart,
  History,
  ArrowRight,
  Clock,
  CheckCircle2,
  ChevronDown,
  Star,
  UserRound,
  Tag,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  Card,
  StatusBadge,
  EmptyState,
  Skeleton,
  formatDate,
  formatTime,
  formatPeso,
} from "@/components/ui";
import type { AppointmentStatus } from "@/db/schema";
import { EditorialOffers } from "@/components/editorial-offers";
import { useActivePromotions } from "@/lib/use-active-promotions";

interface AppointmentRow extends ServiceRecord {
  look?: AppointmentLook | null;
  id: string;
  serviceName: string;
  serviceType: string;
  appointmentDate: string;
  status: AppointmentStatus;
  totalPrice: number | null;
  stylist: { id: string; name: string } | null;
}

const quickActions = [
  {
    href: "/client/ai-consultation",
    icon: Sparkles,
    title: "AI Consultation",
    body: "Talk through your direction and explore three generated looks",
  },
  {
    href: "/booking",
    icon: CalendarDays,
    title: "Book a New Ritual",
    body: "Reserve your next appointment",
  },
  {
    href: "/client/saved-looks",
    icon: Heart,
    title: "My Saved Looks",
    body: "Revisit your saved previews or book a look you love",
  },
  {
    href: "/client/consultation-history",
    icon: History,
    title: "Consultation History",
    body: "Your private conversations, reference photos, and results",
  },
];

function CompletedVisit({
  visit,
  onSubmitted,
}: {
  visit: AppointmentRow;
  onSubmitted: () => void;
}) {
  const [panel, setPanel] = useState<"details" | "review" | null>(null);
  const { review, ...record } = visit;
  const id = `visit-${visit.id}`;
  const hasDetails = Boolean(
    visit.look || visit.completedAt || visit.tracking || visit.activity?.length ||
    visit.products?.length || visit.inventoryConsumption?.length,
  );

  return (
    <section className="completed-visit" aria-labelledby={id}>
      <div className="visit-summary">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 id={id} className="text-lg">{visit.serviceName}</h3>
            <StatusBadge status={visit.status} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-secondary">
            <span className="flex items-center gap-2">
              <CalendarDays size={15} className="shrink-0 text-gold" aria-hidden="true" />
              {formatDate(visit.appointmentDate)} at {formatTime(visit.appointmentDate)}
            </span>
            <span className="flex items-center gap-2">
              <UserRound size={15} className="shrink-0 text-gold" aria-hidden="true" />
              {visit.stylist?.name ?? "Unassigned aesthetician"}
            </span>
          </div>
        </div>
        <div className="visit-amount">
          <span className="text-xs text-muted">Recorded amount</span>
          <strong className="text-base font-semibold text-primary tabular-nums">
            {visit.totalPrice === null ? "Price to be confirmed" : formatPeso(visit.totalPrice)}
          </strong>
        </div>
        <div className="visit-actions">
          {hasDetails && (
            <button
              type="button"
              className="portal-button"
              aria-expanded={panel === "details"}
              aria-controls={`${id}-details`}
              onClick={() => setPanel(panel === "details" ? null : "details")}
            >
              Visit details
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          )}
          {(visit.stylist || review) && (
            <button
              type="button"
              className={review ? "portal-button" : "portal-button portal-primary"}
              aria-expanded={panel === "review"}
              aria-controls={`${id}-review`}
              onClick={() => setPanel(panel === "review" ? null : "review")}
            >
              <Star size={15} fill={review ? "currentColor" : "none"} aria-hidden="true" />
              {review ? `Your review · ${review.rating}/5` : "Rate visit"}
            </button>
          )}
        </div>
      </div>
      {hasDetails && (
        <div id={`${id}-details`} hidden={panel !== "details"} className="visit-details">
          <AppointmentLookPreview look={visit.look} />
          <AppointmentServiceRecord record={record} />
        </div>
      )}
      {(visit.stylist || review) && (
        <div id={`${id}-review`} hidden={panel !== "review"} className="visit-review">
          {review ? (
            <ReviewSummary review={review} />
          ) : (
            <AppointmentReviewForm id={visit.id} onSubmitted={onSubmitted} />
          )}
        </div>
      )}
    </section>
  );
}

export default function ClientDashboard() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const promotions = useActivePromotions();

  const load = () => {
    businessRequest("/api/appointments")
      .then((value) => {
        setAppointments(value.appointments ?? []);
        setError("");
      })
      .catch((cause) => setError(cause.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);
  useAppointmentRefresh(load);

  const now = Date.now();
  const upcoming = appointments
    .filter(
      (a) =>
        new Date(a.appointmentDate).getTime() >= now &&
        ["pending", "confirmed"].includes(a.status),
    )
    .sort(
      (a, b) =>
        new Date(a.appointmentDate).getTime() -
        new Date(b.appointmentDate).getTime(),
    );

  const completed = appointments
    .filter((a) => a.status === "completed")
    .sort(
      (a, b) =>
        Date.parse(b.completedAt ?? b.appointmentDate) -
        Date.parse(a.completedAt ?? a.appointmentDate),
    )
    .slice(0, 4);

  const firstName = user?.name?.split(" ")[0] ?? "";

  return (
    <PortalWorkspace>
      {/* Welcome */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="portal-hero"
      >
        <div>
          <p className="portal-eyebrow">Your beauty journal</p>
          <h1 className="font-serif text-3xl text-white">
            Welcome back{firstName && `, ${firstName}`}
          </h1>
          <p className="mt-1.5 text-[13px] text-muted">
            {upcoming.length > 0
              ? `You have ${upcoming.length} upcoming appointment${upcoming.length > 1 ? "s" : ""}.`
              : "No upcoming appointments — book when you’re ready."}
          </p>
        </div>
        <Link href="/booking" className="portal-button portal-primary">
          Book a visit
          <ArrowRight size={15} />
        </Link>
      </motion.div>
      {error && (
        <p role="alert" className="portal-alert">
          {error}
        </p>
      )}
      {promotions.length > 0 && (
        <section className="client-promo-section" aria-labelledby="client-promo-title">
          <div className="client-promo-heading">
            <Tag size={18} aria-hidden="true" />
            <h2 id="client-promo-title">Active offers</h2>
          </div>
          <EditorialOffers promotions={promotions} />
        </section>
      )}
      <PortalMetrics
        items={[
          {
            label: "Upcoming visits",
            value: loading ? "—" : upcoming.length,
            icon: CalendarDays,
            note: "Your next moments of care",
          },
          {
            label: "Completed visits",
            value: loading
              ? "—"
              : appointments.filter((a) => a.status === "completed").length,
            icon: CheckCircle2,
            note: "Your service history",
          },
          {
            label: "Next appointment",
            value: loading
              ? "—"
              : upcoming[0]
                ? formatDate(upcoming[0].appointmentDate)
                : "Not booked",
            icon: Clock,
            note: upcoming[0]
              ? formatTime(upcoming[0].appointmentDate)
              : "Choose a time that suits you",
          },
          {
            label: "Your account",
            value: "Private",
            icon: Heart,
            note: "Looks and consultations belong to you",
          },
        ]}
      />

      {/* Quick actions */}
      <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {quickActions.map((a, i) => (
          <motion.div
            key={a.href}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: i * 0.06 }}
          >
            <Link
              href={a.href}
              className="group flex h-full flex-col rounded-sm border border-purple-light/15 bg-card p-5 transition-colors hover:border-gold/40"
            >
              <div className="mb-3.5 inline-flex h-10 w-10 items-center justify-center rounded-full border border-gold/25 bg-gold/10">
                <a.icon size={17} className="text-gold" />
              </div>
              <h3 className="mb-1.5 font-serif text-base text-white">
                {a.title}
              </h3>
              <p className="mb-3 flex-1 text-[12px] leading-relaxed text-muted">
                {a.body}
              </p>
              <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[1.5px] text-gold">
                Open
                <ArrowRight
                  size={11}
                  className="transition-transform group-hover:translate-x-1"
                />
              </span>
            </Link>
          </motion.div>
        ))}
      </div>

      {!loading && completed.length > 0 && (
        <Card className="recent-visits mb-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <h2 className="font-serif text-xl">Recently Completed</h2>
            <Link href="/client/appointments" className="portal-button">
              All appointments and reviews
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          {completed.map((visit) => (
            <CompletedVisit key={visit.id} visit={visit} onSubmitted={load} />
          ))}
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Upcoming appointments */}
        <Card>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-serif text-xl text-white">Upcoming</h2>
            <Link
              href="/client/appointments"
              className="portal-button text-[10px] font-semibold uppercase tracking-[1.5px] text-gold"
            >
              View all
            </Link>
          </div>

          {loading ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : upcoming.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Nothing booked yet"
              body="Your next appointment will show up here."
              action={
                <Link
                  href="/booking"
                  className="bg-gold px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[1.5px] text-card transition-colors hover:bg-gold-hover"
                >
                  Book Now
                </Link>
              }
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {upcoming.slice(0, 4).map((a) => (
                <li
                  key={a.id}
                  className="flex items-start justify-between gap-4 rounded-sm border border-purple-light/10 bg-surface/25 p-4"
                >
                  <div className="min-w-0">
                    <p className="mb-1 truncate text-[13px] font-medium text-white">
                      {a.serviceName}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                      <span className="flex items-center gap-1">
                        <CalendarDays size={11} />
                        {formatDate(a.appointmentDate)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock size={11} />
                        {formatTime(a.appointmentDate)}
                      </span>
                      <span>
                        with {a.stylist?.name ?? "Unassigned aesthetician"}
                      </span>
                    </p>
                    <AppointmentLookPreview look={a.look} />
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <StatusBadge status={a.status} />
                    <span className="text-[11px] text-muted">
                      {formatPeso(a.totalPrice)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* The current AI studio. Previous Advisor data remains in the database. */}
        <Card>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-serif text-xl text-white">Your AI Studio</h2>
            <Link
              href="/client/ai-consultation"
              className="portal-button text-[10px] font-semibold uppercase tracking-[1.5px] text-gold"
            >
              Start consultation
            </Link>
          </div>
          <p className="mb-5 text-sm leading-relaxed text-secondary">
            Start with a short consultation or choose an AI style yourself.
            Revisit your uploaded references and archived results in
            Consultation History.
          </p>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
            {[
              { href: "/client/hair-studio", name: "Hairstyle" },
              { href: "/client/makeup-studio", name: "Makeup" },
              { href: "/client/nail-studio", name: "Nails" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between rounded-lg border border-purple-light/15 bg-surface/25 px-4 py-3 text-sm text-white transition-colors hover:border-gold/50"
              >
                {item.name}
                <ArrowRight size={15} className="text-gold" />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </PortalWorkspace>
  );
}
