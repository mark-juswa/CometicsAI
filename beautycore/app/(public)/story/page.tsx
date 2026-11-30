import type { Metadata } from 'next';
import Link from 'next/link';
import { FlowerMark } from '@/components/salon-public-frame';

export const metadata: Metadata = {
  title: "Our Story | Andrea's Aesthetic & Wellness Hub",
  description: "Meet the beauty experts and modern treatments at Andrea's Aesthetic & Wellness Hub in Daet.",
};

export default function StoryPage() {
  return (
    <>
      <section className="salon-story-hero salon-interior-hero" aria-labelledby="story-title">
        <p className="salon-eyebrow salon-eyebrow-gold">02 <span className="salon-eyebrow-divider">|</span> THE ANDREA&apos;S WAY</p>
        <h1 id="story-title">More than a salon.<br /><em>Your little happy place.</em></h1>
        <p>A considered space for beauty, thoughtful care, and a moment to feel like yourself.</p>
      </section>

      <section className="salon-story salon-section" aria-labelledby="story-philosophy-title">
        <div className="salon-story-visual">
          <div className="salon-story-photo-main"><img src="/shop/andreas-reception-overview.jpg" alt="Andrea's welcome lounge and reception" /></div>
          <div className="salon-story-photo-detail"><img src="/shop/andreas-treatment-room.jpg" alt="A treatment room inside Andrea's salon" /></div>
          <div className="salon-story-tag"><FlowerMark /><span>A little care. A lot of heart.</span></div>
        </div>
        <div className="salon-story-copy">
          <p className="salon-eyebrow salon-eyebrow-gold">A PHILOSOPHY OF CARE</p>
          <h2 id="story-philosophy-title">A little more time.<br /><em>A little more you.</em></h2>
          <p>Andrea&apos;s Aesthetic &amp; Wellness Hub brings together a group of beauty experts for people who want more from self-care. Beauty should feel welcoming and accessible, regardless of gender or budget.</p>
          <p>With signature treatments and special packages, quality products, modern beautification technology, and a skilled team, we help guests reconnect with mind, body, and soul. We take pride in being one of the Bicol Region&apos;s most up-to-date beauty hubs.</p>
          <p className="salon-story-signoff">Thoughtful beauty, at your pace. <FlowerMark /></p>
          <Link className="salon-text-link salon-story-link" href="/services">Browse the service menu <span aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section className="salon-care-standards" aria-labelledby="care-title">
        <div className="salon-care-standards-inner">
          <p className="salon-eyebrow salon-eyebrow-gold">HOW WE THINK ABOUT CARE</p>
          <h2 id="care-title">Good care starts with <em>listening.</em></h2>
          <p>Share your preferences, sensitivities, and the result you have in mind before choosing a treatment. Ask the team about products, preparation, and aftercare so you can decide what feels right for you.</p>
          <Link className="salon-text-link salon-story-link" href="/booking">Plan a visit <span aria-hidden="true">→</span></Link>
        </div>
        <FlowerMark className="salon-care-standards-flower" />
      </section>

      <section className="salon-story-gallery salon-section" aria-labelledby="story-gallery-title">
        <div className="salon-section-heading">
          <div><p className="salon-eyebrow salon-eyebrow-gold">A LOOK AROUND</p><h2 id="story-gallery-title">The feeling of <em>slowing down.</em></h2></div>
          <p>A few real details from the spaces where Andrea&apos;s team welcomes and cares for guests.</p>
        </div>
        <div className="salon-story-gallery-grid">
          <figure className="salon-gallery-photo salon-gallery-photo-tall"><img src="/shop/andreas-treatment-corridor.jpg" alt="A treatment corridor inside Andrea's salon" loading="lazy" /><figcaption>Room to pause</figcaption></figure>
          <figure className="salon-gallery-photo"><img src="/shop/andreas-beauty-bar.jpg" alt="The salon beauty bar and nail display" loading="lazy" /><figcaption>Little details</figcaption></figure>
          <figure className="salon-gallery-photo"><img src="/shop/andreas-training-display.jpg" alt="Certificates and product displays at Andrea's salon" loading="lazy" /><figcaption>Care and experience</figcaption></figure>
        </div>
      </section>

      <section className="salon-appointment-banner salon-menu-cta">
        <div className="salon-banner-copy"><p className="salon-eyebrow">WHEN YOU&apos;RE READY</p><h2>We saved a little space <em>for you.</em></h2><p>Come by and find your own feel-good ritual.</p></div>
        <Link className="salon-button salon-button-bright" href="/booking">Book an appointment <span aria-hidden="true">→</span></Link>
      </section>
    </>
  );
}
