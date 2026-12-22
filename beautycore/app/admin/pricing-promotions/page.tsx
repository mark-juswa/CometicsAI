'use client';
import { useAppliedFilters, FilterActions } from "@/components/applied-filters";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { BadgePercent, CalendarDays, Check, Clock3, Pencil, Plus, Search, Scissors, Tag, Trash2, X } from 'lucide-react';
import { Card } from '@/components/ui';
import { businessRequest, PortalRequestError } from '@/lib/business/client';
import type { SalonPromotion, PromotionService } from '@/lib/promotions';
import { salonDay } from '@/lib/business/dates';

type Service = PromotionService & { durationMinutes?: number };
type Category = 'All services' | 'Hair Design' | 'Nail Studio' | 'Face & Skin' | 'Spa & Wellness';
type OfferStatus = NonNullable<SalonPromotion['status']>;
type OfferScope = 'all' | 'storewide' | 'selected';
type ServiceCategory = Exclude<Category, 'All services'>;
type NewServiceForm = { name: string; category: ServiceCategory; price: string };
const offerStatuses: Record<OfferStatus, string> = {
  active: 'Active', upcoming: 'Upcoming', inactive: 'Paused', expired: 'Expired',
};
type PromoForm = {
  id: string;
  title: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: string;
  storewide: boolean;
  serviceIds: string[];
  startsAt: string;
  expiresAt: string;
  active: boolean;
};
const categories: Category[] = ['All services', 'Hair Design', 'Nail Studio', 'Face & Skin', 'Spa & Wellness'];
const serviceCategories: ServiceCategory[] = ['Hair Design', 'Nail Studio', 'Face & Skin', 'Spa & Wellness'];
const emptyNewService = (): NewServiceForm => ({ name: '', category: 'Hair Design', price: '' });
function serviceCategory(service: Service): Exclude<Category, 'All services'> {
  if (service.groupId === 'hair-design') return 'Hair Design';
  if (service.groupId === 'nail-studio') return 'Nail Studio';
  if (service.groupId === 'face-laser' || service.groupId === 'makeup') return 'Face & Skin';
  return 'Spa & Wellness';
}
function localDateInput(value: Date) {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function emptyForm(): PromoForm {
  const now = Date.now();
  return {
    id: '', title: '', description: '', discountType: 'percent', discountValue: '',
    storewide: false, serviceIds: [], startsAt: localDateInput(new Date(now + 5 * 60000)),
    expiresAt: localDateInput(new Date(now + 7 * 86400000)), active: true,
  };
}
function dateLabel(value: string) {
  return new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}
export default function PricingPromotionsPage() {
  const serviceFilters = useAppliedFilters({category: ('All services') as Category, search: ''});

  const offerFilters = useAppliedFilters({offerSearch: '', offerStatus: ('all') as OfferStatus | 'all', offerScope: ('all') as OfferScope, offerCategory: ('All services') as Category, expiresFrom: '', expiresTo: ''});

  const [services, setServices] = useState<Service[]>([]);
  const [promotions, setPromotions] = useState<SalonPromotion[]>([]);
  const [category, setCategory] = serviceFilters.field("category");
  const [promoCategory, setPromoCategory] = useState<Category>('All services');
  const [search, setSearch] = serviceFilters.field("search");
  const [offerSearch, setOfferSearch] = offerFilters.field("offerSearch");
  const [offerStatus, setOfferStatus] = offerFilters.field("offerStatus");
  const [offerScope, setOfferScope] = offerFilters.field("offerScope");
  const [offerCategory, setOfferCategory] = offerFilters.field("offerCategory");
  const [expiresFrom, setExpiresFrom] = offerFilters.field("expiresFrom");
  const [expiresTo, setExpiresTo] = offerFilters.field("expiresTo");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [newService, setNewService] = useState<NewServiceForm>(emptyNewService);
  const serviceDialog = useRef<HTMLDialogElement>(null);
  const serviceTrigger = useRef<HTMLButtonElement>(null);
  const [serviceError, setServiceError] = useState('');
  const [form, setForm] = useState<PromoForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [promosLoading, setPromosLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [promoLoadError, setPromoLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorStep, setEditorStep] = useState<1 | 2 | 3>(1);
  const [editorError, setEditorError] = useState('');
  const editorDialog = useRef<HTMLDialogElement>(null);
  const editorForm = useRef<HTMLFormElement>(null);
  const editorTrigger = useRef<HTMLElement | null>(null);
  const offerRequestId = useRef(0);

  useEffect(() => {
    const dialog = editorDialog.current;
    if (!dialog) return;
    if (editorOpen && !dialog.open) dialog.showModal();
    if (!editorOpen && dialog.open) dialog.close();
  }, [editorOpen]);

  useEffect(() => {
    if (!editorOpen) return;
    const dialog = editorDialog.current;
    const body = dialog?.querySelector<HTMLElement>('.promo-offer-dialog-body');
    if (body) body.scrollTop = 0;
    dialog?.querySelector<HTMLElement>('[data-offer-step-focus]')?.focus();
  }, [editorOpen, editorStep]);

  function closeOfferEditor() {
    if (saving) return;
    setEditorOpen(false);
    setEditorError('');
    window.requestAnimationFrame(() => editorTrigger.current?.focus());
  }

  function createPromotion() {
    editorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setForm(emptyForm());
    setPromoCategory('All services');
    setEditorStep(1);
    setEditorError('');
    setEditorOpen(true);
  }

  function nextOfferStep() {
    setEditorError('');
    if (editorStep === 1 && !editorForm.current?.reportValidity()) return;
    if (editorStep === 2 && !form.storewide && form.serviceIds.length === 0) {
      setEditorError('Select at least one treatment or choose a storewide offer.');
      return;
    }
    setEditorStep((step) => Math.min(3, step + 1) as 1 | 2 | 3);
  }

  const loadPromotions = useCallback(async () => {
    const requestId = ++offerRequestId.current;
    setPromosLoading(true);
    setPromoLoadError('');
    try {
      const data = await businessRequest('/api/admin/promotions');
      if (requestId === offerRequestId.current) setPromotions(data.promotions ?? []);
    } catch (cause) {
      if (requestId !== offerRequestId.current) return;
      let message = 'Offers could not be loaded. Try again in a moment.';
      if (cause instanceof PortalRequestError) {
        if (cause.status === 403) message = 'Your admin session may have expired. Sign in again to manage offers.';
        if (cause.status === 503) message = 'The offers database could not be read. If retrying fails, check that the salon promotions migration (0015) is applied to this deployment.';
      }
      setPromoLoadError(message);
    } finally {
      if (requestId === offerRequestId.current) setPromosLoading(false);
    }
  }, []);

  const loadServices = useCallback(async () => {
    setError('');
    try {
      const data = await businessRequest('/api/services');
      const rows: Service[] = data.services ?? [];
      setServices(rows);
      setPrices(Object.fromEntries(rows.map((service) => [service.id, service.price])));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The service catalogue could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void loadServices();
    void loadPromotions();
  }, [loadServices, loadPromotions]);

  const filteredServices = useMemo(() => services.filter((service) =>
    (category === 'All services' || serviceCategory(service) === category) &&
    `${service.name} ${service.groupLabel}`.toLowerCase().includes(search.toLowerCase()),
  ), [category, search, services]);
  const selectableServices = services.filter((service) =>
    promoCategory === 'All services' || serviceCategory(service) === promoCategory,
  );
  const activePromotions = promotions.filter((promotion) => promotion.status === 'active').length;
  const upcomingPromotions = promotions.filter((promotion) => promotion.status === 'upcoming').length;
  const offerQuery = offerSearch.trim().toLowerCase();
  const hasOfferFilters = Boolean(offerQuery || offerStatus !== 'all' || offerScope !== 'all' || offerCategory !== 'All services' || expiresFrom || expiresTo);
  const filteredOffers = promotions.filter((promotion) => {
    if (offerStatus !== 'all' && promotion.status !== offerStatus) return false;
    if (offerScope !== 'all' && promotion.storewide !== (offerScope === 'storewide')) return false;
    if (offerCategory !== 'All services' && !promotion.storewide && !promotion.eligibleServices.some((service) => serviceCategory(service) === offerCategory)) return false;
    const expiry = salonDay(new Date(promotion.expiresAt));
    if (expiresFrom && expiry < expiresFrom || expiresTo && expiry > expiresTo) return false;
    const serviceNames = promotion.eligibleServices.map((service) => service.name).join(' ');
    return `${promotion.title} ${promotion.description} ${serviceNames}`.toLowerCase().includes(offerQuery);
  });

  function clearOfferFilters() {
    setOfferSearch('');
    setOfferStatus('all');
    setOfferScope('all');
    setOfferCategory('All services');
    setExpiresFrom('');
    setExpiresTo('');
  }

  function changeForm<K extends keyof PromoForm>(key: K, value: PromoForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  function editPromotion(promotion: SalonPromotion) {
    editorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setForm({
      id: promotion.id, title: promotion.title, description: promotion.description,
      discountType: promotion.discountType, discountValue: String(promotion.discountValue),
      storewide: promotion.storewide, serviceIds: promotion.storewide ? [] : promotion.eligibleServices.map((service) => service.id),
      startsAt: localDateInput(new Date(promotion.startsAt)), expiresAt: localDateInput(new Date(promotion.expiresAt)), active: promotion.active,
    });
    setNotice('');
    setError('');
    setEditorError('');
    setPromoCategory('All services');
    setEditorStep(1);
    setEditorOpen(true);
  }
  async function savePrice(serviceId: string) {
    setSaving(true); setError(''); setNotice('');
    try {
      await businessRequest(`/api/admin/services/${encodeURIComponent(serviceId)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ price: prices[serviceId] }),
      });
      setNotice('Service price saved. Booking and service menus now use the updated amount.');
      await Promise.all([loadServices(), loadPromotions()]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Price could not be saved.');
    } finally { setSaving(false); }
  }
  async function addService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await businessRequest('/api/admin/services', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newService),
      });
      setNewService(emptyNewService());
      serviceDialog.current?.close();
      setNotice('Service added to the booking menu.');
      await loadServices();
    } catch (cause) {
      setServiceError(cause instanceof Error ? cause.message : 'The service could not be added.');
    } finally { setSaving(false); }
  }
  async function deleteService(service: Service) {
    if (!window.confirm(`Remove “${service.name}” from the service menu? Existing bookings and history will stay intact.`)) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await businessRequest(`/api/admin/services/${encodeURIComponent(service.id)}`, { method: 'DELETE' });
      setNotice('Service removed from the booking menu.');
      await Promise.all([loadServices(), loadPromotions()]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The service could not be removed.');
    } finally { setSaving(false); }
  }
  async function savePromotion() {
    if (!editorOpen || editorStep !== 3 || saving || !editorForm.current?.reportValidity()) return;
    setSaving(true); setEditorError(''); setNotice('');
    try {
      const startsAt = Date.parse(form.startsAt);
      const expiresAt = Date.parse(form.expiresAt);
      if (!Number.isFinite(startsAt) || !Number.isFinite(expiresAt) || expiresAt <= startsAt) throw new Error('Choose a valid start and expiry time.');
      const payload = {
        title: form.title, description: form.description, discountType: form.discountType,
        discountValue: Number(form.discountValue), storewide: form.storewide,
        serviceIds: form.storewide ? [] : form.serviceIds,
        startsAt: new Date(startsAt).toISOString(), expiresAt: new Date(expiresAt).toISOString(), active: form.active,
      };
      await businessRequest(form.id ? `/api/admin/promotions/${form.id}` : '/api/admin/promotions', {
        method: form.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      setNotice(form.id ? 'Offer updated.' : 'Offer created. It appears to clients while enabled and within its scheduled dates.');
      setForm(emptyForm());
      setEditorOpen(false);
      setEditorStep(1);
      clearOfferFilters();
      await loadPromotions();
      window.requestAnimationFrame(() => editorTrigger.current?.focus());
    } catch (cause) {
      setEditorError(cause instanceof Error ? cause.message : 'Offer could not be saved.');
    } finally { setSaving(false); }
  }
  async function togglePromotion(promotion: SalonPromotion) {
    const payload = {
      title: promotion.title, description: promotion.description, discountType: promotion.discountType,
      discountValue: promotion.discountValue, storewide: promotion.storewide,
      serviceIds: promotion.storewide ? [] : promotion.eligibleServices.map((service) => service.id),
      startsAt: promotion.startsAt, expiresAt: promotion.expiresAt, active: !promotion.active,
    };
    setSaving(true); setError(''); setNotice('');
    try {
      await businessRequest(`/api/admin/promotions/${promotion.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      setNotice(`Offer ${promotion.active ? 'paused' : 'activated'}.`);
      await loadPromotions();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Offer could not be updated.'); }
    finally { setSaving(false); }
  }
  async function deletePromotion(promotion: SalonPromotion) {
    if (!window.confirm(`Delete “${promotion.title}”? This removes the offer from the homepage and client portal.`)) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await businessRequest(`/api/admin/promotions/${promotion.id}`, { method: 'DELETE' });
      setPromotions((current) => current.filter((item) => item.id !== promotion.id));
      if (form.id === promotion.id) setForm(emptyForm());
      setNotice('Offer deleted.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Offer could not be deleted.'); }
    finally { setSaving(false); }
  }
  function toggleService(serviceId: string) {
    setForm((current) => ({
      ...current,
      serviceIds: current.serviceIds.includes(serviceId)
        ? current.serviceIds.filter((id) => id !== serviceId)
        : [...current.serviceIds, serviceId],
    }));
  }

  return (
    <div className="promo-admin-page">
      <header className="promo-admin-page-header">
        <div><p className="promo-admin-eyebrow">SALON MENU & CLIENT OFFERS</p><h1>Pricing & promotions</h1><p>Update treatment prices or prepare a limited-time offer. Your changes appear across the booking experience.</p></div>
        <div className="promo-admin-header-actions">
          <button type="button" className="promo-admin-primary promo-admin-header-action" onClick={createPromotion}><Plus size={15} /> Create an offer</button>
        </div>
      </header>
      {error && <p className="promo-admin-alert" role="alert">{error}</p>}
      {notice && <p className="promo-admin-notice" role="status"><Check size={15} />{notice}</p>}

      <div className="promo-admin-overview" aria-label="Pricing and promotion summary">
        <Card className="promo-admin-stat"><span className="promo-admin-stat-icon"><Scissors size={17} /></span><div><small>Service menu</small><strong>{loading ? '…' : services.length}</strong><span>treatments available</span></div></Card>
        <Card className="promo-admin-stat"><span className="promo-admin-stat-icon"><Tag size={17} /></span><div><small>Active offers</small><strong>{promosLoading ? '…' : promoLoadError ? 'Unavailable' : activePromotions}</strong><span>visible to clients now</span></div></Card>
        <Card className="promo-admin-stat"><span className="promo-admin-stat-icon"><Clock3 size={17} /></span><div><small>Coming soon</small><strong>{promosLoading ? '…' : promoLoadError ? 'Unavailable' : upcomingPromotions}</strong><span>scheduled to begin</span></div></Card>
      </div>
      <nav className="promo-admin-section-nav" aria-label="Pricing and promotion sections">
        <a href="#saved-offers"><Tag size={16} aria-hidden="true" /> Saved offers</a>
        <a href="#service-prices"><Scissors size={16} aria-hidden="true" /> Service prices</a>
        <button type="button" onClick={createPromotion}><Plus size={16} aria-hidden="true" /> Create an offer</button>
      </nav>

      <section id="saved-offers" className="promo-admin-list-section" aria-labelledby="promo-list-title" aria-busy={promosLoading}>
        <div className="promo-admin-heading">
          <div>
            <h2 id="promo-list-title">Saved offers</h2>
            <p>Active offers appear under Seasonal rituals &amp; offers on the homepage and under Active offers in the client dashboard.</p>
          </div>
          {!promosLoading && !promoLoadError && (
            <span className="promo-admin-count" role="status">{filteredOffers.length} of {promotions.length} shown</span>
          )}
        </div>
        {promoLoadError ? (
          <div className="promo-admin-alert promo-admin-offer-error">
            <p role="alert">{promoLoadError}</p>
            <button type="button" className="promo-admin-secondary" disabled={saving} onClick={() => void loadPromotions()}>Retry loading offers</button>
          </div>
        ) : (
          <>
            <div className="promo-admin-filters promo-admin-offer-filters" role="group" aria-label="Filter saved offers" onKeyDown={offerFilters.onKeyDown}>
              <label className="promo-admin-filter-label">
                Search offers
                <span className="promo-admin-search">
                  <Search size={16} aria-hidden="true" />
                  <input type="search" value={offerFilters.draft.offerSearch} onChange={(event) => setOfferSearch(event.target.value)} placeholder="Offer title or treatment" />
                </span>
              </label>
              <label className="promo-admin-filter-label">
                Status
                <select value={offerFilters.draft.offerStatus} onChange={(event) => setOfferStatus(event.target.value as OfferStatus | 'all')}>
                  <option value="all">All statuses</option>
                  {Object.entries(offerStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="promo-admin-filter-label">
                Applies to
                <select value={offerFilters.draft.offerScope} onChange={(event) => setOfferScope(event.target.value as OfferScope)}>
                  <option value="all">All offers</option>
                  <option value="storewide">Storewide</option>
                  <option value="selected">Selected treatments</option>
                </select>
              </label>
              <label className="promo-admin-filter-label">Category<select value={offerFilters.draft.offerCategory} onChange={(event) => setOfferCategory(event.target.value as Category)}>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
              <label className="promo-admin-filter-label">Expires from<input type="date" value={offerFilters.draft.expiresFrom} onChange={(event) => setExpiresFrom(event.target.value)} /></label>
              <label className="promo-admin-filter-label">Expires through<input type="date" value={offerFilters.draft.expiresTo} onChange={(event) => setExpiresTo(event.target.value)} /></label>

            <FilterActions filters={offerFilters} />
</div>
            {promosLoading ? (
              <Card className="promo-admin-empty">Loading offers…</Card>
            ) : promotions.length === 0 ? (
              <Card className="promo-admin-empty">No saved offers yet. <button type="button" className="promo-admin-small-button" onClick={createPromotion}>Create an offer</button> to get started.</Card>
            ) : filteredOffers.length === 0 ? (
              <Card className="promo-admin-empty">No offers match these filters.</Card>
            ) : (
              <div className="promo-admin-promo-list">
                {filteredOffers.map((promotion) => (
                  <Card className="promo-admin-promo" key={promotion.id}>
                    <div className="promo-admin-promo-top">
                      <div>
                        {promotion.status && <span className={`promo-admin-status promo-admin-status-${promotion.status}`}>{offerStatuses[promotion.status]}</span>}
                        <h3>{promotion.title}</h3>
                      </div>
                      <strong>{promotion.discountType === 'percent' ? `${promotion.discountValue}% off` : `₱${promotion.discountValue} off`}</strong>
                    </div>
                    {promotion.description && <p>{promotion.description}</p>}
                    <small>
                      {promotion.storewide ? 'All active treatments' : promotion.eligibleServices.map((service) => service.name).join(', ') || 'No active treatments'}
                      <br />{dateLabel(promotion.startsAt)} – {dateLabel(promotion.expiresAt)}
                    </small>
                    <div className="promo-admin-promo-actions">
                      <button type="button" className="promo-admin-secondary" disabled={saving} onClick={() => editPromotion(promotion)}><Pencil size={13} /> Edit</button>
                      {promotion.status !== 'expired' && <button type="button" className="promo-admin-secondary" disabled={saving} onClick={() => void togglePromotion(promotion)}>{promotion.active ? 'Pause offer' : 'Activate offer'}</button>}
                      <button type="button" className="promo-admin-delete" disabled={saving} onClick={() => void deletePromotion(promotion)}><Trash2 size={13} /> Delete</button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <section id="service-prices" aria-labelledby="service-prices-title">
      <Card className="promo-admin-card">
        <div className="promo-admin-heading"><div><p className="promo-admin-eyebrow">SERVICE MENU</p><h2 id="service-prices-title">Service menu and pricing</h2><p>Add new treatments, update prices, or remove retired services from the booking catalogue.</p></div><span className="promo-admin-count">{filteredServices.length} shown <span>·</span> {services.length} active</span></div>
        <div className="promo-admin-service-manager">
          <div className="promo-admin-subheading"><span><Plus size={15} aria-hidden="true" /></span><div><strong>Manage services</strong><small>Add a treatment and set its price for the booking menu.</small></div></div>
          <button ref={serviceTrigger} type="button" className="promo-admin-primary" onClick={() => { setNewService(emptyNewService()); setServiceError(''); serviceDialog.current?.showModal(); }}><Plus size={15} aria-hidden="true" /> Add service</button>
        </div>
        <div className="promo-admin-filters" onKeyDown={serviceFilters.onKeyDown}>
          <label className="promo-admin-search"><Search size={16} /><input value={serviceFilters.draft.search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by treatment name" aria-label="Search services" /></label>
          <label className="promo-admin-filter-label" htmlFor="service-category">Category
          <select id="service-category" value={serviceFilters.draft.category} onChange={(event) => setCategory(event.target.value as Category)}>{categories.map((item) => <option key={item}>{item}</option>)}</select>
          </label>

        <FilterActions filters={serviceFilters} />
</div>
        <div className="promo-admin-table-scroll">
          <table className="promo-admin-table"><thead><tr><th>Treatment</th><th>Category</th><th>Current price</th><th>Save</th><th>Manage</th></tr></thead>
            <tbody>{loading ? <tr><td colSpan={5}>Loading the service catalogue…</td></tr> : filteredServices.length ? filteredServices.map((service) => (
              <tr key={service.id}><td><strong>{service.name}</strong></td><td>{service.groupLabel}</td><td><input aria-label={`Price for ${service.name}`} value={(prices[service.id] ?? service.price).replace(/^Mula\s+/i, '')} onChange={(event) => setPrices((current) => ({ ...current, [service.id]: event.target.value }))} maxLength={60} /></td><td><button type="button" className="promo-admin-small-button" disabled={saving || prices[service.id] === service.price} onClick={() => void savePrice(service.id)}>Save price</button></td><td><button type="button" className="promo-admin-delete promo-admin-small-button" disabled={saving} onClick={() => void deleteService(service)}><Trash2 size={13} aria-hidden="true" /> Remove</button></td></tr>
            )) : <tr><td colSpan={5}>No treatments match this search.</td></tr>}</tbody>
          </table>
        </div>
        <p className="promo-admin-footnote">Prices support a peso amount, “Mula ₱…” starting price, Libre, or Konsultasyon.</p>
      </Card>
      </section>

      <dialog ref={serviceDialog} className="promo-offer-dialog" aria-labelledby="add-service-title" onClose={() => serviceTrigger.current?.focus()} onCancel={(event) => { if (saving) event.preventDefault(); }}>
        <div className="promo-offer-dialog-card">
          <header className="promo-offer-dialog-header"><span className="promo-admin-heading-icon"><Scissors size={21} /></span><div><p className="promo-admin-eyebrow">SERVICE MENU</p><h2 id="add-service-title">Add a service</h2><p>Set the treatment details and price.</p></div><button type="button" className="promo-offer-close" aria-label="Close" disabled={saving} onClick={() => serviceDialog.current?.close()}><X size={19} /></button></header>
          <form className="promo-admin-form" onSubmit={(event) => void addService(event)}>
            <div className="promo-offer-dialog-body"><div className="promo-admin-form-grid">
              <label className="promo-admin-wide">Service name<input autoFocus required maxLength={120} value={newService.name} onChange={(event) => setNewService((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Signature facial" /></label>
              <label>Category<select value={newService.category} onChange={(event) => setNewService((current) => ({ ...current, category: event.target.value as ServiceCategory }))}>{serviceCategories.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label>Price<input required maxLength={60} value={newService.price} onChange={(event) => setNewService((current) => ({ ...current, price: event.target.value }))} placeholder="₱850" /></label>
            </div>{serviceError && <p role="alert" className="promo-admin-alert">{serviceError}</p>}</div>
            <footer className="promo-offer-dialog-footer"><button type="button" className="promo-admin-secondary" disabled={saving} onClick={() => serviceDialog.current?.close()}>Cancel</button><button type="submit" className="promo-admin-primary" disabled={saving}>Save service</button></footer>
          </form>
        </div>
      </dialog>
      <dialog
        ref={editorDialog}
        className="promo-offer-dialog"
        aria-labelledby="promo-editor-title"
        onCancel={(event) => { event.preventDefault(); closeOfferEditor(); }}
        onClick={(event) => { if (event.target === editorDialog.current) closeOfferEditor(); }}
      >
        <div className="promo-offer-dialog-card">
          <header className="promo-offer-dialog-header">
            <span className="promo-admin-heading-icon"><BadgePercent size={21} aria-hidden="true" /></span>
            <div>
              <p className="promo-admin-eyebrow">CLIENT OFFERS</p>
              <h2 id="promo-editor-title">{form.id ? 'Edit an offer' : 'Create an offer'}</h2>
              <p>Set up a deal in three simple steps.</p>
            </div>
            <button type="button" className="promo-offer-close" onClick={closeOfferEditor} disabled={saving} aria-label="Close offer editor"><X size={19} /></button>
          </header>
          <ol className="promo-offer-steps" aria-label="Offer setup progress">
            {(['Offer details', 'Where it applies', 'Schedule & status'] as const).map((label, index) => {
              const number = (index + 1) as 1 | 2 | 3;
              return <li key={label} className={editorStep === number ? 'current' : editorStep > number ? 'complete' : ''} aria-current={editorStep === number ? 'step' : undefined}>
                <span className="promo-offer-step-number">{editorStep > number ? <Check size={15} aria-hidden="true" /> : number}</span>
                <span>{label}</span>
              </li>;
            })}
          </ol>
          <form ref={editorForm} onSubmit={(event) => event.preventDefault()} className="promo-admin-form">
            <div className="promo-offer-dialog-body">
              {editorStep === 1 && <section className="promo-admin-form-section" aria-label="Offer details">
                <div className="promo-admin-subheading"><span>1</span><div><strong>Offer details</strong><small>Give the offer a clear name and discount.</small></div></div>
                <div className="promo-admin-form-grid">
                  <label>Promo title<input data-offer-step-focus required maxLength={120} value={form.title} onChange={(event) => changeForm('title', event.target.value)} placeholder="A little glow for the season" /></label>
                  <label className="promo-admin-wide">Description<textarea maxLength={600} rows={3} value={form.description} onChange={(event) => changeForm('description', event.target.value)} placeholder="A little treat for your next visit…" /></label>
                  <label>Discount type<select value={form.discountType} onChange={(event) => changeForm('discountType', event.target.value as PromoForm['discountType'])}><option value="percent">Percentage off (%)</option><option value="fixed">Peso amount off (₱)</option></select></label>
                  <label>Discount amount<input aria-label="Discount amount" required type="number" min="0.01" max={form.discountType === 'percent' ? 100 : 10000000} step="0.01" value={form.discountValue} onChange={(event) => changeForm('discountValue', event.target.value)} placeholder={form.discountType === 'percent' ? '15' : '200'} /><small className="promo-admin-field-hint">{form.discountType === 'percent' ? 'Enter a value from 0.01 to 100.' : 'Enter the amount to subtract in pesos.'}</small></label>
                </div>
              </section>}
              {editorStep === 2 && <section className="promo-admin-form-section" aria-label="Where it applies">
                <div className="promo-admin-subheading"><span>2</span><div><strong>Where it applies</strong><small>Choose every treatment or select specific services.</small></div></div>
                <label className="promo-admin-check"><input data-offer-step-focus type="checkbox" checked={form.storewide} onChange={(event) => setForm((current) => ({ ...current, storewide: event.target.checked, serviceIds: [] }))} /><span><strong>Storewide offer</strong><small>Apply to every active treatment. Otherwise, choose specific services below.</small></span></label>
                {!form.storewide && <div className="promo-admin-service-picker">
                  <div className="promo-admin-picker-heading"><strong>Select applicable services</strong><span>{form.serviceIds.length} selected</span></div>
                  <label className="promo-admin-filter-label" htmlFor="promo-service-category">Filter by category
                    <select id="promo-service-category" value={promoCategory} onChange={(event) => setPromoCategory(event.target.value as Category)}>{categories.map((item) => <option key={item}>{item}</option>)}</select>
                  </label>
                  <div className="promo-admin-service-list">{selectableServices.map((service) => <label key={service.id}><input type="checkbox" checked={form.serviceIds.includes(service.id)} onChange={() => toggleService(service.id)} /><span>{service.name}<small>{service.groupLabel} · {service.price}</small></span></label>)}</div>
                </div>}
              </section>}
              {editorStep === 3 && <section className="promo-admin-form-section" aria-label="Schedule and status">
                <div className="promo-admin-subheading"><span>3</span><div><strong>Schedule &amp; status</strong><small>Choose when clients can see and use this offer.</small></div></div>
                <div className="promo-admin-form-grid promo-admin-dates-grid">
                  <label><span className="promo-admin-date-label"><CalendarDays size={14} /> Starts on</span><input data-offer-step-focus required type="datetime-local" value={form.startsAt} onChange={(event) => changeForm('startsAt', event.target.value)} /></label>
                  <label><span className="promo-admin-date-label"><CalendarDays size={14} /> Ends on</span><input required type="datetime-local" value={form.expiresAt} onChange={(event) => changeForm('expiresAt', event.target.value)} /></label>
                </div>
                <label className="promo-admin-check"><input type="checkbox" checked={form.active} onChange={(event) => changeForm('active', event.target.checked)} /><span><strong>Offer enabled</strong><small>Turn off to save the offer without showing it to clients.</small></span></label>
              </section>}
              {editorError && <p className="promo-admin-alert" role="alert">{editorError}</p>}
            </div>
            <footer className="promo-offer-dialog-footer">
              <span>Step {editorStep} of 3</span>
              <div className="promo-admin-form-actions">
                {editorStep > 1 && <button type="button" className="promo-admin-secondary" disabled={saving} onClick={() => { setEditorStep((step) => (step - 1) as 1 | 2 | 3); setEditorError(''); }}>Back</button>}
                {editorStep < 3 ? <button type="button" className="promo-admin-primary" onClick={nextOfferStep}>Next</button> : <>
                  <button type="button" className="promo-admin-secondary" disabled={saving} onClick={closeOfferEditor}>Cancel</button>
                  <button type="button" className="promo-admin-primary" disabled={saving} onClick={() => void savePromotion()}>{saving ? 'Saving…' : 'Save offer'}</button>
                </>}
              </div>
            </footer>
          </form>
        </div>
      </dialog>

    </div>
  );
}
