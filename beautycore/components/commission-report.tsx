"use client";
import { useEffect, useRef, useState } from "react";
import { businessRequest } from "@/lib/business/client";
import { salonDay } from "@/lib/business/dates";
import { revenueWindow } from "@/lib/business/revenue-periods";
import { Skeleton } from "@/components/ui";
import {
  downloadReportPdf,
  downloadXlsx,
  printReport,
  type ReportCell,
  type ReportTable,
} from "@/lib/business/report-files";

const formatPeso = (value: number) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

type Props = {
  scope: "admin" | "stylist";
  financial?: boolean;
  compact?: boolean;
};
const periods = {
  day: "Daily",
  week: "Weekly",
  month: "Monthly",
  custom: "Custom range",
} as const;
function date(value: string | null | undefined) {
  return value
    ? new Intl.DateTimeFormat("en-PH", {
        timeZone: "Asia/Manila",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "Not recorded";
}
function displayDay(value: string) {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
  }).format(new Date(`${value}T12:00:00+08:00`));
}
const metricNames: Record<string, string> = {
  completedServices: "Completed services",
  totalSales: "Total completed service sales",
  grossServiceSales: "Sales before recorded discounts",
  discounts: "Recorded discounts",
  outstandingBalance: "Outstanding on completed services",
  unpricedServices: "Services awaiting final price",
  unpaidServices: "Unpaid / partially paid services",
  eligibleServiceSales: "Commissionable service sales",
  commissions: "Staff commissions (30%)",
  companyServiceShare: "Company service share (70%)",
  collectedPayments: "Payment receipts in period",
};
const counts = new Set([
  "completedServices",
  "unpricedServices",
  "unpaidServices",
]);
const serviceCategories = [
  "hair",
  "nail",
  "makeup",
  "treatment",
  "aesthetic",
  "massage",
];
export function CommissionReport({
  scope,
  financial = false,
  compact = false,
}: Props) {
  const today = salonDay();
  const [period, setPeriod] = useState<keyof typeof periods>(
      scope === "stylist" ? "month" : "day",
    ),
    [reference, setReference] = useState(today),
    [customFrom, setCustomFrom] = useState(today),
    [customTo, setCustomTo] = useState(today);
  const [stylist, setStylist] = useState(""),
    [serviceType, setServiceType] = useState(""),
    [paymentStatus, setPaymentStatus] = useState("");
  const [applied, setApplied] = useState(() => ({
    from: scope === "stylist" ? revenueWindow("month", today).from : today,
    to: today,
    stylistId: "",
    serviceType: "",
    paymentStatus: "",
  }));
  const [report, setReport] = useState<any>(null),
    [roster, setRoster] = useState<any[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [revision, setRevision] = useState(0),
    [exporting, setExporting] = useState(false);
  const reportFilterKey = `${scope}:${JSON.stringify(applied)}`;
  const previousReportFilter = useRef("");
  const [selectedTransaction, setSelectedTransaction] = useState<any>(null);
  const [pricing, setPricing] = useState<any>(null),
    [original, setOriginal] = useState(""),
    [discount, setDiscount] = useState(""),
    [reason, setReason] = useState(""),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    if (previousReportFilter.current !== reportFilterKey) {
      previousReportFilter.current = reportFilterKey;
      setLoading(true);
      setReport(null);
    }
    setError("");
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(applied)) if (v) p.set(k, v);
    businessRequest(
      `${scope === "admin" ? "/api/admin/commissions" : "/api/stylist/earnings"}?${p}`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setReport(data);
          if (!applied.stylistId) setRoster(data.stylistOptions ?? []);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [applied, reportFilterKey, revision, scope]);
  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("business-updated", refresh);
    window.addEventListener("appointments-updated", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 5000);
    return () => {
      window.removeEventListener("business-updated", refresh);
      window.removeEventListener("appointments-updated", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      clearInterval(timer);
    };
  }, []);
  const title =
    scope === "stylist"
      ? "My earnings report"
      : financial
        ? "Daily financial and sales report"
        : "Aesthetician commission report";
  let selectedCoverage = "";
  try {
    const range =
      period === "custom"
        ? { from: customFrom, to: customTo }
        : revenueWindow(period, reference);
    selectedCoverage =
      range.from && range.to && range.from <= range.to
        ? `${range.from} — ${range.to}`
        : "";
  } catch {
    selectedCoverage = "";
  }
  function generate() {
    try {
      const range =
        period === "custom"
          ? { from: customFrom, to: customTo }
          : revenueWindow(period, reference);
      if (!range.from || !range.to)
        throw Error("Choose both a start date and an end date.");
      if (range.from > range.to)
        throw Error("End date must follow the start date.");
      setApplied({
        from: range.from,
        to: range.to,
        stylistId: scope === "admin" ? stylist : "",
        serviceType,
        paymentStatus: financial || scope === "stylist" ? paymentStatus : "",
      });
      setRevision((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Choose a valid date range.");
    }
  }
  function resetStylistFilters() {
    const currentDay = salonDay();
    setPeriod("month");
    setReference(currentDay);
    setCustomFrom(currentDay);
    setCustomTo(currentDay);
    setServiceType("");
    setPaymentStatus("");
    setApplied({
      from: revenueWindow("month", currentDay).from,
      to: currentDay,
      stylistId: "",
      serviceType: "",
      paymentStatus: "",
    });
    setError("");
    setLoading(true);
    setReport(null);
    setRevision((value) => value + 1);
  }
  const s = report?.summary;
  const keys = financial
    ? Object.keys(metricNames)
    : scope === "stylist"
      ? ["completedServices", "eligibleServiceSales", "commissions"]
      : [
          "completedServices",
          "eligibleServiceSales",
          "commissions",
          "companyServiceShare",
        ];
  const earnings: ReportTable = {
    title: "Eligible service transactions",
    columns: [
      "Appointment ID",
      "Service completed",
      "Commission earned",
      "Stylist",
      "Client",
      "Service",
      "Sales (₱)",
      "Commission (₱)",
      ...(scope === "admin" ? ["Company share (₱)"] : []),
    ],
    rows: (report?.transactions ?? []).map((r: any) => [
      r.appointmentId,
      r.serviceDate ? new Date(r.serviceDate) : null,
      new Date(r.earnedAt),
      r.stylistName,
      r.clientName,
      r.serviceName,
      Number(r.eligibleAmount),
      Number(r.commissionAmount),
      ...(scope === "admin" ? [Number(r.companyShare)] : []),
    ]),
  };
  const staff: ReportTable = {
    title: "Totals for each stylist",
    columns: [
      "Stylist",
      "Completed services",
      "Completed sales (₱)",
      "Commissionable sales (₱)",
      "Commission (₱)",
      "Company share (₱)",
    ],
    rows: (report?.staff ?? []).map((r: any) => [
      r.stylistName,
      Number(r.completedServices),
      Number(r.totalSales),
      Number(r.eligibleServiceSales),
      Number(r.commissions),
      Number(r.companyServiceShare),
    ]),
  };
  const daily: ReportTable = {
    title: "Daily totals",
    columns: [
      "Date",
      "Completed services",
      "Completed sales (₱)",
      "Earned commission · 30% (₱)",
      ...(scope === "admin" ? ["Company share (₱)", "Receipts (₱)"] : []),
    ],
    rows: (report?.daily ?? []).map((r: any) => [
      r.date,
      Number(r.completedServices),
      Number(r.totalSales),
      Number(r.commissions),
      ...(scope === "admin"
        ? [Number(r.companyServiceShare), Number(r.collectedPayments)]
        : []),
    ]),
  };
  const sales: ReportTable = {
    title: "Completed service sales",
    columns: [
      "Appointment ID",
      "Completed",
      "Client",
      "Stylist",
      "Service",
      "Original (₱)",
      "Discount (₱)",
      "Final (₱)",
      "Paid to date (₱)",
      "Outstanding (₱)",
      "Payment status",
    ],
    rows: (report?.sales ?? []).map((r: any) => [
      r.appointmentId,
      r.serviceDate ? new Date(r.serviceDate) : null,
      r.clientName,
      r.stylistName,
      r.serviceName,
      r.originalAmount === null ? null : Number(r.originalAmount),
      Number(r.discountAmount),
      r.finalAmount === null ? null : Number(r.finalAmount),
      Number(r.paidAmount),
      r.outstandingAmount === null ? null : Number(r.outstandingAmount),
      r.paymentStatus,
    ]),
  };
  const receipts: ReportTable = {
    title: "Actual payment receipts",
    columns: [
      "Receipt ID",
      "Received",
      "Appointment ID",
      "Client",
      "Stylist",
      "Service",
      "Method",
      "Reference",
      "Amount (₱)",
      "Recorded by",
    ],
    rows: (report?.payments ?? []).map((r: any) => [
      r.id,
      new Date(r.receivedAt),
      r.appointmentId,
      r.clientName,
      r.stylistName,
      r.serviceName,
      r.method,
      r.reference,
      Number(r.amount),
      r.recordedBy,
    ]),
  };
  const tables = [
    ...(scope === "admin" ? [staff] : []),
    daily,
    ...(financial ? [sales, receipts] : []),
    earnings,
  ];
  const selectedStaff =
    roster.find((r) => r.id === applied.stylistId)?.name ?? "All stylists";
  const selectedStylist = roster.find((r) => r.id === stylist);
  const categoryOptions = stylist
    ? (selectedStylist?.specialties ?? []).filter((value: string) =>
        serviceCategories.includes(value),
      )
    : serviceCategories;
  const showSelectedServiceHistory =
    scope === "stylist" || (scope === "admin" && !!applied.stylistId);
  const metadata = [
    `Date coverage: ${applied.from} through ${applied.to}`,
    `Stylist: ${scope === "admin" ? selectedStaff : "My account"} · Category: ${applied.serviceType || "All"} · Payment: ${applied.paymentStatus || "All"}`,
    `Generated: ${date(report?.generatedAt)}`,
    report?.dateBasis ?? "",
    report?.dailyBasis ?? "",
    ...(scope === "admin" ? [report?.amountBasis ?? ""] : []),
  ];
  const summaryRows: ReportCell[][] = keys.map((key) => [
    scope === "stylist" && key === "commissions"
      ? "My commission (30%)"
      : metricNames[key],
    Number(s?.[key] ?? 0),
  ]);
  const metricCards = (rows: ReportCell[][]) =>
    rows.map(([label, value]) => (
      <div
        key={String(label)}
        className="report-metric-card rounded border border-purple-light/15 p-3"
      >
        <p className="text-xs text-muted">{String(label)}</p>
        <p className="mt-1 text-lg text-white">
          {counts.has(
            Object.keys(metricNames).find((k) => metricNames[k] === label) ??
              "",
          )
            ? String(value)
            : formatPeso(Number(value))}
        </p>
      </div>
    ));
  async function pdf() {
    if (!report) return;
    setExporting(true);
    setError("");
    try {
      await downloadReportPdf(
        `beautycore-${financial ? "finance" : scope + "-earnings"}-${applied.from}.pdf`,
        { title, metadata, summary: summaryRows, tables },
      );
    } catch {
      setError("The PDF could not be created. Please try again.");
    } finally {
      setExporting(false);
    }
  }
  function excel() {
    if (!report) return;
    downloadXlsx(
      `beautycore-${financial ? "finance" : scope + "-earnings"}-${applied.from}.xlsx`,
      [
        {
          name: "Summary",
          rows: [
            ["BeautyCore", title],
            ...metadata.map((line) => [line]),
            [],
            ["Metric", "Amount / count"],
            ...summaryRows,
          ],
        },
        ...tables.map((t) => ({
          name: t.title.slice(0, 31),
          rows: [t.columns, ...t.rows],
        })),
      ],
    );
  }
  async function savePricing(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await businessRequest("/api/admin/appointment-pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: pricing.appointmentId,
          originalAmount: Number(original),
          discountAmount: Number(discount),
          reason,
        }),
      });
      setPricing(null);
      setRevision((n) => n + 1);
      window.dispatchEvent(new Event("business-updated"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save pricing.");
    } finally {
      setSaving(false);
    }
  }
  if (compact)
    return (
      <section className="portal-panel mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-xl">Daily business totals</h2>
          <a className="portal-action-control" href="/admin/finance">
            Detailed financial report
          </a>
        </div>
        <p className="portal-help">
          {today} · Company share is before business expenses.
        </p>
        {loading ? (
          <Skeleton className="h-28 w-full" />
        ) : error ? (
          <p role="alert">{error}</p>
        ) : (
          s && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                "totalSales",
                "collectedPayments",
                "commissions",
                "companyServiceShare",
                "outstandingBalance",
              ].map((key) => (
                <div key={key}>
                  <p className="text-xs text-muted">{metricNames[key]}</p>
                  <strong className="text-lg text-gold">
                    {formatPeso(s[key])}
                  </strong>
                </div>
              ))}
            </div>
          )
        )}
      </section>
    );
  return (
    <section
      className={`portal-panel space-y-5 p-5 admin-ui-report ${scope === "stylist" ? "stylist-earnings-report" : ""}`}
      aria-label={title}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 admin-ui-report-header">
        <div>
          <p className="portal-eyebrow">
            {scope === "stylist" ? "Commission report" : "Daily view"}
          </p>
          <h2 className="font-serif text-2xl">
            {scope === "stylist" ? "Earnings overview" : title}
          </h2>
          <p className="portal-help">
            {scope === "stylist"
              ? "Your commission is 30% of each completed service's final amount."
              : "Aesthetician earnings are 30% of each completed service's final amount, counted on the completion date regardless of payment status."}
          </p>
        </div>
        <div
          className="flex flex-wrap gap-2 admin-ui-actions"
          role="group"
          aria-label="Export this report"
        >
          <button
            type="button"
            className="studio-secondary-button"
            disabled={loading || !report || exporting}
            onClick={pdf}
          >
            {exporting ? "Creating PDF…" : "Download PDF"}
          </button>
          <button
            type="button"
            className="studio-secondary-button"
            disabled={loading || !report}
            onClick={excel}
          >
            Export Excel (.xlsx)
          </button>
          <button
            type="button"
            className="studio-secondary-button"
            disabled={loading || !report}
            onClick={() =>
              printReport({ title, metadata, summary: summaryRows, tables })
            }
          >
            Print report
          </button>
        </div>
      </div>
      <div
        className="flex flex-wrap items-end gap-3 admin-ui-filters"
        role="group"
        aria-label="Report filters"
      >
        {scope === "stylist" && (
          <div className="earnings-filter-heading">
            <strong>Filter your report</strong>
            <span>Choose a period, service category, or payment status.</span>
          </div>
        )}
        <label>
          Report period
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as keyof typeof periods)}
          >
            {Object.entries(periods).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {period === "custom" ? (
          <>
            <label>
              From
              <input
                type="date"
                required
                value={customFrom}
                max={customTo}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
            </label>
            <label>
              To
              <input
                type="date"
                required
                value={customTo}
                min={customFrom}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </label>
          </>
        ) : (
          <label>
            Reference date
            <input
              type="date"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
        )}
        {scope === "admin" && (
          <label>
            Stylist
            <select
              value={stylist}
              onChange={(e) => {
                const nextStylist = e.target.value;
                const specialties =
                  roster.find((r) => r.id === nextStylist)?.specialties ?? [];
                setStylist(nextStylist);
                if (
                  !specialties.includes(serviceType) ||
                  specialties.length === 1
                )
                  setServiceType(
                    specialties.length === 1 ? specialties[0] : "",
                  );
              }}
            >
              <option value="">All stylists</option>
              {roster.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.isActive ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Service category
          <select
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
          >
            <option value="">All categories</option>
            {categoryOptions.map((v: string) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {(financial || scope === "stylist") && (
          <label>
            Payment status
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {["Paid", "Partially paid", "Unpaid", "Unpriced"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        )}
        {scope === "stylist" ? (
          <div className="earnings-filter-actions">
            <button type="button" onClick={generate}>
              Apply filters
            </button>
            <button type="button" onClick={resetStylistFilters}>
              Reset filters
            </button>
          </div>
        ) : (
          <button
            className="studio-primary-button"
            type="button"
            onClick={generate}
          >
            Generate report
          </button>
        )}
        <p
          className="portal-help basis-full admin-ui-date-coverage"
          aria-live="polite"
        >
          {scope === "stylist" ? (
            <>
              Selected period: {selectedCoverage || "Choose a valid date range"}
              . Apply filters to update the report.
            </>
          ) : (
            <>
              Selected date coverage:{" "}
              {selectedCoverage || "Choose a valid date range"}. Both end dates
              are included. Generate the report to refresh the service history
              and totals.
            </>
          )}
        </p>
      </div>
      {error && (
        <p role="alert" className="portal-alert">
          {error}{" "}
          <button type="button" onClick={() => setRevision((n) => n + 1)}>
            Retry
          </button>
        </p>
      )}
      {loading ? (
        <Skeleton className="h-36 w-full" />
      ) : (
        report && (
          <>
            {scope === "stylist" ? (
              <div
                className="earnings-current-report"
                role="group"
                aria-label="Current report filters"
              >
                <div className="earnings-current-period">
                  <span>Current report</span>
                  <strong>
                    {displayDay(applied.from)} – {displayDay(applied.to)}
                  </strong>
                </div>
                <span>Category: {applied.serviceType || "All"}</span>
                <span>Payment: {applied.paymentStatus || "All"}</span>
                <span>Updated {date(report.generatedAt)}</span>
              </div>
            ) : (
              <p className="text-xs text-muted">{metadata.join(" · ")}</p>
            )}
            {report.undatedLegacyServices > 0 && (
              <p role="status" className="text-sm text-warning">
                {report.undatedLegacyServices} older completed service(s) have
                no recorded completion date and cannot be assigned to this
                reporting period.
              </p>
            )}
            {financial ? (
              <>
                <div className="admin-ui-finance-summary">
                  <section>
                    <h3 className="font-serif text-lg">
                      Service sales and earnings
                    </h3>
                    <div
                      className="admin-ui-metrics admin-ui-sales-metrics"
                      role="group"
                      aria-label="Service sales and earnings"
                    >
                      {metricCards(
                        [
                          "totalSales",
                          "commissions",
                          "companyServiceShare",
                        ].map((key) =>
                          summaryRows.find(
                            (row) => row[0] === metricNames[key],
                          )!,
                        ),
                      )}
                    </div>
                  </section>
                  <section>
                    <h3 className="font-serif text-lg">
                      Receipts and balances
                    </h3>
                    <div
                      className="admin-ui-metrics admin-ui-cash-metrics"
                      role="group"
                      aria-label="Receipts and balances"
                    >
                      {metricCards(
                        ["collectedPayments", "outstandingBalance"].map((key) =>
                          summaryRows.find(
                            (row) => row[0] === metricNames[key],
                          )!,
                        ),
                      )}
                    </div>
                  </section>
                </div>
                <details className="admin-ui-disclosure">
                  <summary>Additional totals and service counts</summary>
                  <div
                    className="admin-ui-metrics"
                    role="group"
                    aria-label="Additional totals"
                  >
                    {metricCards(
                      summaryRows.filter(
                        (row) =>
                          ![
                            "totalSales",
                            "commissions",
                            "companyServiceShare",
                            "collectedPayments",
                            "outstandingBalance",
                          ].some((key) => metricNames[key] === row[0]),
                      ),
                    )}
                  </div>
                </details>
              </>
            ) : (
              <div
                className="grid grid-cols-2 gap-3 lg:grid-cols-4 admin-ui-metrics"
                role="group"
                aria-label="Report summary"
              >
                {metricCards(summaryRows)}
              </div>
            )}
            {scope === "stylist" ? (
              <details className="earnings-method">
                <summary>How earnings are calculated</summary>
                <p>{report.dateBasis}</p>
                <p>{report.dailyBasis}</p>
              </details>
            ) : (
              <p className="portal-help">Report preview · {report.dateBasis}</p>
            )}
            {showSelectedServiceHistory && (
              <section
                className="earnings-history-panel"
                aria-labelledby="earnings-history-title"
              >
                <div className="earnings-history-heading">
                  <div>
                    <p className="portal-eyebrow">Completed work</p>
                    <h3 id="earnings-history-title">
                      {scope === "stylist"
                        ? "Earnings by service"
                        : `Service and earnings history · ${selectedStaff}`}
                    </h3>
                    <p>
                      {scope === "stylist"
                        ? "Select a service to see its full earnings details."
                        : "Choose a service to review its date, client, sales, and commission details. This list follows the selected date, aesthetician, category, and payment filters."}
                    </p>
                  </div>
                  <span className="portal-pill">
                    {report.sales?.length ?? 0} services
                  </span>
                </div>
                {report.sales?.length ? (
                  <div className="earnings-history-list">
                    {report.sales.map((r: any) => {
                      return (
                        <button
                          type="button"
                          key={r.appointmentId}
                          onClick={() => setSelectedTransaction(r)}
                          className="earnings-history-row"
                        >
                          <span className="earnings-history-date">
                            {date(r.serviceDate)}
                          </span>
                          <span className="earnings-history-service">
                            <strong>{r.serviceName}</strong>
                            <small>
                              {r.clientName}
                              {scope === "admin" && ` · ${r.stylistName}`}
                              {` · ${r.paymentStatus}`}
                              {scope === "admin" &&
                                (r.hasCommission
                                  ? ` · Commission earned ${date(r.earnedAt)}`
                                  : " · Commission awaiting a final price or assignment")}
                            </small>
                          </span>
                          <span className="earnings-history-amount">
                            <strong>
                              {scope === "stylist"
                                ? r.hasCommission
                                  ? formatPeso(r.commissionAmount)
                                  : "Commission pending"
                                : r.finalAmount === null
                                  ? "Price unconfirmed"
                                  : formatPeso(r.finalAmount)}
                            </strong>
                            <small>
                              {scope === "stylist"
                                ? r.finalAmount === null
                                  ? "Final price unconfirmed"
                                  : `Service total ${formatPeso(r.finalAmount)}`
                                : r.hasCommission
                                  ? `Commission ${formatPeso(r.commissionAmount)}`
                                  : `Paid ${formatPeso(r.paidAmount)} · Due ${formatPeso(r.outstandingAmount)}`}
                            </small>
                          </span>
                          <span aria-hidden="true" className="text-gold">
                            View details ↗
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="portal-empty">
                    No completed services match this period and these filters.
                  </p>
                )}
              </section>
            )}
            {tables
              .filter(
                (table) =>
                  !(
                    showSelectedServiceHistory &&
                    table.title === "Eligible service transactions"
                  ),
              )
              .map((table) => (
                <ReportPreview
                  key={table.title}
                  table={table}
                  note={table === daily ? report.dailyBasis : undefined}
                />
              ))}
            {financial && (
              <details className="admin-ui-disclosure">
                <summary>
                  <h3 className="font-serif text-lg">
                    Record a price or discount
                  </h3>
                </summary>
                <div className="space-y-4">
                  <p className="portal-help">
                    Select a completed service. Its final amount cannot be below
                    payments already received.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {report.sales.map((r: any) => (
                      <button
                        className="studio-secondary-button"
                        key={r.appointmentId}
                        onClick={() => {
                          setPricing(r);
                          setOriginal(String(r.originalAmount ?? ""));
                          setDiscount(String(r.discountAmount ?? 0));
                          setReason("");
                        }}
                      >
                        {r.clientName} · {r.serviceName} ·{" "}
                        {r.appointmentId.slice(0, 8)}
                      </button>
                    ))}
                  </div>
                  {pricing && (
                    <form
                      className="rounded border border-purple-light/25 p-4"
                      onSubmit={savePricing}
                    >
                      <p>
                        {pricing.clientName} · {pricing.serviceName}
                      </p>
                      <fieldset
                        disabled={saving}
                        className="flex flex-wrap items-end gap-3 admin-ui-filters"
                      >
                        <label>
                          Original price (PHP)
                          <input
                            type="number"
                            min="0"
                            max="100000000"
                            step="1"
                            required
                            value={original}
                            onChange={(e) => setOriginal(e.target.value)}
                          />
                        </label>
                        <label>
                          Discount (PHP)
                          <input
                            type="number"
                            min="0"
                            max={original || "0"}
                            step="1"
                            required
                            value={discount}
                            onChange={(e) => setDiscount(e.target.value)}
                          />
                        </label>
                        <label>
                          Reason
                          <input
                            required
                            maxLength={1000}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                          />
                        </label>
                        <p>
                          Final:{" "}
                          {formatPeso(Number(original) - Number(discount))}
                        </p>
                        <button type="submit" className="studio-primary-button">
                          Save pricing
                        </button>
                        <button
                          type="button"
                          className="studio-secondary-button"
                          onClick={() => setPricing(null)}
                        >
                          Cancel
                        </button>
                      </fieldset>
                    </form>
                  )}
                </div>
              </details>
            )}
          </>
        )
      )}
      {selectedTransaction && (
        <EarningDetailDialog
          transaction={selectedTransaction}
          onClose={() => setSelectedTransaction(null)}
        />
      )}
    </section>
  );
}
function EarningDetailDialog({
  transaction: r,
  onClose,
}: {
  transaction: any;
  onClose: () => void;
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
      className="earning-detail-dialog"
      aria-labelledby="earning-detail-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <div className="appointment-detail-head">
        <div>
          <p className="portal-eyebrow">Service history</p>
          <h2 id="earning-detail-title">{r.serviceName}</h2>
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
        <p className="portal-help">
          Completed service, payment, and commission details
        </p>
        <dl className="earning-detail-grid">
          <div>
            <dt>Service date</dt>
            <dd>{date(r.serviceDate)}</dd>
          </div>
          <div>
            <dt>Client</dt>
            <dd>{r.clientName || "Not recorded"}</dd>
          </div>
          <div>
            <dt>Aesthetician</dt>
            <dd>{r.stylistName || "Unassigned"}</dd>
          </div>
          <div>
            <dt>Service category</dt>
            <dd>{r.serviceType || "Not recorded"}</dd>
          </div>
          <div>
            <dt>Service total</dt>
            <dd>
              {r.finalAmount === null
                ? "Price unconfirmed"
                : formatPeso(r.finalAmount)}
            </dd>
          </div>
          <div>
            <dt>Payment status</dt>
            <dd>{r.paymentStatus}</dd>
          </div>
          <div>
            <dt>Paid to date</dt>
            <dd>{formatPeso(r.paidAmount)}</dd>
          </div>
          <div>
            <dt>Outstanding balance</dt>
            <dd>
              {r.outstandingAmount === null
                ? "Not priced"
                : formatPeso(r.outstandingAmount)}
            </dd>
          </div>
          {Number(r.discountAmount) > 0 && (
            <div>
              <dt>Recorded discount</dt>
              <dd>{formatPeso(r.discountAmount)}</dd>
            </div>
          )}
          {r.hasCommission && (
            <>
              <div>
                <dt>Commission earned</dt>
                <dd>{date(r.earnedAt)}</dd>
              </div>
              <div>
                <dt>Commissionable service amount</dt>
                <dd>{formatPeso(r.eligibleAmount)}</dd>
              </div>
              <div>
                <dt>
                  {r.stylistName
                    ? `${r.stylistName}'s commission · 30%`
                    : "Your commission · 30%"}
                </dt>
                <dd className="text-gold">{formatPeso(r.commissionAmount)}</dd>
              </div>
            </>
          )}
        </dl>
        <p className="portal-help">
          The assigned aesthetician earns 30% of this service's final amount
          after discounts when it is completed. Payment status is tracked
          separately.
        </p>
        <p className="portal-help">Appointment reference: {r.appointmentId}</p>
      </div>
      <div className="appointment-detail-actions">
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
function ReportPreview({ table, note }: { table: ReportTable; note?: string }) {
  return (
    <section className="space-y-2 admin-ui-report-table">
      <h3 className="font-serif text-lg">{table.title}</h3>
      {note && <p className="portal-help">{note}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              {table.columns.map((label, i) => (
                <th
                  key={i}
                  scope="col"
                  data-numeric={/₱|Completed services/.test(label)}
                  className="whitespace-nowrap p-2"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, i) => (
              <tr key={i} className="border-t border-purple-light/15">
                {row.map((cell, j) => (
                  <td
                    key={j}
                    data-numeric={/₱|Completed services/.test(table.columns[j])}
                    className="p-2"
                  >
                    {cell == null
                      ? "Not recorded"
                      : cell instanceof Date
                        ? date(cell.toISOString())
                        : typeof cell === "number" &&
                            table.columns[j].includes("₱")
                          ? formatPeso(cell)
                          : cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!table.rows.length && (
        <p role="status" className="portal-empty">
          No records for this period and these filters.
        </p>
      )}
    </section>
  );
}
