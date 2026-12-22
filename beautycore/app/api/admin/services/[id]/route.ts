import { businessDependencies } from "@/lib/business/server";
import { BusinessError, mutationOrigin } from "@/lib/business/core";

export const dynamic = "force-dynamic";
const PRICE_LABEL = /^(?:(?:Mula\s+)?(?:₱\s*)?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?|Libre|Konsultasyon|Price to be confirmed)$/i;

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await businessDependencies.actor();
  if (!actor || actor.role !== "admin") return Response.json({ error: "Admins only." }, { status: 403 });
  try { mutationOrigin(request, businessDependencies.publicOrigin); }
  catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Same-origin request required." }, { status: error instanceof BusinessError ? error.status : 403 }); }
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (typeof body?.price !== "string" || body.price.length > 60 || !PRICE_LABEL.test(body.price.trim())) {
      return Response.json({ error: "Enter a valid peso price, starting price, or consultation label." }, { status: 400 });
    }
    const service = await businessDependencies.store.updateServicePrice(id, body.price.trim());
    if (!service) return Response.json({ error: "Service not found." }, { status: 404 });
    return Response.json({ service }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The service price could not be saved." }, { status: 400 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await businessDependencies.actor();
  if (!actor || actor.role !== "admin") return Response.json({ error: "Admins only." }, { status: 403 });
  try { mutationOrigin(request, businessDependencies.publicOrigin); }
  catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Same-origin request required." }, { status: error instanceof BusinessError ? error.status : 403 }); }
  try {
    const { id } = await context.params;
    const service = await businessDependencies.store.deactivateService(id);
    if (!service) return Response.json({ error: "Service not found." }, { status: 404 });
    return Response.json({ service }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The service could not be removed." }, { status: 400 });
  }
}
