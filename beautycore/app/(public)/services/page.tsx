'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { serviceGroups } from '@/lib/services';

export default function ServicesPage() {
  const [active, setActive] = useState(serviceGroups[0]?.id ?? '');
  const [livePrices, setLivePrices] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const search = query.trim().toLowerCase();
  const visibleGroups = serviceGroups
    .filter((group) => category === 'all' || group.id === category)
    .map((group) => ({ ...group, categories: group.categories.map((section) => ({ ...section, items: section.items.filter((item) => !search || `${item.name} ${section.title} ${group.label}`.toLowerCase().includes(search)) })).filter((section) => section.items.length > 0) }))
    .filter((group) => group.categories.length > 0);

  useEffect(() => {
    const syncActive = () => {
      const id = window.location.hash.slice(1);
      if (serviceGroups.some((group) => group.id === id)) setActive(id);
      else if (!id) setActive(serviceGroups[0]?.id ?? '');
    };
    syncActive();
    window.addEventListener('hashchange', syncActive);
    return () => window.removeEventListener('hashchange', syncActive);
  }, []);

  useEffect(() => {
    let mounted = true;
    fetch('/api/services', { cache: 'no-store' }).then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => {
        if (!mounted) return;
        const prices: Record<string, string> = {};
        for (const service of data.services ?? []) prices[`${service.groupId}:${service.name.toLowerCase()}`] = service.price;
        setLivePrices(prices);
      }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  return (
    <>
      <section className="salon-interior-hero salon-services-hero" aria-labelledby="services-title">
        <p className="salon-eyebrow salon-eyebrow-gold">THE FULL MENU <span className="salon-eyebrow-divider">|</span> YOUR MOMENT, YOUR WAY</p>
        <h1 id="services-title">A ritual for every <em>you.</em></h1>
        <p>Explore the salon menu and find a treatment that feels right. Appointment details are confirmed through BeautyCore&apos;s booking flow.</p>
      </section>

      <nav className="salon-menu-tabs salon-services-tabs" aria-label="Service categories">
        {serviceGroups.map((group) => (
          <a key={group.id} href={`#${group.id}`} aria-current={active === group.id ? 'page' : undefined} onClick={() => { setActive(group.id); setCategory(group.id); }}>
            {group.label}<span>{String(group.categories.reduce((count, category) => count + category.items.length, 0)).padStart(2, '0')}</span>
          </a>
        ))}
      </nav>

      <div className="salon-section mx-auto grid max-w-5xl gap-3 rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-4 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
        <label className="text-xs font-medium text-[#3B2342]">Search treatments<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Treatment name or style" className="mt-1 w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-3 py-2 text-[#4B1D52] placeholder:text-[#7A6680]" /></label>
        <label className="text-xs font-medium text-[#3B2342]">Category<select value={category} onChange={(event) => { setCategory(event.target.value); if (event.target.value !== 'all') setActive(event.target.value); }} className="mt-1 w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-3 py-2 text-[#4B1D52]"><option value="all">All categories</option>{serviceGroups.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}</select></label>
        <button type="button" className="self-end rounded-lg border border-[#B89B5E] px-4 py-2 text-sm font-semibold text-[#4B1D52]" onClick={() => {setQuery('');setCategory('all');setActive(serviceGroups[0]?.id ?? '');}}>Clear Filters</button>
      </div>

      <div className="salon-menu-sections salon-section salon-services-panel">
        {visibleGroups.length === 0 && <p role="status" className="rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-6 text-[#4B1D52]">No treatments match these filters.</p>}
        {visibleGroups.map((group, groupIndex) => (
          <section className="salon-menu-section" id={group.id} key={group.id} aria-labelledby={`${group.id}-title`}>
            <div className="salon-menu-heading">
              <div><p className="salon-eyebrow salon-eyebrow-gold">{String(groupIndex + 1).padStart(2, '0')} <span className="salon-eyebrow-divider">|</span> THE ANDREA&apos;S EDIT</p><h2 id={`${group.id}-title`}>{group.label}</h2></div>
              <p>{group.intro}</p>
            </div>
            {group.categories.map((category) => (
              <div className="salon-treatment-category" key={category.title}>
                <h3>{category.title}</h3>
                <div className="salon-treatment-grid">
                  {category.items.map((treatment, treatmentIndex) => {
                    const duration = treatment.name.match(/\((\d+)\s*min\)/i)?.[1] ?? treatment.durationMinutes;
                    const title = treatment.name.replace(/\s*\(\d+\s*min\)/i, '');
                    const livePrice = livePrices[`${group.id}:${title.toLowerCase()}`] ?? livePrices[`${group.id}:${treatment.name.toLowerCase()}`] ?? treatment.price;
                    return (
                      <article className="salon-treatment-card" key={`${treatment.name}-${treatmentIndex}`}>
                        <div className="salon-treatment-topline"><span>{group.label}</span><span>{duration} min</span></div>
                        <h3>{title}</h3>
                        <p>{group.sub}. Your specialist can confirm details for your needs when booking.</p>
                        <div className="salon-treatment-bottom"><strong>{livePrice}</strong><Link href={`/booking?service=${encodeURIComponent(group.id)}&treatment=${encodeURIComponent(treatment.name)}`}>Book Treatment <ArrowRight size={14} aria-hidden="true" /></Link></div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="salon-menu-group-actions">
              <Link className="salon-button salon-button-bright" href={`/booking?service=${encodeURIComponent(group.id)}`}>Book {group.label} <span aria-hidden="true">→</span></Link>
              <Link className="salon-text-link salon-story-link" href="/visit#contact">Ask us a question <span aria-hidden="true">→</span></Link>
            </div>
          </section>
        ))}
      </div>

      <p className="salon-menu-note salon-section">Listed prices and service options come from the current BeautyCore salon menu. Final details can be confirmed with the team before your appointment.</p>
      <section className="salon-appointment-banner salon-menu-cta" id="booking" aria-label="Ask about a treatment">
        <div className="salon-banner-copy"><p className="salon-eyebrow">A LITTLE HELP WITH YOUR CHOICE</p><h2>Not sure where to <em>begin?</em></h2><p>Tell us what you have in mind and we&apos;ll help you find a treatment.</p></div>
        <Link className="salon-button salon-button-bright" href="/booking">Explore booking <span aria-hidden="true">→</span></Link>
      </section>
    </>
  );
}
