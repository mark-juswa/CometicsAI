"use client";

import { useEffect, useState } from "react";
import type { SalonPromotion } from "@/lib/promotions";

const REFRESH_INTERVAL = 60_000;

export function useActivePromotions() {
  const [promotions, setPromotions] = useState<SalonPromotion[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;

    function refresh() {
      if (document.visibilityState !== "visible" || loading) return;
      loading = true;
      void fetch("/api/promotions/active", { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) return;
          const data: { promotions?: SalonPromotion[] } = await response.json();
          if (!controller.signal.aborted) {
            setPromotions((data.promotions ?? []).filter((offer) => Date.parse(offer.expiresAt) > Date.now()));
          }
        })
        .catch(() => {
          // Keep the last successful list during a connection failure. Expiry still applies.
        })
        .finally(() => { loading = false; });
    }

    refresh();
    const interval = window.setInterval(refresh, REFRESH_INTERVAL);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  useEffect(() => {
    if (!promotions.length) return;
    const expiresAt = Math.min(...promotions.map((offer) => Date.parse(offer.expiresAt)));
    const timeout = window.setTimeout(() => {
      const currentTime = Date.now();
      setPromotions((current) => current.filter((offer) => Date.parse(offer.expiresAt) > currentTime));
    }, Math.max(0, Math.min(expiresAt - Date.now(), REFRESH_INTERVAL)));
    return () => window.clearTimeout(timeout);
  }, [promotions]);

  return promotions;
}
