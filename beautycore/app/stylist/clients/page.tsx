"use client";
import { useAppliedFilters, FilterActions } from "@/components/applied-filters";
import { WorkspaceDetailDialog } from "@/components/workspace-detail-dialog";
import { PortalWorkspace, PortalMetrics } from "@/components/portal-workspace";
import { businessRequest } from "@/lib/business/client";

import { useState, useEffect, useMemo } from "react";
import {
  Search,
  Users,
  Mail,
  Repeat,
  CheckCircle2,
  Wallet,
  ArrowUpRight,
} from "lucide-react";
import {
  PageHeader,
  StatusBadge,
  formatTime,
  EmptyState,
  Skeleton,
  formatDate,
  formatPeso,
} from "@/components/ui";
import type { AppointmentStatus } from "@/db/schema";

interface Row {
  id: string;
  serviceName: string;
  appointmentDate: string;
  status: AppointmentStatus;
  totalPrice: number | null;
  client: { id: string; name: string; email: string } | null;
}

interface ClientSummary {
  id: string;
  name: string;
  email: string;
  visits: number;
  lastVisit: string;
  totalSpent: number;
  services: string[];
}

/**
 * Stylists see clients derived from their own appointments, not the full
 * directory — they should only know about people they actually serve.
 */
export default function StylistClientsPage() {
  const searchFilters = useAppliedFilters({query: "", sort: "recent"});

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = searchFilters.field("query");
  const [sort, setSort] = searchFilters.field("sort");

  useEffect(() => {
    businessRequest("/api/appointments")
      .then((d) => setRows(d.appointments ?? []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const clients = useMemo(() => {
    const map = new Map<string, ClientSummary>();

    for (const r of rows) {
      if (!r.client) continue;
      const existing = map.get(r.client.id);

      if (existing) {
        existing.visits += 1;
        if (r.status === "completed") existing.totalSpent += r.totalPrice ?? 0;
        if (new Date(r.appointmentDate) > new Date(existing.lastVisit)) {
          existing.lastVisit = r.appointmentDate;
        }
        if (!existing.services.includes(r.serviceName)) {
          existing.services.push(r.serviceName);
        }
      } else {
        map.set(r.client.id, {
          id: r.client.id,
          name: r.client.name,
          email: r.client.email,
          visits: 1,
          lastVisit: r.appointmentDate,
          totalSpent: r.status === "completed" ? (r.totalPrice ?? 0) : 0,
          services: [r.serviceName],
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.lastVisit).getTime() - new Date(a.lastVisit).getTime(),
    );
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q),
      )
      .sort((a, b) =>
        sort === "name"
          ? a.name.localeCompare(b.name)
          : sort === "visits"
            ? b.visits - a.visits
            : Date.parse(b.lastVisit) - Date.parse(a.lastVisit),
      );
  }, [clients, query, sort]);

  const selectedClient = clients.find((client) => client.id === selectedId);
  const clientVisits = rows
    .filter((row) => row.client?.id === selectedId)
    .sort(
      (a, b) => Date.parse(b.appointmentDate) - Date.parse(a.appointmentDate),
    );

  const initials = (name: string) =>
    name
      .split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

  return (
    <PortalWorkspace>
      <PageHeader
        title="My Clients"
        subtitle="People connected to your assigned appointments."
      />
      {error && (
        <p role="alert" className="portal-alert">
          {error}
        </p>
      )}
      <PortalMetrics
        items={[
          {
            label: "Your clients",
            value: loading ? "—" : clients.length,
            icon: Users,
            note: "Assigned bookings only",
          },
          {
            label: "Returning clients",
            value: loading ? "—" : clients.filter((c) => c.visits > 1).length,
            icon: Repeat,
            note: "More than one assigned booking",
          },
          {
            label: "Completed visits",
            value: loading
              ? "—"
              : rows.filter((r) => r.status === "completed").length,
            icon: CheckCircle2,
            note: "Services you completed",
          },
          {
            label: "Recorded service revenue",
            value: loading
              ? "—"
              : formatPeso(clients.reduce((sum, c) => sum + c.totalSpent, 0)),
            icon: Wallet,
            note: "Completed amounts · before any costs",
          },
        ]}
      />
      <section className="portal-panel">
        <div className="portal-panel-heading">
          <div>
            <h2>Client directory</h2>
            <p>
              Only appointments assigned to you contribute to these summaries.
            </p>
          </div>
          <span className="portal-pill">{filtered.length} clients</span>
        </div>
        <div className="portal-toolbar" onKeyDown={searchFilters.onKeyDown}>
          <label className="portal-search">
            <Search size={16} />
            <input
              value={searchFilters.draft.query}
              aria-label="Search clients"
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or email"
            />
          </label>
          <select
            aria-label="Sort clients"
            value={searchFilters.draft.sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="recent">Latest scheduled first</option>
            <option value="name">Name A–Z</option>
            <option value="visits">Most bookings</option>
          </select>
        <FilterActions filters={searchFilters} />
</div>
        {loading ? (
          <div className="p-5">
            <Skeleton className="h-48 w-full" />
          </div>
        ) : !filtered.length ? (
          <EmptyState
            icon={Users}
            title="No clients found"
            body="Your assigned clients will appear here. Try another search."
          />
        ) : (
          <div className="workspace-client-cards">
            {filtered.map((client) => (
              <button
                key={client.id}
                type="button"
                className="workspace-record-card workspace-client-card"
                aria-label={"View client: " + client.name}
                aria-haspopup="dialog"
                onClick={() => setSelectedId(client.id)}
              >
                <span className="workspace-client-avatar">
                  {initials(client.name)}
                </span>
                <span className="workspace-client-name">{client.name}</span>
                <span className="workspace-client-email">{client.email}</span>
                <span className="workspace-client-stats">
                  <span>
                    <strong>{client.visits}</strong> assigned bookings
                  </span>
                  <span>
                    Latest scheduled visit
                    <strong>{formatDate(client.lastVisit)}</strong>
                  </span>
                </span>
                <span className="workspace-card-action">
                  View client details{" "}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
      {selectedClient && (
        <WorkspaceDetailDialog
          key={selectedClient.id}
          title={selectedClient.name}
          eyebrow="Client information"
          onClose={() => setSelectedId(null)}
        >
          <p className="workspace-client-contact">
            <Mail size={16} aria-hidden="true" />
            {selectedClient.email}
          </p>
          <div className="workspace-client-totals">
            <div>
              <span>Assigned bookings</span>
              <strong>{selectedClient.visits}</strong>
            </div>
            <div>
              <span>Completed-service amount</span>
              <strong>{formatPeso(selectedClient.totalSpent)}</strong>
            </div>
            <div>
              <span>Latest scheduled visit</span>
              <strong>{formatDate(selectedClient.lastVisit)}</strong>
            </div>
          </div>
          <h3 className="portal-section-title">Services</h3>
          <div className="my-3 flex flex-wrap gap-2">
            {selectedClient.services.map((service) => (
              <span key={service} className="portal-pill">
                {service}
              </span>
            ))}
          </div>
          <h3 className="portal-section-title mt-6">
            Your appointment history with this client
          </h3>
          <p className="portal-help mt-2">
            Only visits assigned to you are shown.
          </p>
          <ul className="workspace-client-history">
            {clientVisits.map((visit) => (
              <li key={visit.id}>
                <div>
                  <strong>{visit.serviceName}</strong>
                  <span>
                    {formatDate(visit.appointmentDate)} ·{" "}
                    {formatTime(visit.appointmentDate)}
                  </span>
                </div>
                <div>
                  <StatusBadge status={visit.status} />
                  <span>
                    {visit.totalPrice === null
                      ? "Price unconfirmed"
                      : formatPeso(visit.totalPrice)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </WorkspaceDetailDialog>
      )}
    </PortalWorkspace>
  );
}
