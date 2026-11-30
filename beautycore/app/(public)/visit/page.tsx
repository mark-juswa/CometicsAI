import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: "Visit Us | Andrea's Aesthetic & Wellness Hub",
  description: "Visit Andrea's Aesthetic & Wellness Hub at Guerra Building on Governor Panotes Avenue in Daet, Camarines Norte.",
};

const address = 'Guerra Building, Governor Panotes Ave., Brgy. VIII, Daet, Camarines Norte (in front of Daet Elementary School)';
const mapSearch = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
const email = 'Andrea@gmail.com';
const phone = '+63 945 519 5940';

export default function VisitPage() {
  return (
    <>
      <section className="salon-visit-hero" aria-labelledby="visit-title">
        <div>
          <p className="salon-eyebrow salon-eyebrow-gold">YOUR NEXT GOOD DAY STARTS HERE</p>
          <h1 id="visit-title">We saved a little<br />space <em>for you.</em></h1>
          <p>Find us in Daet, take a look around, and get in touch when you&apos;re ready to plan a visit.</p>
          <Link className="salon-button salon-button-dark" href="/booking">Book an appointment <span aria-hidden="true">→</span></Link>
        </div>
        <div className="salon-visit-hero-photo"><img src="/shop/andreas-reception.jpg" alt="Welcome reception inside Andrea's salon" /><span>Andrea&apos;s Aesthetic &amp; Wellness Hub · Daet</span></div>
      </section>

      <section className="salon-visit-info" id="contact" aria-label="Location, hours, and contact">
        <div className="salon-visit-info-inner">
          <article className="salon-visit-info-card"><span className="salon-eyebrow salon-eyebrow-gold">FIND YOUR HAPPY PLACE</span><h2>Come say hello.</h2><p>{address}</p><a className="salon-text-link salon-story-link" href={mapSearch} target="_blank" rel="noreferrer">Get directions <span aria-hidden="true">↗</span></a></article>
          <article className="salon-visit-info-card"><span className="salon-eyebrow salon-eyebrow-gold">TIME FOR A LITTLE YOU</span><h2>Opening hours</h2><dl className="salon-hours"><div><dt>Monday – Saturday</dt><dd>9:00 AM – 8:00 PM</dd></div><div><dt>Sunday</dt><dd>10:00 AM – 6:00 PM</dd></div></dl></article>
          <article className="salon-visit-info-card"><span className="salon-eyebrow salon-eyebrow-gold">LET&apos;S PLAN YOUR VISIT</span><h2>Ask us directly.</h2><p>Call or email us with questions about treatments, timing, or getting here.</p><p className="salon-visit-contact-lines"><a href={`mailto:${email}`}>{email}</a><a href="tel:+639455195940">{phone}</a></p><Link className="salon-text-link salon-story-link" href="/booking">Book online <span aria-hidden="true">→</span></Link></article>
        </div>
      </section>

      <section className="salon-visit-map-section salon-section" id="directions" aria-labelledby="map-title">
        <div className="salon-section-heading"><div><p className="salon-eyebrow salon-eyebrow-gold">GOVERNOR PANOTES AVE. · DAET</p><h2 id="map-title">A little easier to <em>find.</em></h2></div><p>We are across from Daet Elementary School. Check the route before you set off.</p></div>
        <div className="salon-map-frame"><iframe title={"Map search for " + address} src={"https://www.google.com/maps?q=" + encodeURIComponent(address) + "&output=embed"} loading="lazy" referrerPolicy="no-referrer-when-downgrade" /><a href={mapSearch} target="_blank" rel="noreferrer">Open in Google Maps <span aria-hidden="true">↗</span></a></div>
      </section>

      <section className="salon-visit-gallery" aria-label="A glimpse inside the salon">
        <div className="salon-visit-gallery-inner">
          <div className="salon-visit-gallery-copy"><p className="salon-eyebrow salon-eyebrow-gold">BEFORE YOU ARRIVE</p><h2>A glimpse of your <em>happy place.</em></h2><p>Real views of the reception, treatment area, and details you&apos;ll find at the salon.</p></div>
          <figure><img src="/shop/andreas-reception-overview.jpg" alt="Andrea's salon reception and lounge" loading="lazy" /><figcaption>Reception and lounge</figcaption></figure>
          <figure><img src="/shop/andreas-treatment-corridor.jpg" alt="A treatment corridor at Andrea's salon" loading="lazy" /><figcaption>Treatment area</figcaption></figure>
        </div>
      </section>
    </>
  );
}
