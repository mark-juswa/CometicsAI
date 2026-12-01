import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { FlowerMark } from '@/components/salon-public-frame';
import behindTheScenes from '@/public/shop/andreas-behind-the-scenes.jpg';
import receptionPortrait from '@/public/shop/andreas-reception-portrait.jpg';
import teamPhoto from '@/public/shop/andreas-team.jpg';

const storyPhotos = [
  { image: behindTheScenes, caption: 'Behind the scenes', alt: 'A group in protective gowns gathered around a treatment chair during a demonstration' },
  { image: receptionPortrait, caption: 'At the salon in Daet', alt: 'A portrait at the reception desk beneath the Andrea’s salon sign' },
  { image: teamPhoto, caption: 'The Andrea’s team', alt: 'Six members of Andrea’s Aesthetic & Wellness Clinic posing together inside the salon' },
];

export const metadata: Metadata = {
  title: "Our Story | Andrea's Aesthetic & Wellness Hub",
  description: "Meet founder Andrea Morado and explore the salon at Andrea's Aesthetic & Wellness Hub in Daet.",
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
        <figure className="salon-founder-portrait">
          <img src="/aboutpic.jpg" alt="Andrea Morado, founder and owner of Andrea’s Aesthetic & Wellness" width={1600} height={1600} />
        </figure>
        <div className="salon-story-copy">
          <p className="salon-eyebrow salon-eyebrow-gold">FOUNDER &amp; OWNER</p>
          <h2 id="story-philosophy-title">Andrea Morado</h2>
          <p>Andrea Morado founded Andrea&apos;s Aesthetic &amp; Wellness with a vision for beauty and self-care that feel welcoming and accessible to everyone, regardless of gender or budget.</p>
          <p>At her salon in Daet, Andrea and her team offer signature treatments and packages. Their approach pairs skilled hands and modern equipment with time to listen and help each guest find the care that suits them.</p>
          <p className="salon-story-signoff">Thoughtful beauty, at your pace. <FlowerMark /></p>
          <Link className="salon-text-link salon-story-link" href="/services">Browse the service menu <span aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section className="salon-story-moments salon-section" aria-labelledby="story-moments-title">
        <div className="salon-section-heading">
          <h2 id="story-moments-title">Life at <em>Andrea&apos;s.</em></h2>
        </div>
        <div className="salon-story-moments-grid">
          {storyPhotos.map(({ image, caption, alt }) => (
            <figure key={caption}>
              <Image src={image} alt={alt} sizes="(max-width: 700px) 90vw, (max-width: 1240px) 36vw, 470px" />
              <figcaption>{caption}</figcaption>
            </figure>
          ))}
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
          <div><p className="salon-eyebrow salon-eyebrow-gold">A LOOK AROUND</p><h2 id="story-gallery-title">Shop &amp; <em>interior gallery.</em></h2></div>
          <p>A few real details from the spaces where Andrea&apos;s team welcomes and cares for guests.</p>
        </div>
        <div className="salon-story-gallery-grid">
          <figure className="salon-gallery-photo salon-gallery-photo-tall"><img src="/shop/andreas-treatment-corridor.jpg" alt="A treatment corridor inside Andrea's salon" loading="lazy" /><figcaption>Room to pause</figcaption></figure>
          <figure className="salon-gallery-photo"><img src="/shop/andreas-reception-overview.jpg" alt="The salon reception and beauty bar" loading="lazy" /><figcaption>Reception &amp; beauty bar</figcaption></figure>
          <figure className="salon-gallery-photo"><img src="/shop/andreas-treatment-room.jpg" alt="Beauty equipment in a salon treatment room" loading="lazy" /><figcaption>Treatment room</figcaption></figure>
        </div>
      </section>

      <section className="salon-appointment-banner salon-menu-cta">
        <div className="salon-banner-copy"><p className="salon-eyebrow">WHEN YOU&apos;RE READY</p><h2>We saved a little space <em>for you.</em></h2><p>Come by and find your own feel-good ritual.</p></div>
        <Link className="salon-button salon-button-bright" href="/booking">Book an appointment <span aria-hidden="true">→</span></Link>
      </section>
    </>
  );
}
