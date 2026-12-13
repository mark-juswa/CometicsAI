import { PRODUCT_UNITS, type ProductUsage } from './workflow-types';
import { wholeStockUnit } from './stock-quantity';
import { allServices, parsePrice, serviceDurationMinutes } from '../services';
import {
  Actor,
  BusinessError,
  PRIVATE,
  MAX_SAVE_BODY,
  boundedJson,
  day,
  fail,
  featureToType,
  id,
  mutationOrigin,
  paging,
  object,
  salonDay,
  validateLook,
} from './core';
import { BusinessStore, Settings, clientAppointment, lookView } from './store';
import { revenueWindow } from './revenue-periods';
export type Dependencies = {
  actor: () => Promise<Actor | null>;
  store: BusinessStore;
  settings: Settings;
  publicOrigin?: string;
  now?: () => number;
};
const statuses = ['pending', 'confirmed', 'in_progress', 'completed', 'no_show', 'cancelled'];
function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: PRIVATE });
}
async function user(request: Request, deps: Dependencies) {
  const actor = await deps.actor();
  if (!actor) fail('Sign in to continue.', 401);
  if (request.method !== 'GET') mutationOrigin(request, deps.publicOrigin);
  return actor;
}
async function controlled(action: () => Promise<Response>) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof BusinessError) return json({ error: error.message }, error.status);
    if (object(error) && ['23P01','23514','23503'].includes(String(error.code)))
      return json({ error: 'The appointment conflicts with availability, an existing booking, or recorded payments. Reload and check its details.' },409);
    return json({ error: 'This feature is temporarily unavailable. Please try again.' }, 503);
  }
}
let savesInFlight = 0;
async function boundedSave(action: () => Promise<Response>) {
  if (savesInFlight >= 2) fail('Other previews are being saved. Please try again shortly.', 429);
  savesInFlight++;
  try {
    return await action();
  } finally {
    savesInFlight--;
  }
}
function enabled(deps: Dependencies) {
  if (!deps.settings.enabled)
    fail('Saved looks are not enabled yet. Your preview is still available to download.', 503);
}
function dateInput(value: unknown, future = false, now = Date.now()): string {
  if (
    typeof value !== 'string' ||
    !/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    fail('Choose a valid date and time with a timezone.');
  day(value.slice(0, 10));
  if (future && Date.parse(value) <= now) fail('Choose a future date and time.');
  return new Date(value).toISOString();
}
function price(value: unknown) {
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 100000000)
    fail('Enter a nonnegative whole-peso amount.');
  return value;
}
function notes(value: unknown) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > 1000)
    fail('Notes must be no more than 1000 characters.');
  return value.trim() || null;
}
async function saveResult(
  owner: string,
  input: Parameters<BusinessStore['save']>[1],
  deps: Dependencies,
) {
  const result = await deps.store.save(owner, input, deps.settings);
  if (result.outcome === 'client_limit')
    fail(
      `You can keep up to ${deps.settings.clientLimit} saved looks. Remove a saved look before adding another.`,
      409,
    );
  if (result.outcome === 'storage_limit')
    fail('Saved image storage is full. Your preview is still available to download.', 507);
  if (typeof result.look_id !== 'string') fail('The preview was not saved.', 503);
  const row = await deps.store.getLook(result.look_id, owner);
  if (!row) fail('The saved look could not be read.', 503);
  return json({ look: lookView(row) }, result.outcome === 'created' ? 201 : 200);
}
export function savedLooks(
  request: Request,
  identity: string | undefined,
  image: boolean,
  deps: Dependencies,
): Promise<Response> {
  return controlled(async () => {
    const actor = await user(request, deps);
    enabled(deps);
    if (identity) id(identity);
    if (image) {
      if (request.method !== 'GET' || !identity) fail('Operation not found.', 404);
      const row = await deps.store.authorizedImage(identity, actor);
      if (!row || typeof row.image !== 'string') fail('Look not found.', 404);
      const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(row.image);
      if (!match) fail('Image is unavailable.', 404);
      return new Response(Buffer.from(match[2], 'base64'), {
        headers: {
          ...PRIVATE,
          'Content-Type': match[1],
          'Content-Disposition': new URL(request.url).searchParams.get('download') === '1'
            ? `attachment; filename="andreas-${identity}.${match[1] === 'image/jpeg' ? 'jpg' : 'png'}"` : 'inline',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin',
        },
      });
    }
    if (actor.role !== 'client') fail('Client access is required.', 403);
    if (!identity && request.method === 'GET') {
      const params = new URL(request.url).searchParams;
      const { page, offset } = paging(params);
      const feature = params.get('feature');
      const type = feature ? featureToType(feature) : null;
      const keyword = (params.get('q') ?? '').trim().slice(0, 100);
      const from = params.has('from') ? day(params.get('from')) : null;
      const to = params.has('to') ? day(params.get('to')) : null;
      if (from && to && from > to) fail('The end date must be after the start date.');
      return json({
        ...(await deps.store.listLooks(actor.id, type, offset, from, to, keyword)),
        page,
        pageSize: 12,
        clientLimit: deps.settings.clientLimit,
      });
    }
    if (!identity && request.method === 'POST')
      return boundedSave(async () =>
        saveResult(actor.id, await validateLook(await boundedJson(request, MAX_SAVE_BODY)), deps),
      );
    if (!identity) fail('Operation not found.', 404);
    const row = await deps.store.getLook(identity, actor.id);
    if (!row) fail('Look not found.', 404);
    if (request.method === 'GET') {
      if (!row.savedAt) fail('Look is no longer saved.', 404);
      return json({ look: {...lookView(row), bookingService: await deps.store.bookingService(row.styleType==='hair'?'hairstyle':row.styleType==='nail'?'nails':'makeup',String(row.styleId))} });
    }
    if (request.method === 'PATCH') {
      const body = await boundedJson(request);
      if (Object.keys(body).length !== 1 || typeof body.saved !== 'boolean')
        fail('Choose saved or removed.');
      if (body.saved) {
        const data = await deps.store.ownImage(identity, actor.id);
        if (!data) fail('Look not found.', 404);
        return saveResult(
          actor.id,
          {
            styleType: String(row.styleType),
            styleId: String(row.styleId),
            styleName: String(row.styleName),
            imageUrl: String(data.image),
            hash: String(row.resultHash),
            imageBytes: Number(row.imageBytes),
            sourceKind: String(row.sourceKind),
            lookDetails: row.lookDetails as import('./look-information').LookDetails | null,
          },
          deps,
        );
      }
      await deps.store.hideLook(identity, actor.id);
      return json({ removed: true });
    }
    return fail('Operation not found.', 404);
  });
}
export function bookingApi(
  request: Request,
  identity: string | undefined,
  deps: Dependencies,
): Promise<Response> {
  return controlled(async () => {
    const actor = await user(request, deps);
    if (identity) id(identity);
    await deps.store.processNoShows();
    if (!identity && request.method === 'GET')
      return json({
        appointments: await deps.store.appointments(
          actor,
          new URL(request.url).searchParams.get('upcoming') === 'true',
        ),
      });
    if (!identity && request.method === 'POST') {
      if (actor.role === 'stylist') fail('Only customers and administrators can create bookings.',403);
      const body = await boundedJson(request);
      const allowed = [
        'serviceId',
        'serviceName',
        'serviceType',
        'appointmentDate',
        'stylistId',
        'totalPrice',
        'notes',
        'lookId',
        'clientId',
        'promoId',
      ];
      if (Object.keys(body).some((k) => !allowed.includes(k))) fail('Unexpected booking field.');
      const service = (await deps.store.serviceCatalog()).find(s => body.serviceId ? s.id === body.serviceId : s.name === body.serviceName && s.serviceType === body.serviceType) as unknown as (typeof allServices[number] & {id:string}) | undefined;
      if (!service) fail('Choose a service from the salon catalog.');
      const owner = actor.role === 'client' ? actor.id : id(body.clientId);
      if (actor.role === 'client' && body.clientId !== undefined && body.clientId !== actor.id)
        fail('You can only book for yourself.', 403);
      const client = await deps.store.currentUser(owner);
      if (!client || client.role !== 'client') fail('Choose a valid client.');
      const date = dateInput(body.appointmentDate, true, deps.now?.());
      const stylist = body.stylistId ? id(body.stylistId) : null;
      if (actor.role === 'client' && !stylist)
        fail('Select an aesthetician to continue booking.');
      if (stylist && (await deps.store.currentUser(stylist))?.role !== 'stylist')
        fail('Choose an available aesthetician.');
      const lookId = body.lookId ? id(body.lookId) : null;
      if (lookId) {
        if (actor.role !== 'client') fail('Only the customer can submit a saved look with a new booking.',403);
        enabled(deps);
        const look = await deps.store.getLook(lookId, owner);
        if (!look || !look.savedAt) fail('Choose one of this client’s saved looks.', 404);
        if (look.styleType !== service.serviceType)
          fail('Choose a service that matches the selected look.');
      }
      const amount =
        actor.role === 'admin' && body.totalPrice !== undefined
          ? price(body.totalPrice)
          : parsePrice(service.price);
      let finalAmount = amount;
      let bookingNotes = notes(body.notes);
      if (body.promoId !== undefined) {
        const promoId = id(body.promoId);
        const promotion = await deps.store.activePromotionForService(promoId, service.id);
        if (!promotion) fail('That offer has expired or does not apply to this treatment.', 409);
        const baseAmount = parsePrice(service.price);
        if (baseAmount === null) fail('This service needs a confirmed price before an offer can be applied.');
        const value = Number(promotion.discountValue);
        const discount = promotion.discountType === 'percent'
          ? Math.round(baseAmount * value / 100)
          : Math.round(value);
        finalAmount = Math.max(0, baseAmount - discount);
        const discountLabel = promotion.discountType === 'percent'
          ? `${value}% off`
          : `₱${discount} off`;
        bookingNotes = [bookingNotes, `Applied promotion: ${promotion.title} (${discountLabel}; reference ${promoId}).`]
          .filter(Boolean)
          .join('\n')
          .slice(0, 1000);
      }
      const appointment = await deps.store.createAppointment({
        actorId: actor.id,
        serviceId: service.id,
        clientId: owner,
        stylistId: stylist,
        serviceName: service.name,
        serviceType: service.serviceType,
        date,
        durationMinutes: serviceDurationMinutes(service.name, service.serviceType),
        price: finalAmount,
        notes: bookingNotes,
        lookId,
      });
      if (appointment?.outcome === 'unqualified') fail('This stylist is not assigned to the selected service.', 400);
      if (appointment?.outcome === 'unavailable') fail('That stylist is no longer available at this time. Choose another time or stylist.', 409);
      if (appointment?.outcome === 'invalid_look') fail('Choose one of your saved looks that matches this service.', 404);
      if (appointment?.outcome !== 'created' || typeof appointment.appointment_id !== 'string')
        fail('The booking details could not be validated.', 409);
      const recorded = await deps.store.appointment(appointment.appointment_id,actor);
      return json({ appointment: { id: appointment.appointment_id, status: recorded?.status } }, 201);
    }
    if (!identity) fail('Operation not found.', 404);
    const row = await deps.store.appointment(identity, actor);
    if (!row) fail('Appointment not found.', 404);
    if (request.method === 'GET') return json({ appointment: actor.role === 'client' ? clientAppointment(row) : row });
    if (request.method === 'DELETE') {
      if (actor.role !== 'admin') fail('Admin access is required.', 403);
      if (['completed','no_show','in_progress'].includes(String(row.status))) fail('Service history cannot be deleted.', 409);
      if (!(await deps.store.deleteAppointment(identity)))
        fail('The appointment changed. Reload the page.', 409);
      return json({ success: true });
    }
    if (request.method !== 'PATCH') fail('Operation not found.', 404);
    const body = await boundedJson(request);
    const allowed =
      actor.role === 'client'
        ? ['status']
        : actor.role === 'stylist'
          ? ['status', 'notes', 'appointmentDate']
          : ['status', 'notes', 'appointmentDate', 'stylistId', 'totalPrice'];
    if (!Object.keys(body).length || Object.keys(body).some((k) => !allowed.includes(k)))
      fail('These appointment details cannot be changed.', 403);
    if (body.status === 'completed') {
      if (actor.role === 'client')
        fail('Only the assigned stylist or an admin can complete a service.', 403);
      if (Object.keys(body).length !== 1)
        fail('Complete the service separately from other changes.');
      return completeResult(identity, actor, [], deps);
    }
    if (actor.role === 'client' && ['completed', 'cancelled', 'no_show'].includes(String(row.status)))
      fail('Only an active booking can be cancelled.', 403);
    if (
      ['completed', 'cancelled'].includes(String(row.status)) &&
      !(
        row.status === 'completed' &&
        actor.role === 'admin' &&
        Object.keys(body).every((key) => ['totalPrice', 'notes'].includes(key))
      )
    )
      fail('This appointment is closed. Its status and assignment cannot be changed.', 409);
    if(actor.role==='client'&&row.status==='in_progress')fail('A running service can only be stopped by the assigned stylist or an administrator.',403);
    if(['in_progress','no_show'].includes(String(body.status)))fail('Use the service controls to update this status.',409);
    const update: Record<string, unknown> = {};
    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !statuses.includes(body.status))
        fail('Invalid status.');
      if (
        actor.role === 'client' &&
        (body.status !== 'cancelled' || ['completed', 'cancelled'].includes(String(row.status)))
      )
        fail('Only an active booking can be cancelled.', 403);
      update.status = body.status;
    }
    if (body.notes !== undefined) update.notes = notes(body.notes);
    if (body.appointmentDate !== undefined)
      update.appointmentDate = dateInput(body.appointmentDate);
    if (body.totalPrice !== undefined) update.totalPrice = price(body.totalPrice);
    if (body.stylistId !== undefined) {
      const stylist = body.stylistId === null ? null : id(body.stylistId);
      if (stylist && stylist !== row.stylistId && (await deps.store.currentUser(stylist))?.role !== 'stylist')
        fail('Choose a valid stylist.');
      if (stylist && stylist !== row.stylistId && !(await deps.store.isQualifiedStylist(stylist, String(row.serviceType))))
        fail('This stylist is not assigned to the selected service.', 400);
      update.stylistId = stylist;
    }
    const finalStylist = Object.hasOwn(update, 'stylistId')
      ? (update.stylistId as string | null)
      : (row.stylistId as string | null);
    const finalDate = (update.appointmentDate as string | undefined) ?? new Date(row.appointmentDate as string).toISOString();
    const assignmentChanged = finalStylist !== row.stylistId || new Date(finalDate).getTime() !== new Date(row.appointmentDate as string).getTime();
    if (finalStylist && assignmentChanged &&
      !(await deps.store.isAvailable(finalStylist, finalDate, Number(row.durationMinutes ?? 60), identity)))
      fail('That stylist is no longer available at this time. Choose another time or stylist.', 409);
    const result = await deps.store.updateAppointment(identity, actor, update);
    if (!result) fail('Appointment assignment changed. Reload the page.', 409);
    return json({ appointment: result });
  });
}
export function dailyServices(request: Request, deps: Dependencies): Promise<Response> {
  return controlled(async () => {
    const actor = await user(request, deps);
    if (actor.role !== 'admin') fail('Admin access is required.', 403);
    if (request.method !== 'GET') fail('Operation not found.', 404);
    const params = new URL(request.url).searchParams;
    const from = day(params.get('from') ?? salonDay());
    const to = day(params.get('to') ?? from);
    const span = (Date.parse(to) - Date.parse(from)) / 86400000;
    if (span < 0 || span > 30) fail('Choose a date range of up to 31 days.');
    const stylist = params.get('stylist');
    if (stylist && stylist !== 'unassigned') id(stylist);
    const status = params.get('status') ?? 'all';
    if (status !== 'all' && !statuses.includes(status)) fail('Invalid appointment status.');
    const { page, offset } = paging(params);
    const report = await deps.store.daily(from, to, stylist, status, offset);
    return json({
      ...report,
      from,
      to,
      page,
      pageSize: 12,
      timeZone: 'Asia/Manila',
      dateBasis: 'Scheduled service date',
      amountBasis: 'Recorded completed-service amount',
    });
  });
}

function shortText(value: unknown, label: string, max: number, required = false) {
  if (value === undefined || value === null || value === '') {
    if (required) fail(`${label} is required.`);
    return null;
  }
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim()))
    fail(`Enter a valid ${label.toLowerCase()} (up to ${max} characters).`);
  return value.trim() || null;
}
function measured(value: unknown, label: string, decimals: number, positive: boolean) {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value > 1000000 ||
    (positive ? value <= 0 : value < 0) ||
    Math.abs(value * 10 ** decimals - Math.round(value * 10 ** decimals)) > 0.00001
  )
    fail(`Enter a valid ${label} with at most ${decimals} decimal places.`);
  return value;
}
function productsInput(value: unknown): ProductUsage[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 50) fail('Record up to 50 products.');
  return value.map((item) => {
    if (
      !object(item) ||
      Object.keys(item).some(
        (key) =>
          !['inventoryId', 'batchId', 'productName', 'brand', 'quantity', 'unit', 'unitCost', 'consumeStock', 'adjustmentReason'].includes(key),
      )
    )
      fail('Invalid product record.');
    const quantity = measured(item.quantity, 'quantity', 3, false);
    const unitCost = measured(item.unitCost, 'cost per unit', 2, false);
    const unit = shortText(item.unit, 'Unit', 32);
    if (unit && wholeStockUnit(unit) && quantity !== null && !Number.isInteger(quantity))
      fail('Enter a whole quantity for this stock unit. Enter 1 to deduct one piece.');
    if (unit && !(PRODUCT_UNITS as readonly string[]).includes(unit))
      fail('Choose a supported measurement unit.');
    if (quantity !== null && !unit) fail('Choose the unit for the recorded quantity.');
    if (unitCost !== null && (quantity === null || !unit))
      fail('A material cost needs a quantity and its matching unit.');
    return {
      consumeStock: item.consumeStock===true,
      adjustmentReason: shortText(item.adjustmentReason,'Quantity adjustment reason',1000),
      inventoryId: item.inventoryId ? id(item.inventoryId) : null,
      batchId: item.batchId ? id(item.batchId) : null,
      productName: shortText(item.productName, 'Product name', 255, true)!,
      brand: shortText(item.brand, 'Brand', 120),
      quantity,
      unit,
      unitCost,
    };
  });
}
async function completeResult(
  identity: string,
  actor: Actor,
  products: ProductUsage[],
  deps: Dependencies,
) {
  const appointment = await deps.store.appointment(identity, actor);
  if (!appointment) fail('Appointment not found.', 404);
  if (appointment.status === 'pending' || appointment.status === 'confirmed')
    fail('Start Service before marking this appointment complete.', 409);
  let result;
  try{result=await deps.store.complete(identity, actor, products);}catch(cause){
    const error=cause as {code?:string;message?:string};
    if(error.code==='22023'&&/whole_stock_quantity/.test(error.message??''))fail('Enter whole quantities for count-based stock units. Enter 1 to deduct one piece.',400);
    if(error.code==='22023'&&/unit_mismatch|quantity_precision/.test(error.message??''))fail('Use compatible stock units and a quantity that converts to at most three decimals.',400);
    if(error.code==='23514'&&/insufficient_stock|product_unavailable/.test(error.message??''))fail('A required product is unavailable or has insufficient stock. No completion or stock changes were saved.',409);
    throw cause;
  }
  const inventoryErrors:Record<string,string>={equipment_not_consumable:'Reusable equipment cannot be reported as a used-up supply.',inventory_shortage:'Service cannot be completed: a configured product or tool is unavailable, expired, inactive or below the required quantity. Ask an administrator to replenish stock or review the shortage policy.',adjustment_reason:'Explain any change from the configured product quantity.',duplicate_product:'List each inventory product only once.',invalid_quantity:'Enter an actual quantity and its matching unit.',batch_required:'Choose the exact batch used for each inventory product.',batch_product_mismatch:'The selected batch does not belong to this product.',batch_expired:'Expired batches cannot be consumed.',batch_insufficient:'The selected batch does not have enough available stock.'};
  if(inventoryErrors[String(result.outcome)])fail(inventoryErrors[String(result.outcome)],409);
  if (result.outcome === 'not_found') fail('Appointment not found.', 404);
  if (result.outcome === 'terminal') fail('A cancelled appointment cannot be completed.', 409);
  if (result.outcome === 'unassigned')
    fail('Assign a stylist before completing this service.', 409);
  if (result.outcome === 'invalid_product')
    fail(
      'An inventory product is no longer available. Reload or record it as an unlisted product.',
      409,
    );
  return json({
    appointment: await deps.store.appointment(identity, actor),
    alreadyCompleted: result.outcome === 'existing',
  });
}
export function completeAppointment(request: Request, identity: string, deps: Dependencies) {
  return controlled(async () => {
    const actor = await user(request, deps);
    if (actor.role === 'client') fail('Stylist or admin access is required.', 403);
    if (request.method !== 'POST') fail('Operation not found.', 404);
    id(identity);
    const body = await boundedJson(request,256*1024);
    if (Object.keys(body).some((key) => key !== 'products')) fail('Unexpected completion field.');
    return completeResult(identity, actor, productsInput(body.products), deps);
  });
}
export function appointmentReview(request: Request, identity: string, deps: Dependencies) {
  return controlled(async () => {
    const actor = await user(request, deps);
    if (actor.role !== 'client') fail('Client access is required.', 403);
    if (request.method !== 'POST') fail('Operation not found.', 404);
    id(identity);
    const body = await boundedJson(request);
    if (
      Object.keys(body).some((key) => !['rating', 'comment'].includes(key)) ||
      typeof body.rating !== 'number' ||
      !Number.isInteger(body.rating) ||
      body.rating < 1 ||
      body.rating > 5
    )
      fail('Choose a rating from 1 to 5.');
    const comment = shortText(body.comment, 'Review', 1000);
    const result = await deps.store.review(identity, actor, body.rating, comment);
    if (result.outcome === 'not_found') fail('Appointment not found.', 404);
    if (result.outcome === 'ineligible')
      fail('Reviews are available after a service with an assigned stylist is completed.', 409);
    if (result.outcome === 'conflict')
      fail('A review has already been submitted for this appointment.', 409);
    return json(
      { appointment: clientAppointment((await deps.store.appointment(identity, actor))!) },
      result.outcome === 'created' ? 201 : 200,
    );
  });
}
export function stylistPerformance(request: Request, deps: Dependencies) {
  return controlled(async () => {
    const actor = await user(request, deps);
    if (actor.role !== 'admin') fail('Admin access is required.', 403);
    if (request.method !== 'GET') fail('Operation not found.', 404);
    const params = new URL(request.url).searchParams;
    if(params.has('period')){
      if(params.has('from')||params.has('to'))fail('Choose either a calendar period or a custom date range.');
      let window;
      try{window=revenueWindow(params.get('period'),params.get('date')??salonDay(deps.now?new Date(deps.now()):undefined));}
      catch(cause){fail(cause instanceof Error?cause.message:'Choose a valid reporting period.');}
      return json(await deps.store.revenueReport(window));
    }
    const from = day(params.get('from') ?? salonDay());
    const to = day(params.get('to') ?? from);
    const span = (Date.parse(to) - Date.parse(from)) / 86400000;
    if (span < 0 || span > 30) fail('Choose a date range of up to 31 days.');
    return json({
      stylists: await deps.store.stylistPerformance(from, to),
      from,
      to,
      dateBasis: 'Scheduled service date (Asia/Manila)',
      amountBasis: 'Recorded completed-service amount',
    });
  });
}

export function serviceLifecycle(request:Request,identity:string,deps:Dependencies){
 return controlled(async()=>{
  const actor=await user(request,deps);id(identity);
  const appointment=await deps.store.appointment(identity,actor);if(!appointment)fail('Appointment not found.',404);
  if(request.method==='GET')return json({appointment:actor.role==='client'?clientAppointment(appointment):appointment});
  if(request.method!=='POST')fail('Operation not found.',404);
  if(actor.role!=='stylist'&&actor.role!=='admin')fail('Assigned stylist or administrator access required.',403);
  const body=await boundedJson(request);
  if(Object.keys(body).some(k=>!['action','reason','confirmed','appointmentDate'].includes(k))||!['start','arrive','no_show','cancel','other','restore'].includes(String(body.action)))fail('Choose a valid service action.');
  if(['no_show','cancel','other','restore'].includes(String(body.action))&&body.confirmed!==true)fail('Confirm the selected service outcome.');
  const reason=shortText(body.reason,'Reason',1000,['no_show','other','restore'].includes(String(body.action)));
  const date=body.appointmentDate===undefined?null:dateInput(body.appointmentDate,true,deps.now?.());
  const result=await deps.store.serviceAction(identity,actor,String(body.action),reason,date,deps.now?new Date(deps.now()).toISOString():undefined);
  if(result.outcome==='not_found')fail('Appointment not found.',404);
  if(!['updated','existing'].includes(String(result.outcome)))fail(result.outcome==='outside_window'?'Record arrival or start within 30 minutes of the scheduled start. An expired booking requires administrator restoration.':'This action is not valid for the current appointment. Refresh its details.',409);
  return json({appointment:await deps.store.appointment(identity,actor)});
 });
}
