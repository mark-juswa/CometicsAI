import { CommissionReport } from "@/components/commission-report";
import { PortalWorkspace } from "@/components/portal-workspace";
import "./earnings.css";

export default function StylistEarningsPage() {
  return (
    <PortalWorkspace className="stylist-earnings-workspace">
      <header className="earnings-page-intro">
        <p className="portal-eyebrow">Your completed work</p>
        <h1>My Earnings</h1>
        <p>Review your commission, completed services, and daily totals.</p>
      </header>
      <CommissionReport scope="stylist" />
    </PortalWorkspace>
  );
}
