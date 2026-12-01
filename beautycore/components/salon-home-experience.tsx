"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { FlowerMark } from "@/components/salon-public-frame";
import { ShopPhotoGallery } from "@/components/shop-photo-gallery";
import { useAuth } from "@/context/AuthContext";
import { serviceGroups } from "@/lib/services";
import { formatPromotionExpiry, formatPromotionPeso, promotionDiscountLabel, promotionPriceExamples } from "@/lib/promotions";
import { useActivePromotions } from "@/lib/use-active-promotions";

const serviceCardStyles = [
  { id: "hair-design", number: "01", category: "A GOOD HAIR DAY, EVERY DAY", title: "Hair Design", image: "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=85", alt: "Illustrative hair styling scene", shape: "arch" },
  { id: "nail-studio", number: "02", category: "THE LITTLE DETAILS MATTER", title: "Nail Studio", image: "https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=900&q=85", alt: "Illustrative manicure detail", shape: "soft" },
  { id: "face-laser", number: "03", category: "LET YOUR NATURAL GLOW SHOW", title: "Face & Skin", image: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=900&q=85", alt: "Illustrative facial treatment", shape: "round" },
  { id: "massage-therapy", number: "04", category: "BREATHE IN. BLISS OUT.", title: "Spa & Wellness", image: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=900&q=85", alt: "Illustrative spa setting", shape: "soft" },
];

const benefits = [
  { icon: "award", title: "Expert hands", copy: "Care you can feel confident in" },
  { icon: "leaf", title: "Thoughtful products", copy: "Only the good stuff, always" },
  { icon: "heart", title: "All about you", copy: "Personalized, never one-size-fits-all" },
  { icon: "sprig", title: "Feel-good beauty", copy: "Leave glowing, inside and out" },
] as const;

const featuredReelUrl = "https://www.facebook.com/reel/1444675277397137/";
const featuredReelEmbedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(featuredReelUrl)}&show_text=false&width=500`;

function BenefitIcon({ name }: { name: (typeof benefits)[number]["icon"] }) {
  const paths = {
    award: <><circle cx="12" cy="8" r="5.5" /><path d="m8.5 12-1 8 4.5-2.5 4.5 2.5-1-8" /><path d="m10 8 1.3 1.3L14 6.8" /></>,
    leaf: <><path d="M20 4c-9 0-15 4.6-15 12a4 4 0 0 0 4 4c7.4 0 12-6 12-15V4h-1Z" /><path d="M5 21c3-5 6-8 12-12" /></>,
    heart: <path d="M20.6 5.8a5.3 5.3 0 0 0-7.5 0L12 6.9l-1.1-1.1a5.3 5.3 0 0 0-7.5 7.5l1.1 1.1L12 22l7.5-7.6 1.1-1.1a5.3 5.3 0 0 0 0-7.5Z" />,
    sprig: <><path d="M12 21V9" /><path d="M12 15c-4.5 0-7-2.5-7-6 4.5 0 7 2.5 7 6Z" /><path d="M12 12c0-4 2.5-6.5 7-6.5 0 4.5-2.5 7-7 7" /><path d="M8 21h8" /></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export default function Home() {
  const { user } = useAuth();
  const [trialEnabled, setTrialEnabled] = useState(false);
  const promotions = useActivePromotions();
  const consultationHref = !user && trialEnabled ? "/try-consultation" : "/client/ai-consultation";
  const serviceCards = serviceCardStyles.map((card) => ({
    ...card,
    copy: serviceGroups.find((group) => group.id === card.id)?.intro ?? "Thoughtful treatments tailored to you.",
  }));

  useEffect(() => {
    let active = true;
    fetch("/api/ai-trial/availability", { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => { if (active) setTrialEnabled(result?.enabled === true); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  return (
    <>
      <section className="salon-hero" aria-labelledby="salon-hero-title">
        <div className="salon-hero-inner">
          <div className="salon-hero-copy">
            <p className="salon-eyebrow"><span /> YOUR SELF-CARE SANCTUARY IN DAET</p>
            <h1 id="salon-hero-title">Feel good.<br /><em>Glow naturally.</em></h1>
            <p className="salon-hero-description">Thoughtful beauty. A slower moment. A little more you.<br className="salon-desktop-break" /> Find your feel-good ritual at Andrea’s.</p>
            <div className="salon-hero-actions">
              <Link className="salon-button salon-button-bright" href="/booking">Book your me-time <span aria-hidden="true">→</span></Link>
              <Link className="salon-text-link" href="/services">Discover our services <span aria-hidden="true">→</span></Link>
              {promotions.length > 0 && <a className="salon-text-link" href="#salon-promotions">View current offers <span aria-hidden="true">↓</span></a>}
            </div>
            <p className="salon-hero-note"><span aria-hidden="true" /> A personal touch. A beautiful difference.</p>
            <a className="salon-hero-feature-link" href={featuredReelUrl} target="_blank" rel="noopener noreferrer">Watch the salon feature on Facebook <span aria-hidden="true">↗</span></a>
          </div>
          <div className="salon-hero-visual">
            <div className="salon-hero-outline" aria-hidden="true" />
            <div className="salon-hero-photo-frame salon-hero-video-frame">
              <iframe
                className="salon-hero-facebook-video"
                title="Vlogger feature of Andrea's Aesthetic & Wellness Hub"
                src={featuredReelEmbedUrl}
                allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            <div className="salon-care-seal"><FlowerMark /><span>A little care.</span><em>A natural glow.</em></div>
          </div>
          <p className="salon-vertical-note" aria-hidden="true">BEAUTY TO FEEL GOOD · MADE FOR YOU</p>
        </div>
        <FlowerMark className="salon-hero-ornament" />
      </section>

      <section className="salon-benefits" aria-label="The Andrea’s difference">
        {benefits.map((benefit) => <div className="salon-benefit" key={benefit.title}><span className="salon-benefit-icon"><BenefitIcon name={benefit.icon} /></span><span><strong>{benefit.title}</strong><small>{benefit.copy}</small></span></div>)}
      </section>

      {promotions.length > 0 && (
        <section id="salon-promotions" className="salon-promotions salon-section" aria-labelledby="salon-promotions-title">
          <div className="salon-promo-heading">
            <FlowerMark />
            <h2 id="salon-promotions-title">Seasonal rituals <em>&amp; offers.</em></h2>
          </div>
          <div className="salon-promo-grid">
            {promotions.map((promotion) => {
              const examples = promotionPriceExamples(promotion, 2);
              return (
                <article className="salon-promo-card" key={promotion.id}>
                  <div className="salon-promo-topline">
                    <h3>{promotion.title}</h3>
                    <strong>{promotionDiscountLabel(promotion)}</strong>
                  </div>
                  {promotion.description && <p>{promotion.description}</p>}
                  <div className="salon-promo-services">
                    <strong>Included treatments</strong>
                    <span>{promotion.storewide ? "All active treatments" : promotion.eligibleServices.map((service) => service.name).join(" · ")}</span>
                  </div>
                  {examples.map(({ service, base, final, from }) => (
                    <p className="salon-promo-price" key={service.id}>
                      <span>{service.name}</span>
                      <span><s>{formatPromotionPeso(base)}</s> <strong>{from && "From "}{formatPromotionPeso(final)}</strong></span>
                    </p>
                  ))}
                  <div className="salon-promo-footer">
                    <span>Until <time dateTime={promotion.expiresAt}>{formatPromotionExpiry(promotion.expiresAt)}</time></span>
                    <Link href={`/booking?promo=${encodeURIComponent(promotion.id)}`}>Book with this offer <ArrowRight size={14} aria-hidden="true" /></Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="salon-services salon-section" aria-labelledby="salon-services-title">
        <div className="salon-section-heading">
          <div><p className="salon-eyebrow salon-eyebrow-gold">A FIRST LOOK <span className="salon-eyebrow-divider">|</span> OUR SIGNATURE RITUALS</p><h2 id="salon-services-title">Find your kind of <em>beautiful.</em></h2></div>
          <p>A little refresh or a whole new chapter.<br />There’s a feel-good ritual for every you.</p>
        </div>
        <div className="salon-service-grid">
          {serviceCards.map((service) => <article className="salon-service-card" key={service.title}>
            <Link className={`salon-service-image salon-service-image-${service.shape}`} href={`/services#${service.id}`} aria-label={`Explore ${service.title}`}><img src={service.image} alt={service.alt} loading="lazy" /></Link>
            <p className="salon-card-kicker"><span>{service.number}</span> &nbsp; {service.category}</p>
            <h3>{service.title}</h3><p className="salon-service-copy">{service.copy}</p>
            <Link className="salon-service-link" href={`/services#${service.id}`}>Explore treatments <span aria-hidden="true">→</span></Link>
          </article>)}
        </div>
        <Link className="salon-help-strip" href="/services">
          <span className="salon-help-icon"><FlowerMark /></span>
          <span className="salon-help-copy"><strong>Not sure where to start?</strong><small>Let’s find the right ritual for you. We’re happy to help.</small></span>
          <span className="salon-help-link">Explore the full menu <span aria-hidden="true">→</span></span>
        </Link>
      </section>

      <section className="salon-shop-showcase" aria-labelledby="salon-shop-title">
        <div className="salon-shop-heading">
          <div>
            <p className="salon-eyebrow salon-eyebrow-gold">COME ON IN <span className="salon-eyebrow-divider">|</span> A LOOK AROUND</p>
            <h2 id="salon-shop-title">A little look <em>inside.</em></h2>
          </div>
          <p>Meet the real space behind your next feel-good visit, from our warm welcome to the rooms where we care for you.</p>
        </div>
        <ShopPhotoGallery />
        <div className="salon-shop-footnote">
          <span>Real photos from Andrea’s Aesthetic &amp; Wellness Hub in Daet.</span>
          <Link href="/visit#directions">Come find us <span aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section className="salon-ai-feature" aria-labelledby="salon-ai-title">
  <FlowerMark className="salon-ai-flower" />
  <div className="salon-banner-copy"><p className="salon-eyebrow">A LITTLE GUIDANCE, WHEN YOU NEED IT</p><h2 id="salon-ai-title">Wondering what might suit <em>you?</em></h2><p>Explore our AI consultation and continue into the existing style preview experience.</p></div>
  <Link className="salon-button salon-button-bright" href={consultationHref}>Try AI consultation <ArrowRight size={15} aria-hidden="true" /></Link>
</section>
<section className="salon-appointment-banner" aria-label="Make time for yourself">
        <FlowerMark className="salon-banner-flower" />
        <div className="salon-banner-copy"><p className="salon-eyebrow">THIS IS YOUR SIGN TO SLOW DOWN</p><h2>Your calendar called.<br />It’s time for a little <em>you.</em></h2><p>Make room for the things that make you feel good.</p></div>
        <Link className="salon-button salon-button-bright" href="/booking">Let’s make it a date <span aria-hidden="true">→</span></Link>
      </section>

      <section className="salon-story salon-section" aria-labelledby="salon-story-title">
        <div className="salon-story-visual">
          <div className="salon-story-photo-main"><img src="/shop/andreas-reception-overview.jpg" alt="Andrea's reception, lounge, and floral salon interior" loading="lazy" /></div>
          <div className="salon-story-photo-detail"><img src="/shop/andreas-treatment-room.jpg" alt="A treatment room inside Andrea's salon" loading="lazy" /></div>
          <div className="salon-story-tag"><FlowerMark /><span>Beauty, with a personal touch.</span></div>
        </div>
        <div className="salon-story-copy"><p className="salon-eyebrow salon-eyebrow-gold">A LITTLE MORE ABOUT US</p><h2 id="salon-story-title">More than a salon.<br /><em>Your little happy place.</em></h2><p>Andrea&apos;s Aesthetic &amp; Wellness Hub welcomes everyone with accessible care, signature treatments, and a skilled team.</p><p className="salon-story-signoff">A little care. A lot of heart. <FlowerMark /></p><Link className="salon-text-link salon-story-link" href="/story">Discover Andrea’s way <span aria-hidden="true">→</span></Link></div>
      </section>

      <section className="salon-visit" aria-labelledby="salon-visit-title">
        <div className="salon-visit-inner">
          <div className="salon-visit-intro"><p className="salon-eyebrow salon-eyebrow-gold">YOUR NEXT GOOD DAY STARTS HERE</p><h2 id="salon-visit-title">We saved a little<br />space <em>for you.</em></h2><Link className="salon-button salon-button-dark" href="/booking">Plan your visit <span aria-hidden="true">→</span></Link></div>
          <div className="salon-visit-photo"><img src="/shop/andreas-reception.jpg" alt="Andrea's salon welcome area and reception" loading="lazy" /></div>
          <div className="salon-visit-details"><div className="salon-visit-detail"><span className="salon-detail-icon" aria-hidden="true">⌖</span><div><strong>Find your happy place</strong><p>Guerra Building, Governor Panotes Ave.<br />Brgy. VIII, Daet, Camarines Norte<br />Across from Daet Elementary School</p><Link href="/visit#directions">Get directions <span aria-hidden="true">↗</span></Link></div></div><div className="salon-visit-detail"><span className="salon-detail-icon" aria-hidden="true">◷</span><div><strong>Time for a little you</strong><p>Monday – Saturday · 9:00 AM – 8:00 PM<br />Sunday · 10:00 AM – 6:00 PM</p></div></div></div>
        </div>
      </section>
    </>
  );
}
