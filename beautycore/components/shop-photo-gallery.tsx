"use client";

import { useEffect, useRef, useState } from "react";

const shopPhotos = [
  {
    src: "/shop/andreas-reception.jpg",
    alt: "Andrea’s salon reception with its floral wall, purple lounge, and welcome desk",
    title: "A warm welcome",
  },
  {
    src: "/shop/andreas-treatment-room.jpg",
    alt: "Inside Andrea’s treatment room, with beauty equipment and a calming purple interior",
    title: "Your treatment space",
  },
  {
    src: "/shop/andreas-beauty-bar.jpg",
    alt: "Andrea’s beauty bar and colorful nail polish display",
    title: "Little details, chosen with care",
  },
  {
    src: "/shop/andreas-treatment-corridor.jpg",
    alt: "A look down the salon’s treatment area, with colorful curtains and beauty equipment",
    title: "Our treatment rooms",
  },
  {
    src: "/shop/andreas-product-display.jpg",
    alt: "A colorful display of products and flowers inside Andrea’s salon",
    title: "Beauty essentials",
  },
  {
    src: "/shop/andreas-reception-overview.jpg",
    alt: "A wider view of Andrea’s reception, product shelves, and purple lounge",
    title: "A peek around the salon",
  },
  {
    src: "/shop/andreas-training-display.jpg",
    alt: "Certificates and product displays at Andrea’s salon",
    title: "Care backed by experience",
  },
];

export function ShopPhotoGallery() {
  const [activePhoto, setActivePhoto] = useState<(typeof shopPhotos)[number] | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!activePhoto) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActivePhoto(null);
      } else if (event.key === "Tab") {
        event.preventDefault();
        closeButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [activePhoto]);

  return (
    <>
      <div className="salon-shop-grid">
        {shopPhotos.map((photo, index) => (
          <button
            className={index === 0 ? "salon-shop-photo salon-shop-photo-main" : "salon-shop-photo"}
            key={photo.src}
            type="button"
            onClick={() => setActivePhoto(photo)}
            aria-label={`Preview photo: ${photo.title}`}
          >
            <img src={photo.src} alt={photo.alt} loading="lazy" />
            <span className="salon-shop-photo-caption">
              <span>{String(index + 1).padStart(2, "0")}</span>
              <strong>{photo.title}</strong>
            </span>
          </button>
        ))}
      </div>

      {activePhoto && (
        <div
          className="salon-photo-lightbox-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setActivePhoto(null);
          }}
        >
          <section className="salon-photo-lightbox" role="dialog" aria-modal="true" aria-label="Shop photo preview">
            <button
              className="salon-photo-lightbox-close"
              ref={closeButtonRef}
              type="button"
              onClick={() => setActivePhoto(null)}
              aria-label="Close photo preview"
            >
              <span aria-hidden="true">×</span>
            </button>
            <img src={activePhoto.src} alt={activePhoto.alt} />
            <p>{activePhoto.title}</p>
          </section>
        </div>
      )}
    </>
  );
}
