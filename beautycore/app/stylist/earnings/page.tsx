import { CommissionReport } from "@/components/commission-report";
import { PortalWorkspace } from "@/components/portal-workspace";
import { Wallet } from "lucide-react";

export default function StylistEarningsPage() {
  return (
    <PortalWorkspace className="stylist-earnings-workspace">
      <header className="portal-hero">
        <div>
          <p className="portal-eyebrow">Your completed work</p>
          <h1>Earnings</h1>
          <p>
            View your service history and commission. Choose a period to review
            or export your earnings report.
          </p>
        </div>
        <div
          className="flex h-16 w-16 items-center justify-center rounded-2xl border border-gold/25 bg-gold/5 text-gold"
          aria-hidden="true"
        >
          <Wallet size={28} />
        </div>
      </header>
      <CommissionReport scope="stylist" />
    </PortalWorkspace>
  );
}
