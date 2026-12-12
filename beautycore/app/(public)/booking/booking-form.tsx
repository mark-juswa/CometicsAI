"use client";
import { LookInformation } from "@/components/look-information";
import { featureFromType } from "@/lib/business/look-information";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  businessRequest,
  savedGroup,
  type SavedLook,
} from "@/lib/business/client";
import { salonDay, salonDateTime } from "@/lib/business/dates";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Calendar,
  Clock,
  User,
  Loader2,
  CheckCircle,
  AlertCircle,
  Star,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  allServices,
  serviceGroups,
  parsePrice,
  type ServiceGroup,
} from "@/lib/services";
import { formatPromotionPeso, promotionDiscountLabel, promotionPrice, type SalonPromotion } from "@/lib/promotions";

export default function BookingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const [step, setStep] = useState<1 | 2>(1);
  const stepHeading = useRef<HTMLHeadingElement>(null);

  function moveToStep(next: 1 | 2) {
    setError("");
    setStep(next);
    window.requestAnimationFrame(() => stepHeading.current?.focus());
  }

  const lookId = searchParams.get("look");
  const promoId = searchParams.get("promo");
  const [promotions, setPromotions] = useState<SalonPromotion[]>([]);
  const [look, setLook] = useState<SavedLook | null>(null);
  const [lookLoading, setLookLoading] = useState(!!lookId);
  const [lookError, setLookError] = useState("");
  const preselectedGroup = searchParams.get("service");
  const preselectedTreatment = searchParams.get("treatment");
  const firstGroup = preselectedGroup
    ? serviceGroups.find((g) => g.id === preselectedGroup) || serviceGroups[0]
    : serviceGroups[0];

  const [catalog, setCatalog] = useState<
    ((typeof allServices)[number] & { id?: string })[]
  >([]);
  const [catalogError, setCatalogError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    businessRequest("/api/services", { signal: c.signal })
      .then((d) => setCatalog(d.services))
      .catch((e) => {
        if (!c.signal.aborted) setCatalogError(e.message);
      });
    return () => c.abort();
  }, []);
  useEffect(() => {
    let mounted = true;
    fetch('/api/promotions/active', { cache: 'no-store' }).then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => { if (mounted) setPromotions(data.promotions ?? []); }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  const appliedPromo = promotions.find((promotion) => promotion.id === promoId);
  const eligibleServiceIds = appliedPromo?.storewide ? null : new Set(appliedPromo?.eligibleServices.map((service) => service.id) ?? []);
  const [group, setGroup] = useState<ServiceGroup>(firstGroup);
  const [serviceName, setServiceName] = useState("");
  const [manualStylist, setManualStylist] = useState(false);
  const manualStylistRef = useRef(false);
  const [autoAssigningStylist, setAutoAssigningStylist] = useState(false);
  const autoStylistRequest = useRef(0);
  function setManualStylistPreference(value: boolean) {
    manualStylistRef.current = value;
    setManualStylist(value);
  }
  const appliedPrefill = useRef("");
  useEffect(() => {
    if (serviceName || !catalog.length) return;
    const firstService = catalog.find(
      (service) =>
        service.groupId === group.id &&
        (!promoId ||
          !appliedPromo ||
          appliedPromo.storewide ||
          (!!service.id && eligibleServiceIds?.has(service.id))),
    );
    if (firstService) setServiceName(firstService.name);
  }, [
    catalog,
    group.id,
    serviceName,
    promoId,
    appliedPromo,
    eligibleServiceIds,
  ]);
  useEffect(() => {
    if (!preselectedTreatment || !catalog.length || lookId) return;
    const key = `${firstGroup.id}:${preselectedTreatment}`;
    if (appliedPrefill.current === key) return;
    appliedPrefill.current = key;
    const selected = catalog.find((service) => service.groupId === firstGroup.id && service.name === preselectedTreatment);
    if (selected) {
      setGroup(firstGroup);
      setServiceName(selected.name);
    }
  }, [catalog, firstGroup, preselectedTreatment, lookId]);
  useEffect(() => {
    if (!appliedPromo || catalog.length === 0) return;
    const eligible = catalog.filter((service) => service.id && (appliedPromo.storewide || eligibleServiceIds?.has(service.id)));
    if (eligible.length === 0) return;
    const selected = eligible.find((service) => service.name === serviceName) ?? eligible.find((service) => service.groupId === group.id) ?? eligible[0];
    const selectedGroup = serviceGroups.find((item) => item.id === selected.groupId);
    if (selectedGroup && (selected.name !== serviceName || selectedGroup.id !== group.id)) {
      setGroup(selectedGroup);
      setServiceName(selected.name);
    }
  }, [appliedPromo, catalog, serviceName, group.id]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [stylistId, setStylistId] = useState("");
  const [notes, setNotes] = useState("");

  const [stylists, setStylists] = useState<Array<{ id: string; name: string; rating: number | null; reviewCount: number }>>(
    [],
  );
  const [stylistsError, setStylistsError] = useState("");
  const [stylistsRevision, setStylistsRevision] = useState(0);
  const [stylistsLoading, setStylistsLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [bookingStatus, setBookingStatus] = useState("");
  const [slots, setSlots] = useState<{ time: string; available: boolean }[]>(
      [],
    ),
    [slotsLoading, setSlotsLoading] = useState(false),
    [slotsError, setSlotsError] = useState(""),
    [slotRevision, setSlotRevision] = useState(0),
    [lookRevision, setLookRevision] = useState(0);
  const bookingLock = useRef(false);
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (redirectTimer.current) clearTimeout(redirectTimer.current);
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    if (!serviceName) {
      setStylists([]);
      setStylistId("");
      setStylistsLoading(false);
      return () => controller.abort();
    }
    const params = new URLSearchParams({
      serviceType: group.serviceType,
      serviceName,
    });

    const selectedService = catalog.find(s => s.groupId === group.id && s.name === serviceName);
    if (selectedService?.id) params.set("serviceId", selectedService.id);
    setStylists([]);
    setStylistsError("");
    setStylistsLoading(true);
    fetch("/api/stylists?" + params, { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok)
          throw new Error(
            data.error || "Could not check aesthetician availability.",
          );
        if (!controller.signal.aborted) {
          const available = data.stylists || [];
          setStylists(available);
          setStylistId((current) => {
            if (manualStylistRef.current && available.some((person: { id: string }) => person.id === current))
              return current;
            return available[0]?.id ?? "";
          });
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) { setStylists([]); setStylistId(""); setStylistsError(cause.message || "Could not load qualified aestheticians."); }
      })
      .finally(() => {
        if (!controller.signal.aborted) setStylistsLoading(false);
      });
    return () => controller.abort();
  }, [group.id, group.serviceType, serviceName, catalog, stylistsRevision]);

  useEffect(() => {
    const controller = new AbortController();
    setSlots([]);
    setSlotsError("");
    if (!date || !serviceName) {
      setSlotsLoading(false);
      return;
    }
    setSlotsLoading(true);
    const params = new URLSearchParams({ date, service: serviceName });
    const selected = catalog.find((s) => s.groupId === group.id && s.name === serviceName);
    if (selected?.id) params.set("serviceId", selected.id);
    if (manualStylist && stylistId) params.set("stylist", stylistId);
    businessRequest("/api/appointments/availability?" + params, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setSlots(data.slots ?? []);
          setTime((current) =>
            current &&
            (data.slots ?? []).some(
              (slot: { time: string; available: boolean }) =>
                slot.time === current && slot.available,
            )
              ? current
              : "",
          );
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setSlotsError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSlotsLoading(false);
      });
    return () => controller.abort();
  }, [date, serviceName, stylistId, manualStylist, slotRevision, catalog]);
  useEffect(() => {
    const refresh = () => setSlotRevision((value) => value + 1);
    const timer=setInterval(()=>{if(document.visibilityState==="visible")refresh();},10000);
    window.addEventListener("focus", refresh);
    window.addEventListener("appointments-updated", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("appointments-updated", refresh);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLook(null);
    setLookError("");
    setLookLoading(!!lookId && !!user);
    if (!lookId || !user) return;
    businessRequest("/api/saved-looks/" + encodeURIComponent(lookId), {
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        setLook(data.look);
        const group = serviceGroups.find(
          (g) =>
            g.id ===
            (data.look.bookingService?.groupId ??
              savedGroup(data.look.styleType)),
        );
        if (group) {
          setGroup(group);
          setServiceName(data.look.bookingService?.name ?? "");
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setLookError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLookLoading(false);
      });
    return () => controller.abort();
  }, [lookId, user?.id, lookRevision]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bookingLock.current) return;
    setError("");

    if (step === 1) {
      if (!serviceName) {
        setError("Choose a treatment to continue.");
        return;
      }
      if (!stylistId || !stylists.some((stylist) => stylist.id === stylistId)) {
        setError("Select an aesthetician to continue.");
        return;
      }
      moveToStep(2);
      return;
    }

    if (autoAssigningStylist) {
      setError("Please wait while we confirm an aesthetician for this time.");
      return;
    }

    if (!user) {
      const bookingQuery = new URLSearchParams();
      bookingQuery.set("service", group.id);
      bookingQuery.set("treatment", serviceName);
      if (lookId) bookingQuery.set("look", lookId);
      if (promoId) bookingQuery.set("promo", promoId);
      const bookingSearch = bookingQuery.toString();
      const bookingPath = `/booking${bookingSearch ? `?${bookingSearch}` : ""}`;
      router.push(`/login?redirect=${encodeURIComponent(bookingPath)}`);
      return;
    }

    if (lookId && (lookLoading || lookError || !look)) {
      setError(
        "Wait for your selected look to load, or retry loading it below.",
      );
      return;
    }
    if (!serviceName) {
      setError("Please choose the salon service for your look.");
      return;
    }
    if (!stylistId || !stylists.some((stylist) => stylist.id === stylistId)) {
      setError("Select an aesthetician to confirm your booking.");
      return;
    }
    if (
      slotsLoading ||
      slotsError ||
      !slots.some((slot) => slot.time === time && slot.available)
    ) {
      setError("Choose an available appointment time.");
      return;
    }
    if (!date || !time) {
      setError("Please select a date and time.");
      setLoading(false);
      return;
    }

    const appointmentDate = new Date(salonDateTime(date, time));
    if (appointmentDate.getTime() < Date.now()) {
      setError("Please choose a future date and time.");
      setLoading(false);
      return;
    }

    const selectedService = catalog.find((s) => s.groupId === group.id && s.name === serviceName);
    if (appliedPromo && (!selectedService?.id || (!appliedPromo.storewide && !eligibleServiceIds?.has(selectedService.id)))) {
      setError("This offer is no longer available for the selected service. Choose an eligible treatment or remove the offer.");
      return;
    }
    const totalPrice = selectedService
      ? parsePrice(selectedService.price)
      : null;

    bookingLock.current = true;
    setLoading(true);
    try {
      const data = await businessRequest("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lookId: look?.id,
          serviceId: selectedService?.id,
          serviceName,
          serviceType: group.serviceType,
          appointmentDate: appointmentDate.toISOString(),
          stylistId,
          totalPrice,
          promoId: appliedPromo?.id,
          notes: notes.trim() || undefined,
        }),
      });

      window.dispatchEvent(new Event("appointments-updated"));
      setBookingStatus(data.appointment?.status || "pending");
      setSuccess(true);
      redirectTimer.current = setTimeout(
        () => router.push("/client/appointments"),
        2000,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not book your appointment.",
      );
      setSlotRevision((value) => value + 1);
    } finally {
      bookingLock.current = false;
      setLoading(false);
    }
  };

  const serviceOptions = catalog
    .filter((s) => s.groupId === group.id && (!promoId || !appliedPromo || appliedPromo.storewide || (!!s.id && eligibleServiceIds?.has(s.id))))
    .map((s) => ({ value: s.name, label: `${s.name} — ${s.price}` }));

  async function chooseAppointmentTime(value: string) {
    setTime(value);
    setError("");
    if (!value || manualStylist || !date || !serviceName) return;
    const requestId = ++autoStylistRequest.current;
    const appointmentDate = new Date(salonDateTime(date, value)).toISOString();
    const params = new URLSearchParams({
      serviceType: group.serviceType,
      serviceName,
      appointmentDate,
    });
    const selectedService = catalog.find(s => s.groupId === group.id && s.name === serviceName);
    if (selectedService?.id) params.set("serviceId", selectedService.id);
    setAutoAssigningStylist(true);
    try {
      const data = await businessRequest(`/api/stylists?${params}`);
      if (requestId !== autoStylistRequest.current) return;
      const available = data.stylists ?? [];
      if (!available.length) {
        setTime("");
        setStylistId("");
        setError("That time is no longer available. Please choose another time.");
        return;
      }
      setStylistId(available[0].id);
    } catch (cause) {
      if (requestId !== autoStylistRequest.current) return;
      setTime("");
      setError(
        cause instanceof Error
          ? cause.message
          : "We could not confirm an aesthetician for that time. Please try again.",
      );
    } finally {
      if (requestId === autoStylistRequest.current)
        setAutoAssigningStylist(false);
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 size={24} className="animate-spin text-gold" />
      </div>
    );
  }

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <CheckCircle size={48} className="mx-auto mb-4 text-success" />
          <h2 className="mb-2 font-serif text-3xl text-white">
            {bookingStatus === "confirmed"
              ? "Appointment confirmed"
              : "Booking received"}
          </h2>
          {bookingStatus !== "confirmed" && (
            <p className="mb-3 text-sm text-secondary">
              Your booking is pending an aesthetician assignment and schedule
              confirmation.
            </p>
          )}
          <p className="text-muted">Redirecting you to your appointments…</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-6 py-12 lg:px-10">
      <div className="mx-auto max-w-2xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1 className="mb-2 font-serif text-4xl text-white">
            Book an Appointment
          </h1>
          <p className="mb-8 text-[14px] text-secondary">
            Pick a service, choose a time, and we&apos;ll see you soon.
          </p>

          {lookId && !user && !authLoading && (
            <p className="business-panel">
              <a
                href={`/login?redirect=${encodeURIComponent(`/booking?look=${encodeURIComponent(lookId)}`)}`}
              >
                Sign in to view your selected look and finish booking.
              </a>
            </p>
          )}
          {lookLoading && <p role="status">Loading your selected look…</p>}
          {lookError && (
            <p role="alert" className="studio-alert">
              {lookError}{" "}
              <button
                type="button"
                className="portal-action-control portal-action-compact"
                onClick={() => setLookRevision((value) => value + 1)}
              >
                Retry loading look
              </button>
            </p>
          )}
          {look && (
            <section className="business-panel mb-6">
              <h2>Booking with {look.styleName}</h2>
              <LookInformation
                saved
                feature={featureFromType(look.styleType)}
                styleId={look.styleId}
                details={look.lookDetails}
              />
              <div className="relative mt-3 h-56">
                <Image
                  src={look.imageUrl}
                  alt={look.styleName}
                  fill
                  unoptimized
                  className="object-contain"
                />
              </div>
              <p>
                This preview will be available to your assigned aesthetician. Choose
                the salon service below.
              </p>
            </section>
          )}
          {promoId && <section className="business-panel mb-5" role="status">
            {appliedPromo ? <><p className="salon-eyebrow salon-eyebrow-gold">PROMOTION APPLIED · {promotionDiscountLabel(appliedPromo)}</p><h2>{appliedPromo.title}</h2><p>{appliedPromo.storewide ? 'Available on all active treatments.' : `Eligible treatments: ${appliedPromo.eligibleServices.map((service) => service.name).join(', ')}`}</p></> : <p>This promotion is no longer active. You can continue booking at the current service price.</p>}
          </section>}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 flex items-start gap-2 rounded-sm border border-error/30 bg-error/10 p-4 text-[13px] text-error"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}

          {catalogError && <p role="alert">{catalogError}</p>}
          <form onSubmit={handleSubmit} className="glass rounded-sm p-6">
            <h2 ref={stepHeading} tabIndex={-1} className="mb-5 font-serif text-2xl text-white">
              {step === 1 ? "Choose a treatment" : "Choose your appointment time"}
            </h2>
            <fieldset hidden={step !== 1} disabled={step !== 1} className="min-w-0">
              {/* Category */}
              <div className="mb-5">
                <label className="mb-2 block text-[11px] font-medium text-secondary">
                  Service Category
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {serviceGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={group.id === g.id}
                      disabled={!!appliedPromo && !appliedPromo.storewide && !catalog.some((service) => service.groupId === g.id && !!service.id && eligibleServiceIds?.has(service.id))}

                      onClick={() => {
                        autoStylistRequest.current += 1;
                        setAutoAssigningStylist(false);
                        setGroup(g);
                        setServiceName("");
                        setTime("");
                        setStylistId("");
                        setManualStylistPreference(false);
                        setError("");
                      }}
                      className={`rounded-sm border px-4 py-2.5 text-left text-[13px] transition-colors ${
                        group.id === g.id
                          ? "border-[#795480] bg-[#e4d7eb] font-semibold text-[#35113b] shadow-sm"
                          : "border-[#d8c7dc] bg-[#faf8f5] text-[#594c5d] hover:border-[#9a7da1] hover:bg-[#f1e8f3] disabled:cursor-not-allowed disabled:opacity-50"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Service */}
              <div className="mb-5">
                <label
                  htmlFor="service"
                  className="mb-2 block text-[11px] font-medium text-secondary"
                >
                  Service
                </label>
                <select
                  id="service"
                  value={serviceName}
                  onChange={(e) => {
                    autoStylistRequest.current += 1;
                    setAutoAssigningStylist(false);
                    setServiceName(e.target.value);
                    const selected = catalog.find(
                      (s) => s.groupId === group.id && s.name === e.target.value,
                    );
                    const category = serviceGroups.find(
                      (g) => g.id === selected?.groupId,
                    );
                    if (category) setGroup(category);
                    setTime("");
                    setStylistId("");
                    setManualStylistPreference(false);
                    setError("");
                  }}
                  required
                  className="w-full rounded-sm border border-purple-light/20 bg-surface/40 px-4 py-2.5 text-[13px] text-white focus:border-purple-light focus:outline-none"
                >
                  <option value="">Choose a service</option>
                  {serviceOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {serviceName && (
                <p className="mb-5 text-sm text-secondary">
                  {(() => { const service = catalog.find((s) => s.groupId === group.id && s.name === serviceName); const price = service && appliedPromo && promotionPrice(service.price, appliedPromo); return price ? <><s>{formatPromotionPeso(price.base)}</s> <strong>{formatPromotionPeso(price.final)}</strong> with {appliedPromo?.title}</> : service?.price; })()}
                </p>
              )}
              {stylistsError && <p role="alert" className="mb-3 text-sm text-error">{stylistsError} <button type="button" className="portal-action-control portal-action-compact" onClick={() => setStylistsRevision(n => n + 1)}>Retry aestheticians</button></p>}
              {/* Aesthetician selection */}
              <div className="mb-5">
                <label
                  htmlFor="stylist"
                  className="mb-2 block text-[11px] font-medium text-secondary"
                >
                  <User size={13} className="mr-1 inline" />
                  Preferred Aesthetician (required)
                </label>
                <select
                  id="stylist"
                  value={stylistId}
                  disabled={!serviceName || stylistsLoading}
                  onChange={(e) => {
                    autoStylistRequest.current += 1;
                    setAutoAssigningStylist(false);
                    setManualStylistPreference(!!e.target.value);
                    setStylistId(e.target.value);
                    setTime("");
                  }}
                  required
                  className="w-full rounded-sm border border-purple-light/20 bg-surface/40 px-4 py-2.5 text-[13px] text-white focus:border-purple-light focus:outline-none"
                >
                  <option value="">{stylistsLoading ? "Loading qualified aestheticians…" : stylists.length ? "Select an aesthetician" : "No available specialists for this service"}</option>
                  {stylistsLoading && (
                    <option disabled>Checking qualified aestheticians…</option>
                  )}
                  {!stylistsLoading && serviceName && stylists.length === 0 && (
                    <option disabled>
                      No qualified aestheticians available at this time
                    </option>
                  )}
                  {stylists.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.reviewCount ? `★ ${Number(s.rating).toFixed(1)} (${s.reviewCount} ${s.reviewCount === 1 ? 'review' : 'reviews'})` : 'New · No ratings yet'}
                    </option>
                  ))}
                </select>
                {stylistId && (() => {
                  const selected = stylists.find((item) => item.id === stylistId);
                  return selected ? <p className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-3 py-2 text-sm font-medium text-[#4B1D52]">
                    {selected.reviewCount ? <><span className="inline-flex gap-0.5" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={15} color="#9E7B3C" fill={n <= Math.round(Number(selected.rating)) ? '#9E7B3C' : 'none'} />)}</span><span>{Number(selected.rating).toFixed(1)} / 5 · {selected.reviewCount} {selected.reviewCount === 1 ? 'client review' : 'client reviews'}</span></> : 'New · No ratings yet'}
                  </p> : null;
                })()}
                <p className="mt-2 text-xs text-muted">
                  {stylists.length ? "Only available aestheticians who handle this service are listed. Appointment times are checked against their schedules." : "No active aesthetician with this specialty is currently available for bookings. Choose another service or contact the salon."}
                </p>
              </div>

            </fieldset>
            <fieldset hidden={step !== 2} disabled={step !== 2} className="min-w-0">
              <p className="mb-5 text-sm text-secondary">
                {serviceName}
                {stylistId && stylists.find((person) => person.id === stylistId) && (
                  <> · Aesthetician: {stylists.find((person) => person.id === stylistId)?.name}</>
                )}
              </p>

              {/* Date */}
              <div className="mb-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="date"
                    className="mb-2 block text-[11px] font-medium text-secondary"
                  >
                    <Calendar size={13} className="mr-1 inline" />
                    Date (Philippine time)
                  </label>
                  <input
                    id="date"
                    type="date"
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setTime("");
                      autoStylistRequest.current += 1;
                      setAutoAssigningStylist(false);
                    }}
                    min={salonDay()}
                    required
                    className="w-full rounded-sm border border-purple-light/20 bg-surface/40 px-4 py-2.5 text-[13px] text-white focus:border-purple-light focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="time"
                    className="mb-2 block text-[11px] font-medium text-secondary"
                  >
                    <Clock size={13} className="mr-1 inline" />
                    Time
                  </label>
                  <select
                    id="time"
                    aria-label="Time"
                    value={time}
                    onChange={(event) => void chooseAppointmentTime(event.target.value)}
                    required
                    disabled={
                      !date ||
                      !serviceName ||
                      slotsLoading ||
                      autoAssigningStylist ||
                      !!slotsError
                    }
                    className="w-full rounded-sm border border-purple-light/20 bg-surface/40 px-4 py-2.5 text-[13px] text-white disabled:opacity-50"
                  >
                    <option value="">
                      {slotsLoading
                        ? "Checking available times…"
                        : "Choose an available time"}
                    </option>
                    {slots.map((slot) => (
                      <option
                        key={slot.time}
                        value={slot.time}
                        disabled={!slot.available}
                      >
                        {new Date(
                          salonDateTime(date, slot.time),
                        ).toLocaleTimeString("en-PH", {
                          hour: "numeric",
                          minute: "2-digit",
                          timeZone: "Asia/Manila",
                        })}
                        {slot.available ? "" : " · Unavailable"}
                      </option>
                    ))}
                  </select>
                  <div
                    className="mt-3 flex flex-wrap gap-2"
                    role="group"
                    aria-label="Available appointment times"
                  >
                    {slots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available || slotsLoading || autoAssigningStylist}
                        aria-pressed={time === slot.time}
                        onClick={() => void chooseAppointmentTime(slot.time)}
                        className={
                          time === slot.time
                            ? "rounded border border-gold bg-gold px-3 py-2 text-card"
                            : "rounded border border-purple-light/30 px-3 py-2 text-white disabled:opacity-30"
                        }
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                  {slotsLoading && <p role="status">Checking available times…</p>}
                  <p className="mt-2 text-xs text-muted">
                    Every appointment reserves 1 hour and 30 minutes. {manualStylist
                      ? "Times shown match your selected aesthetician."
                      : "Times show availability across qualified aestheticians; we assign one who is free for the selected time."}
                  </p>
                  {autoAssigningStylist && (
                    <p role="status" className="mt-2 text-xs text-muted">
                      Confirming an available aesthetician…
                    </p>
                  )}
                  {slotsError && (
                    <p role="alert" className="mt-2 text-xs text-error">
                      {slotsError}{" "}
                      <button
                        type="button"
                        className="portal-action-control portal-action-compact"
                        onClick={() => setSlotRevision((value) => value + 1)}
                      >
                        Retry available times
                      </button>
                    </p>
                  )}
                  {date &&
                    serviceName &&
                    !slotsLoading &&
                    !slotsError &&
                    !slots.some((slot) => slot.available) && (
                      <p role="status" className="mt-2 text-xs text-warning">
                        No available times for this date and service. Choose
                        another date or service.
                      </p>
                    )}
                </div>
              </div>

              {/* Notes */}
              <div className="mb-6">
                <label
                  htmlFor="notes"
                  className="mb-2 block text-[11px] font-medium text-secondary"
                >
                  Special Requests (optional)
                </label>
                <textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  className="w-full rounded-sm border border-purple-light/20 bg-surface/40 px-4 py-2.5 text-[13px] text-white placeholder-muted focus:border-purple-light focus:outline-none"
                  placeholder="Allergies, preferences, or anything we should know…"
                />
              </div>

            </fieldset>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {step === 2 && (
                <button type="button" className="salon-booking-back" disabled={loading || autoAssigningStylist} onClick={() => moveToStep(1)}>← Back</button>
              )}
              <button
                type="submit"
                disabled={step === 1 ? !serviceName || !stylistId || stylistsLoading :
                  loading ||
                  slotsLoading ||
                  autoAssigningStylist ||
                  (!!user &&
                    (lookLoading || (!!lookId && (!look || !!lookError))))
                }
                className="flex min-h-11 flex-1 items-center justify-center gap-2 bg-gold px-6 py-3 text-[11px] font-semibold uppercase tracking-[2px] text-card transition-all hover:bg-gold-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {step === 1 ? "Continue to appointment time" : loading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Booking…
                  </>
                ) : (
                  "Confirm Booking"
                )}
              </button>

            </div>

            {step === 2 && !user && (
              <p className="mt-4 text-center text-[12px] text-muted">
                You&apos;ll be asked to sign in before confirming.
              </p>
            )}
          </form>
        </motion.div>
      </div>
    </div>
  );
}

function selectedServiceLabel(name: string) {
  const item = allServices.find((s) => s.name === name);
  if (!item) return "";
  return parsePrice(item.price) === null
    ? "Price to be confirmed by the salon."
    : item.price.startsWith("Mula")
      ? `Starting price: ${item.price}. Final amount is confirmed by the salon.`
      : `Catalog price: ${item.price}`;
}
