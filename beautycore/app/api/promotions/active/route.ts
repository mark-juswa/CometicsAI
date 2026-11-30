import { businessDependencies } from "@/lib/business/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const promotions = await businessDependencies.store.promotions(true);
    return Response.json({ promotions }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Offers could not be loaded." }, { status: 503 });
  }
}
