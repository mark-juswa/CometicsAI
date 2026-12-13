import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { PGlite } from '@electric-sql/pglite';
import sharp from 'sharp';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost:3000',
  pretendToBeVisual: true,
});

for (const name of [
  'window',
  'document',
  'HTMLElement',
  'HTMLDialogElement',
  'HTMLInputElement',
  'Event',
  'MouseEvent',
  'CustomEvent',
  'StorageEvent',
  'getComputedStyle',
])
  Object.defineProperty(globalThis, name, {
    value: dom.window[name],
    configurable: true,
    writable: true,
  });
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.self = window;
globalThis.localStorage = window.localStorage;
globalThis.sessionStorage = window.sessionStorage;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.confirm = () => true;
window.matchMedia = () => ({
  matches: false,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
});
HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open');
};
const { render, screen, fireEvent, cleanup, waitFor, within } = await import('@testing-library/react');
const { AppRouterContext } =
  await import('next/dist/shared/lib/app-router-context.shared-runtime.js');
const { SearchParamsContext, PathnameContext } =
  await import('next/dist/shared/lib/hooks-client-context.shared-runtime.js');
// Node's CJS default wrapper differs from Next's bundler. Normalize the real framework exports in this DOM harness only.
for (const path of ['next/image', 'next/link']) {
  const module = await import(path + '.js');
  test.mock.module(path, { defaultExport: module.default.default ?? module.default });
}
const { AuthProvider } = await import('../context/AuthContext.tsx');
const { GenerationContext } = await import('../components/generation-provider.tsx');
const { GenerationStore } = await import('../lib/ai/generation-store.ts');
const { default: LoginForm } = await import('../app/(public)/login/login-form.tsx');
const { paymentBalances } = await import('../lib/business/payment-balances.ts');
const { inventoryApi } = await import('../lib/business/inventory.ts');
const { commissionReportApi,appointmentPricingApi } = await import('../lib/business/commission-reports.ts');
const { CommissionReport } = await import('../components/commission-report.tsx');
const { ServiceCompletion } = await import('../components/service-completion.tsx');
const { InventoryWorkspace } = await import('../components/inventory-workspace.tsx');
const { ServiceControls } = await import('../components/service-controls.tsx');
const { SavedLookActions } = await import('../components/saved-look-actions.tsx');
const { default: NailsPage } = await import('../app/client/nail-studio/page.tsx');
const { default: HairPage } = await import('../app/client/hair-studio/page.tsx');
const { default: MakeupPage } = await import('../app/client/makeup-studio/page.tsx');
const { BookingNotifications } = await import('../components/booking-notifications.tsx');
const { ConsultationHistory } = await import('../components/consultation-history.tsx');
const { bookingStaff } = await import('../lib/business/booking-staff.ts');
const { bookingAvailability } = await import('../lib/business/booking-availability.ts');
const { bookingNotifications } = await import('../lib/business/booking-notifications.ts');
const { stylistServiceHistory } = await import('../lib/business/stylist-history.ts');
const { default: SavedLooksPage } = await import('../app/client/saved-looks/page.tsx');
const { default: BookingForm } = await import('../app/(public)/booking/booking-form.tsx');
const { default: StylistPage } = await import('../app/stylist/appointments/page.tsx');
const { DailyServices } = await import('../components/daily-services.tsx');
const { default: ConsultationPage } = await import('../components/consultation.tsx');
const { default: ClientDashboard } = await import('../app/client/dashboard/page.tsx');
const { default: StylistDashboard } = await import('../app/stylist/dashboard/page.tsx');
const { default: ClientAppointments } = await import('../app/client/appointments/page.tsx');
const { StylistPerformance } = await import('../components/stylist-performance.tsx');
const { default: AdminAppointments } = await import('../app/admin/appointments/page.tsx');
const { default: AdminStylists } = await import('../app/admin/stylists/page.tsx');
const { RevenueOverview } = await import('../components/revenue-report.tsx');
const { default: PublicServices } = await import('../app/(public)/services/page.tsx');
const { default: AdminFinance } = await import('../app/admin/finance/page.tsx');
const { default: PricingPromotionsPage } = await import('../app/admin/pricing-promotions/page.tsx');
const { default: StylistClients } = await import('../app/stylist/clients/page.tsx');
const { WorkAvailability } = await import('../components/work-availability.tsx');
const { ReferenceImagePicker } = await import('../components/reference-image-picker.tsx');
const { ClientHistory } = await import('../components/client-history.tsx');
const { workAvailability } = await import('../lib/business/work-availability.ts');
const { clientHistory,clientImages,paymentHistory,consultationHistory,archiveConsultationResponse } = await import('../lib/business/customer-history.ts');
const {
  bookingApi,
  serviceLifecycle,
  savedLooks,
  dailyServices,
  completeAppointment,
  appointmentReview,
  stylistPerformance,
} = await import('../lib/business/api.ts');
const { createBusinessStore } = await import('../lib/business/store.ts');
const { default: catalog } = await import('../lib/business/style-catalog.json', {
  with: { type: 'json' },
});
const C = '11111111-1111-4111-8111-111111111111',
  S = '33333333-3333-4333-8333-333333333333',
  A = '55555555-5555-4555-8555-555555555555';
let db,
  deps,
  actor = C,
  result,
  png,
  calls = [],
  pushes = [];
const consultationRows = Object.entries(catalog.nails)
  .slice(0, 3)
  .map(([id, info], index) => ({
    id: 'look-' + (index + 1),
    primary: {
      feature: 'nails',
      style_id: id,
      style_name: info.name,
      service: { name: 'Nail service' },
    },
    reason: 'Fixture preference match',
    complements: [],
  }));
const consultationState = {
  primary_service: 'nails',
  stage: 'recommended',
  conversation_status: 'ready_for_recommendation',
  photo: null,
  messages: [],
  recommendations: { recommendations: consultationRows },
  generations: [],
  selected_recommendation_id: null,
};
const originalFetch = globalThis.fetch;
const router = {
  push: (path) => pushes.push(path),
  replace: (path) => pushes.push(path),
  prefetch: async () => {},
  back() {},
  forward() {},
  refresh() {},
};
const query = async (text, values = []) => (await db.query(text, values)).rows;
function mount(Component, props = {}, params = '', auth = false) {
  let content = React.createElement(Component, props);
  // These page tests model their client layout; persistence is covered separately.
  const workspace = new GenerationStore(actor, { storage: window.localStorage,
    assets: { read: async () => undefined, write: async () => {}, remove: async () => {} } });
  workspace.getSnapshot().ready = true;
  content = React.createElement(GenerationContext.Provider, { value: workspace }, content);
  if (auth) content = React.createElement(AuthProvider, null, content);
  return render(
    React.createElement(
      AppRouterContext.Provider,
      { value: router },
      React.createElement(
        SearchParamsContext.Provider,
        { value: new URLSearchParams(params) },
        content,
      ),
    ),
  );
}
async function transport(input, init = {}) {
  const url = new URL(String(input), 'http://localhost:3000');
  const method = init.method ?? 'GET';
  calls.push({ path: url.pathname, method, body: init.body, search:url.search });
  if (url.origin !== 'http://localhost:3000')
    throw new Error('External requests are forbidden in this fixture.');
  if(url.pathname==='/api/services')return Response.json({services:await deps.store.serviceCatalog()});
  if (url.pathname === '/api/auth/session') {
    const user = actor
      ? (await query('SELECT id,name,email,role,avatar FROM users WHERE id=$1', [actor]))[0]
      : null;
    return Response.json({ user });
  }
  if (url.pathname === '/api/stylists' && method==='PATCH'){
    assert.equal(actor,A);
    const body=JSON.parse(init.body);
    const rows=await query('SELECT beautycore_update_stylist($1,$2,$3,$4,$5::text[]) AS updated',[body.id,body.name,body.email,body.isActive,body.specialties]);
    return Response.json({stylist:{id:body.id},updated:rows[0].updated});
  }
  if (url.pathname === '/api/stylists') return Response.json({stylists:await bookingStaff(query,url.searchParams,url.searchParams.get('manage')==='true')});
  if (/^\/api\/ai\/features\/(hairstyle|makeup|nails)\/styles$/.test(url.pathname))
    return Response.json(
      Object.entries(catalog[url.pathname.split('/')[4]]).map(([id, info]) => ({
        id,
        name: info.name,
        description: 'Fixture style',
        status: 'available',
      })),
    );
  if (url.pathname === '/api/ai/mode') return Response.json({ provider: 'deterministic' });
  if (url.pathname === '/api/ai/consultations')
    return Response.json({ ...consultationState, handle: 'fixture-handle' });
  if (['/api/ai/consultations/photo', '/api/ai/consultations/state'].includes(url.pathname))
    return Response.json(consultationState);
  if (url.pathname === '/api/ai/consultations/recommendations')
    return Response.json({ recommendations: consultationRows });
  if (url.pathname.startsWith('/api/ai/consultations/recommendations/')) {
    const row = consultationRows.find((item) => item.id === url.pathname.split('/')[5]);
    if (!row) throw new Error('Unexpected recommendation fixture');
    if (url.pathname.endsWith('/select'))
      return Response.json({ ...consultationState, selected_recommendation_id: row.id });
    return Response.json({
      generation: {
        recommendation_id: row.id,
        status: 'completed',
        attempts: 1,
        error: null,
        result_available: true,
      },
      result: {
        ...result,
        style: { ...result.style, id: row.primary.style_id, name: row.primary.style_name },
      },
    });
  }
  if (url.pathname === '/api/ai/features/nails/generate') return Response.json(result);
  const headers = new Headers(init.headers);
  if (method !== 'GET') headers.set('origin', 'http://localhost:3000');
  const req = new Request(url, { ...init, method, headers });
  const extra={query,actor:deps.actor};
  if(url.pathname==='/api/booking-notifications')return bookingNotifications(req,extra);
  if(url.pathname.startsWith('/api/admin/stylists/'))return stylistServiceHistory(req,url.pathname.split('/')[4],extra);
  if(url.pathname.startsWith('/api/consultation-history'))return consultationHistory(req,extra,url.pathname.split('/')[3]);
  if(url.pathname==='/api/stylist/availability')return workAvailability(req,extra);
  if(url.pathname.startsWith('/api/client-images'))return clientImages(req,extra,url.pathname.split('/').filter(Boolean)[2]);
  if(url.pathname.startsWith('/api/admin/clients/')){const parts=url.pathname.split('/').filter(Boolean);return clientHistory(req,parts[3],extra,parts[4]==='payments');}
  if (url.pathname.startsWith('/api/saved-looks')) {
    const parts = url.pathname.split('/').filter(Boolean);
    return savedLooks(req, parts[2], parts[3] === 'image', deps);
  }
  if(url.pathname.endsWith('/service'))return serviceLifecycle(req,url.pathname.split('/')[3],deps);
  if (url.pathname.endsWith('/complete'))
    return completeAppointment(req, url.pathname.split('/')[3], deps);
  if (url.pathname.endsWith('/review'))
    return appointmentReview(req, url.pathname.split('/')[3], deps);
  if (url.pathname === '/api/admin/stylist-performance') return stylistPerformance(req, deps);
  if(url.pathname==='/api/admin/commissions')return commissionReportApi(req,'admin',{...extra,actor:async()=>deps.store.currentUser(A)});
  if(url.pathname==='/api/stylist/earnings')return commissionReportApi(req,'stylist',{...extra,actor:async()=>deps.store.currentUser(S)});
  if(url.pathname==='/api/admin/appointment-pricing')return appointmentPricingApi(req,extra);
  if(url.pathname.startsWith('/api/inventory'))return inventoryApi(req,url.pathname.split('/')[3]??'products',{query,actor:deps.actor});
  if(url.pathname==='/api/appointments/availability')return bookingAvailability(req,{query});
  if (url.pathname.startsWith('/api/appointments'))
    return bookingApi(req, url.pathname.split('/')[3], deps);
  if (url.pathname === '/api/admin/daily-services') return dailyServices(req, deps);
  if (url.pathname === '/api/admin/payment-balances') return paymentBalances(req,extra);
  if (url.pathname === '/api/admin/payments') return paymentHistory(req,extra);
  if (url.pathname === '/api/admin/stats') return Response.json({
    statusBreakdown:await query('SELECT status,count(*)::int AS n FROM appointments GROUP BY status'),
    topServices:await query(`SELECT service_name AS "serviceName",count(*)::int AS bookings,coalesce(sum(total_price),0)::int AS revenue FROM appointments WHERE status='completed' GROUP BY service_name ORDER BY revenue DESC LIMIT 5`),
  });
  throw new Error('Unexpected fixture request: ' + method + ' ' + url.pathname);
}
test.before(async () => {
  db = new PGlite();
  await db.exec(readFileSync('tests/fixtures/business-base.sql', 'utf8'));
  for (const file of [
    '0002_saved_looks.sql',
    '0003_saved_look_admission.sql',
    '0004_look_details.sql',
    '0005_service_completion.sql',
    '0007_business_controls.sql',
    '0008_work_availability.sql',
    '0009_customer_history.sql',
    '0010_ninety_minute_bookings.sql',
    '0011_booking_services.sql',
    '0012_service_statuses.sql',
    '0013_service_lifecycle.sql',
    '0014_service_inventory.sql',
    '0022_product_batch_codes.sql',
    '0023_service_commissions.sql',
    '0024_inventory_categories.sql',
    '0025_completed_service_commissions.sql',
    '0026_whole_stock_units.sql',
  ])
    await db.exec(readFileSync('db/migrations/' + file, 'utf8'));
  png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#e1c9c2' } })
    .png()
    .toBuffer();
  result = {
    status: 'completed',
    style: {
      id: 'nude_pink',
      name: 'Nude Pink Gloss',
      description: 'Fixture',
      status: 'available',
    },
    image: {
      data_url: 'data:image/png;base64,' + png.toString('base64'),
      content_type: 'image/png',
      width: 64,
      height: 64,
    },
  };
  const store = createBusinessStore(query);
  deps = {
    store,
    actor: async () => (actor ? ((await store.currentUser(actor)) ?? null) : null),
    settings: { enabled: true, clientLimit: 20, storageBudget: 128 * 1024 * 1024 },
  };
  globalThis.fetch = transport;
});
test.beforeEach(async () => {
  cleanup();
  window.localStorage.clear();
  window.history.replaceState(null,'','/');
  calls = [];
  pushes = [];
  actor = C;
  deps.settings.enabled = true;
  await db.exec('TRUNCATE appointments,inventory,inventory_suppliers,ai_generations,client_profiles,users CASCADE');
  await query("UPDATE inventory_policy SET consumption_mode='configured',shortage_policy='block'");
  for (const [id, role, name] of [
    [C, 'client', 'Client One'],
    [S, 'stylist', 'Stylist One'],
    [A, 'admin', 'Admin'],
  ])
    await query('INSERT INTO users(id,email,name,password_hash,role) VALUES($1,$2,$3,$4,$5)', [
      id,
      role + '@example.invalid',
      name,
      'not-a-login',
      role,
    ]);
  await query("INSERT INTO stylist_specialties(stylist_id,service_type) SELECT $1,x FROM unnest(ARRAY['hair','nail','makeup','treatment','massage','aesthetic']) x", [S]);
  await query(`INSERT INTO stylist_work_settings(stylist_id,available,hours) VALUES($1,true,$2::jsonb)`,[S,JSON.stringify(Array.from({length:7},(_,day)=>({day,start:'00:00',end:'23:59'})))]);
});
test.afterEach(() => cleanup());
test.after(async () => {
  globalThis.fetch = originalFetch;
  await db.close();
  dom.window.close();
});

test('promotion editor opens as a three-step dialog and preserves create and edit flows', async () => {
 const previousFetch=globalThis.fetch;
 let offers=[];
 let saved;
 let saveRequests=0;
 globalThis.fetch=async (input,init={})=>{
   if(String(input).startsWith('/api/admin/promotions/') && init.method==='PATCH'){
     saveRequests++;
     return Response.json({promotion:offers[0]});
   }
   if(String(input)==='/api/admin/promotions'){
     if(init.method==='POST'){
       saveRequests++;
       saved=JSON.parse(init.body);
       offers=[{...saved,id:'offer-1',status:'active',eligibleServices:[]}];
       return Response.json({promotion:offers[0]}, {status:201});
     }
     return Response.json({promotions:offers});
   }
   return previousFetch(input,init);
 };
 try {
   actor=A;
   mount(PricingPromotionsPage);
   await screen.findByText(/No saved offers yet/);
   fireEvent.click(screen.getAllByRole('button',{name:'Create an offer'})[0]);
   const dialog=screen.getByRole('dialog',{name:'Create an offer'});
   assert.ok(dialog.hasAttribute('open'));
   fireEvent.change(within(dialog).getByRole('textbox',{name:'Promo title'}),{target:{value:'Winter Glow'}});
   fireEvent.change(within(dialog).getByRole('spinbutton',{name:'Discount amount'}),{target:{value:'15'}});
   fireEvent.click(within(dialog).getByRole('button',{name:'Next'}));
   assert.ok(within(dialog).getByRole('region',{name:'Where it applies'}));
   assert.equal(document.activeElement,within(dialog).getByRole('checkbox',{name:/Storewide offer/}));
   fireEvent.click(within(dialog).getByRole('button',{name:'Back'}));
   assert.equal(within(dialog).getByRole('textbox',{name:'Promo title'}).value,'Winter Glow');
   fireEvent.click(within(dialog).getByRole('button',{name:'Next'}));
   fireEvent.click(within(dialog).getByRole('button',{name:'Next'}));
   assert.ok(within(dialog).getByRole('alert').textContent.includes('Select at least one treatment'));
   fireEvent.click(within(dialog).getByRole('checkbox',{name:/Storewide offer/}));
   fireEvent.click(within(dialog).getByRole('button',{name:'Next'}));
   assert.ok(within(dialog).getByRole('region',{name:'Schedule and status'}));
   assert.equal(document.activeElement,within(dialog).getByLabelText('Starts on'));
   fireEvent.submit(dialog.querySelector('form'));
   await new Promise(resolve=>setTimeout(resolve,30));
   assert.equal(saveRequests,0);
   assert.equal(dialog.hasAttribute('open'),true);
   assert.ok(within(dialog).getByRole('button',{name:'Cancel'}));
   fireEvent.click(within(dialog).getByRole('button',{name:'Save offer'}));
   await screen.findByText('Winter Glow');
   assert.equal(saveRequests,1);
   assert.equal(saved.title,'Winter Glow');
   assert.equal(saved.storewide,true);
   await waitFor(()=>assert.equal(dialog.hasAttribute('open'),false));
   fireEvent.click(screen.getByRole('button',{name:'Edit'}));
   const editDialog=screen.getByRole('dialog',{name:'Edit an offer'});
   assert.equal(within(editDialog).getByRole('textbox',{name:'Promo title'}).value,'Winter Glow');
   fireEvent.click(within(editDialog).getByRole('button',{name:'Next'}));
   fireEvent.click(within(editDialog).getByRole('button',{name:'Next'}));
   assert.ok(within(editDialog).getByRole('region',{name:'Schedule and status'}));
   assert.equal(saveRequests,1);
   fireEvent.click(within(editDialog).getByRole('button',{name:'Cancel'}));
   await waitFor(()=>assert.equal(editDialog.hasAttribute('open'),false));
   assert.equal(saveRequests,1);
 } finally { globalThis.fetch=previousFetch; }
});

test('login displays a useful service error when the server returns a 404 HTML page',async()=>{
 actor=null;
 globalThis.fetch=async(input,init)=>String(input)==='/api/auth/login'?new Response('<!DOCTYPE html><html>Not found</html>',{status:404,headers:{'Content-Type':'text/html'}}):transport(input,init);
 try{
  mount(LoginForm,{},'',true);
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'client@example.invalid'}});
  fireEvent.change(screen.getByLabelText('Password'),{target:{value:'test-password'}});
  fireEvent.click(screen.getByRole('button',{name:'Sign In',exact:true}));
  await screen.findByText('The account service is unavailable. Refresh the page and try again.');
  assert.equal(screen.queryByText(/Unexpected token/),null);
  assert.equal(pushes.length,0);
 }finally{globalThis.fetch=transport;}
});

test('standalone Nails generates once, saves once, and Book reuses the durable saved look', async () => {
  mount(NailsPage);
  await screen.findByText('Nude Pink Gloss');
  fireEvent.change(screen.getByLabelText('Choose a hand photo'), {
    target: { files: [new File([png], 'hand.png', { type: 'image/png' })] },
  });
  fireEvent.click(screen.getByText('Nude Pink Gloss'));
  fireEvent.click(screen.getByRole('button', { name: /Try this style/ }));
  await screen.findByRole('button', { name: 'Save Look' });
  fireEvent.click(screen.getByRole('button', { name: 'Save Look' }));
  fireEvent.click(screen.getByRole('button', { name: /Saving/ }));
  await screen.findByRole('button', { name: 'Saved to My Looks' });
  fireEvent.click(screen.getByRole('button', { name: 'Book This Look' }));
  await waitFor(() => assert.equal(pushes.length, 1));
  assert.match(pushes[0], /^\/booking\?look=/);
  assert.equal(calls.filter((c) => c.path.endsWith('/generate')).length, 1);
  assert.equal(calls.filter((c) => c.path === '/api/saved-looks' && c.method === 'POST').length, 1);
  assert.equal((await query('SELECT count(*)::int AS n FROM ai_generations'))[0].n, 1);
});
test('save failure preserves the preview, permits manual save retry and never generates', async () => {
  deps.settings.enabled = false;
  mount(SavedLookActions, { feature: 'nails', result });
  fireEvent.click(screen.getByRole('button', { name: 'Save Look' }));
  assert.match(
    (await screen.findByRole('alert')).textContent,
    /preview and download remain available/,
  );
  assert.equal(pushes.length, 0);
  deps.settings.enabled = true;
  fireEvent.click(screen.getByRole('button', { name: 'Save Look' }));
  await screen.findByRole('button', { name: 'Saved to My Looks' });
  assert.equal(
    calls.some((c) => c.path.includes('/generate')),
    false,
  );
});
test('saved gallery reload and removal use account data and preserve booked references', async () => {
  await transport('/api/saved-looks', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      feature: 'nails',
      styleId: result.style.id,
      image: result.image.data_url,
      status: 'completed',
      sourceKind: 'manual',
    }),
  });
  mount(SavedLooksPage);
  await screen.findByText('Nude Pink Gloss');
  const href = screen.getByRole('link', { name: 'Book This Look' }).getAttribute('href');
  assert.match(href, /look=/);
  cleanup();
  mount(SavedLooksPage);
  await screen.findByText('Nude Pink Gloss');
  fireEvent.click(screen.getByRole('button', { name: 'Remove from Saved' }));
  await screen.findByText('Your lookbook starts here');
  assert.equal((await query('SELECT count(*)::int AS n FROM ai_generations'))[0].n, 1);
});
test('look-aware booking and assigned stylist preview complete against the same database', async () => {
  const save = await transport('/api/saved-looks', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      feature: 'nails',
      styleId: result.style.id,
      image: result.image.data_url,
      status: 'completed',
      sourceKind: 'consultation',
    }),
  });
  const identity = (await save.json()).look.id;
  mount(BookingForm, {}, 'look=' + identity, true);
  await screen.findByText('Booking with Nude Pink Gloss');
  fireEvent.change(screen.getByLabelText('Service', { exact: true }), {
    target: { value: 'Gel Manicure' },
  });
  await waitFor(()=>assert.equal(screen.getByLabelText(/Preferred Aesthetician/).disabled,false));
  fireEvent.change(screen.getByLabelText(/Preferred Aesthetician/), { target: { value: S } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue to appointment time' }));
  fireEvent.change(screen.getByLabelText(/Date \(Philippine time\)/), {
    target: { value: '2030-10-17' },
  });
  await waitFor(()=>assert.equal(screen.getByLabelText('Time', { exact: true }).disabled,false));
  fireEvent.change(screen.getByLabelText('Time', { exact: true }), { target: { value: '10:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm Booking' }));
  await screen.findByText('Appointment confirmed');
  const appointment = (
    await query('SELECT ai_generation_id,total_price,appointment_date FROM appointments')
  )[0];
  assert.equal(appointment.ai_generation_id, identity);
  assert.equal(appointment.total_price, 350);
  assert.match(String(appointment.appointment_date), /02:30:00/);
  cleanup();
  actor = S;
  mount(StylistPage);
  await screen.findByRole('heading', { name: 'Gel Manicure' });
  fireEvent.click(screen.getByLabelText('View visit: Gel Manicure, Client One'));
  fireEvent.click(screen.getByRole('button', { name: /View requested look/ }));
  assert.ok(screen.getByRole('dialog', { name: 'Requested Nude Pink Gloss' }).hasAttribute('open'));
  assert.match(screen.getByRole('dialog', { name: 'Requested Nude Pink Gloss' }).textContent, /Nude Pink Gloss/);
  fireEvent.click(screen.getByRole('button', { name: '← Back', exact: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Mark as Completed' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm completion' }));
  await waitFor(async () =>
    assert.equal((await query('SELECT status FROM appointments'))[0].status, 'completed'),
  );
  cleanup();
  actor = A;
  mount(DailyServices);
  fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2030-10-17' } });
  fireEvent.change(screen.getByLabelText('Through date'), { target: { value: '2030-10-17' } });
  await screen.findByText('Gel Manicure', { selector: 'td' });
  assert.match(document.body.textContent, /₱350/);
  assert.match(document.body.textContent, /Stylist One/);
});
test('placeholder results have no account save or booking action', () => {
  mount(SavedLookActions, { feature: 'nails', result: { ...result, status: 'placeholder' } });
  assert.equal(screen.queryByRole('button', { name: 'Save Look' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Book This Look' }), null);
});
test('anonymous look-aware booking preserves its look in the login link', async () => {
  actor = null;
  const identity = '66666666-6666-4666-8666-666666666666';
  mount(BookingForm, {}, 'look=' + identity, true);
  const link = await screen.findByText('Sign in to view your selected look and finish booking.');
  assert.equal(
    link.getAttribute('href'),
    '/login?redirect=' + encodeURIComponent('/booking?look=' + identity),
  );
});

test('admin can assign a stylist and confirm the recorded amount through the existing booking UI', async () => {
  actor = A;
  await transport('/api/appointments', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      clientId: C,
      serviceName: 'Makeup Application',
      serviceType: 'makeup',
      appointmentDate: '2030-10-17T02:00:00Z',
    }),
  });
  actor = A;
  mount(AdminAppointments);
  await screen.findByText('Makeup Application');
  fireEvent.click(screen.getByRole('button', { name: 'View details for Makeup Application, Client One' }));
  await waitFor(() =>
    assert.equal(
      screen.getByLabelText('Assigned aesthetician').querySelector(`option[value="${S}"]`)?.textContent,
      'Stylist One',
    ),
  );
  fireEvent.change(screen.getByLabelText('Assigned aesthetician'), { target: { value: S } });
  fireEvent.change(screen.getByLabelText('Recorded amount (whole pesos)'), {
    target: { value: '450' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save assignment / amount' }));
  await waitFor(async () => {
    const row = (await query('SELECT stylist_id,total_price FROM appointments'))[0];
    assert.equal(row.stylist_id, S);
    assert.equal(row.total_price, 450);
  });
});

test('look information displays named service prices and labels saved/current estimates honestly', async () => {
  const { LookInformation } = await import('../components/look-information.tsx');
  const { snapshotLookInformation } = await import('../lib/business/look-information.ts');
  render(React.createElement(LookInformation, { feature: 'nails', styleId: 'french_tip' }));
  assert.ok(screen.getByText('Natural pink nails with white tips.'));
  assert.ok(screen.getByText('Nail Art (per nail)'));
  assert.ok(screen.getByText('From ₱50'));
  cleanup();
  render(React.createElement(LookInformation, { feature: 'makeup', styleId: 'natural_makeup' }));
  assert.ok(screen.getByText('Price to be confirmed by the salon.'));
  assert.equal(screen.queryByText(/₱500/), null);
  cleanup();
  render(
    React.createElement(LookInformation, {
      saved: true,
      feature: 'hairstyle',
      styleId: 'crew_cut',
    }),
  );
  assert.ok(screen.getByText('Current service estimate; the original estimate was not recorded.'));
  cleanup();
  render(
    React.createElement(LookInformation, {
      saved: true,
      feature: 'hairstyle',
      styleId: 'crew_cut',
      details: snapshotLookInformation('hairstyle', 'crew_cut'),
    }),
  );
  assert.ok(screen.getByText('Estimated cost when saved'));
  assert.equal(
    screen.queryByText('Current service estimate; the original estimate was not recorded.'),
    null,
  );
});

test('stylist availability switch saves immediately and retains the existing booking',async()=>{
 await transport('/api/appointments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({serviceName:"Women's Cut & Blowdry",serviceType:'hair',appointmentDate:'2030-10-17T02:00:00Z',stylistId:S})});
 actor=S;mount(WorkAvailability);const toggle=await screen.findByRole('switch',{name:'Available to Work'});fireEvent.click(toggle);
 await waitFor(async()=>assert.equal((await query('SELECT available FROM stylist_work_settings WHERE stylist_id=$1',[S]))[0].available,false));
 assert.equal((await query('SELECT status FROM appointments'))[0].status,'confirmed');
 await screen.findByRole('switch',{name:'Not Available'});
});

test('saved image picker previews and loads original image bytes without starting generation',async()=>{
 await transport('/api/saved-looks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({feature:'nails',styleId:result.style.id,image:result.image.data_url,status:'completed',sourceKind:'manual'})});
 let selected=null;mount(ReferenceImagePicker,{onSelect:file=>{selected=file;}});
 fireEvent.click(screen.getByRole('button',{name:'Choose an existing image'}));
 fireEvent.click(await screen.findByRole('button',{name:/AI-generated look/}));
 assert.ok(screen.getByAltText('Preview of Nude Pink Gloss'));
 fireEvent.click(screen.getByRole('button',{name:'Use this image'}));
 await waitFor(()=>assert.ok(selected));assert.deepEqual(Buffer.from(await selected.arrayBuffer()),png);
 assert.equal(calls.filter(call=>call.path.endsWith('/generation')&&call.method==='POST').length,0);
});

test('admin client history shows receipts and sends payment entry to Finance',async()=>{
 await transport('/api/appointments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({serviceName:"Women's Cut & Blowdry",serviceType:'hair',appointmentDate:'2030-10-17T02:00:00Z',stylistId:S})});
 actor=A;const appointment=(await query('SELECT id FROM appointments'))[0];
 const seeded=await transport('/api/admin/clients/'+C+'/payments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({appointmentId:appointment.id,requestId:crypto.randomUUID(),amount:50,method:'cash',reference:'Existing receipt'})});assert.equal(seeded.status,201);
 const writes=calls.filter(call=>call.method==='POST').length;
 mount(ClientHistory,{clientId:C});await screen.findByRole('heading',{name:"Women's Cut & Blowdry"});
 await screen.findByText('Existing receipt',{exact:false});
 assert.equal(screen.queryByRole('button',{name:'Record payment'}),null);
 assert.equal(screen.queryByRole('button',{name:'Save payment receipt'}),null);
 assert.equal(screen.getByRole('link',{name:'Manage payments in Finance'}).getAttribute('href'),'/admin/finance#payments');
 assert.ok(screen.getByRole('link',{name:'Manage payments in Finance'}).classList.contains('portal-button'));
 assert.ok(screen.getByText('Service not completed'));
 assert.equal(calls.filter(call=>call.method==='POST').length,writes);
 assert.equal(calls.filter(call=>call.path.startsWith('/api/client-images')).length,0);
});

test('dashboard revenue changes between daily, weekly, monthly and yearly periods using database records',async()=>{
 await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,'Completed cut','hair','2030-10-17 02:00:00','completed',250)",[C,S]);
 actor=A;mount(RevenueOverview);
 fireEvent.change(screen.getByLabelText('Revenue reference date'),{target:{value:'2030-10-17'}});
 for(const [name,buckets] of [['Daily',24],['Weekly',7],['Monthly',31],['Yearly',12]]){
  fireEvent.click(screen.getByRole('button',{name,exact:true}));
  await waitFor(()=>assert.equal(screen.getByLabelText('Selected period revenue').textContent,'₱250'));
  await waitFor(()=>assert.equal(screen.getByLabelText('Revenue trend chart').querySelectorAll('button').length,buckets));
  assert.equal(screen.getByRole('button',{name,exact:true}).getAttribute('aria-pressed'),'true');
 }
 assert.ok(calls.some(call=>call.path==='/api/admin/stylist-performance'&&call.search.includes('period=year')));
});

test('stylist earnings roster shows day/month/year values and opens account editing only when requested',async()=>{
 await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,'Completed cut','hair','2030-10-17 02:00:00','completed',250)",[C,S]);
 actor=A;mount(AdminStylists);
 fireEvent.change(screen.getByLabelText('Aesthetician earnings reference date'),{target:{value:'2030-10-17'}});
 const staff=await screen.findByRole('button',{name:'View services by Stylist One'});
 await waitFor(()=>assert.equal((staff.closest('article').textContent.match(/₱250/g)||[]).length,3));
 assert.equal(screen.queryByLabelText('Full name'),null);
 fireEvent.click(screen.getByRole('button',{name:'Yearly',exact:true}));
 await screen.findByRole('heading',{name:'2030',exact:true});
 fireEvent.click(await screen.findByRole('button',{name:'Edit Stylist One'}));
 await screen.findByRole('dialog',{name:'Edit aesthetician'});
 fireEvent.change(screen.getByLabelText('Full name'),{target:{value:'Stylist Updated'}});
 fireEvent.click(screen.getByRole('button',{name:'Save changes'}));
 await screen.findByText('Aesthetician details saved.');
 await screen.findByRole('button',{name:'View services by Stylist Updated'});
 assert.equal((await query('SELECT name FROM users WHERE id=$1',[S]))[0].name,'Stylist Updated');
 assert.equal((await query('SELECT total_price,status FROM appointments'))[0].total_price,250);
 fireEvent.click(screen.getByRole('button',{name:'Add aesthetician'}));
 await screen.findByRole('dialog',{name:'Add an aesthetician'});
 assert.ok(screen.getByLabelText(/Temporary password/));
 fireEvent.click(screen.getByRole('button',{name:'Cancel',exact:true}));
 await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 fireEvent.change(screen.getByRole('searchbox',{name:'Search aestheticians'}),{target:{value:'nobody'}});
 await screen.findByText('No aestheticians match these filters');
 fireEvent.click(screen.getByRole('button',{name:'Clear Filters'}));
 await screen.findByRole('button',{name:'Edit Stylist Updated'});
 fireEvent.click(screen.getByRole('button',{name:'Commissions',exact:true}));
 await screen.findByRole('heading',{name:'Aesthetician commission report'});
 assert.equal(screen.queryByRole('button',{name:'Edit Stylist Updated'}),null);
 fireEvent.click(screen.getByRole('button',{name:'Client feedback',exact:true}));
 await screen.findByRole('heading',{name:'Aesthetician performance'});
 assert.equal(screen.queryByRole('heading',{name:'Aesthetician commission report'}),null);
 fireEvent.click(screen.getByRole('button',{name:'Team directory',exact:true}));
 await screen.findByRole('button',{name:'Edit Stylist Updated'});
});

test('admin navigation removes Market Trends and keeps Finance and Dashboard', async () => {
  const { default: AdminSidebar } = await import('../components/AdminSidebar.tsx');
  actor = A;
  mount(
    () =>
      React.createElement(
        PathnameContext.Provider,
        { value: '/admin/dashboard' },
        React.createElement(AdminSidebar),
      ),
    {},
    '',
    true,
  );
  assert.equal(screen.queryByRole('link', { name: 'Market Trends' }), null);
  assert.ok(screen.getByRole('link', { name: 'Finance' }));
  assert.ok(screen.getByRole('link', { name: 'Dashboard' }));
});

test('consultation books selected look B while look A is displayed, with one saved result and no regeneration', async () => {
  mount(ConsultationPage);
  fireEvent.click(screen.getByRole('button', { name: /Nails —/ }));
  fireEvent.change(screen.getByLabelText('Your reply'), { target: { value: 'Polished nails for graduation' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
  fireEvent.change(screen.getByLabelText('Upload consultation photo'), {
    target: { files: [new File([png], 'hand.png', { type: 'image/png' })] },
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Find my looks' }));
  await screen.findByRole('region', { name: 'Your recommended looks' });
  fireEvent.click(screen.getByRole('button', { name: 'Generate My Looks' }));
  await waitFor(() =>
    assert.equal(
      calls.filter((c) => c.path.endsWith('/generation') && c.method === 'POST').length,
      3,
    ),
  );
  fireEvent.click(
    screen.getByRole('button', { name: `View look 2: ${consultationRows[1].primary.style_name}` }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Select This Look' }));
  await screen.findByRole('button', { name: 'Book Selected Look' });
  fireEvent.click(
    screen.getByRole('button', { name: `View look 1: ${consultationRows[0].primary.style_name}` }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Book Selected Look' }));
  await waitFor(() => assert.equal(pushes.length, 1));
  const saved = (await query('SELECT id,style_id,source_kind,look_details FROM ai_generations'))[0];
  assert.equal(saved.style_id, consultationRows[1].primary.style_id);
  assert.equal(saved.source_kind, 'consultation');
  assert.ok(saved.look_details.description);
  assert.equal(pushes[0], '/booking?look=' + saved.id);
  assert.equal(
    calls.filter((c) => c.path.endsWith('/generation') && c.method === 'POST').length,
    3,
  );
  assert.equal(calls.filter((c) => c.path === '/api/saved-looks' && c.method === 'POST').length, 1);
});

test('both home dashboards share the booked look; product completion enables a client review and accurate admin performance', async (t) => {
  lifecycleClock(t);
  // The stylist dashboard also uses the Date constructor to group today's visits.
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const scheduled = new Date(Date.now() + 60000).toISOString();
  const serviceDay = scheduled.slice(0, 10);
  const saved = await transport('/api/saved-looks', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      feature: 'nails',
      styleId: result.style.id,
      image: result.image.data_url,
      status: 'completed',
      sourceKind: 'consultation',
    }),
  });
  const lookId = (await saved.json()).look.id;
  await transport('/api/appointments', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      serviceName: 'Gel Manicure',
      serviceType: 'nail',
      appointmentDate: scheduled,
      stylistId: S,
      lookId,
    }),
  });
  mount(ClientDashboard, {}, '', true);
  assert.ok(await screen.findByAltText('Requested Nude Pink Gloss'));
  assert.match(document.body.textContent, /Stylist One/);
  cleanup();
  actor = S;
  mount(StylistDashboard, {}, '', true);
  assert.ok((await screen.findAllByAltText('Requested Nude Pink Gloss')).length > 0);
  assert.match(document.body.textContent, /Client One/);
  cleanup();
  mount(StylistPage);
  fireEvent.click(await screen.findByLabelText('View visit: Gel Manicure, Client One'));
  fireEvent.click(await screen.findByRole('button', { name: 'Start Service' }));
  await waitFor(() => assert.equal(screen.getByRole('button', { name: 'Mark as Completed' }).disabled, false));
  fireEvent.click(await screen.findByRole('button', { name: 'Mark as Completed' }));
  await waitFor(()=>assert.equal(screen.getByRole('button', {name:'Add product used'}).disabled,false));
  fireEvent.click(screen.getByRole('button', { name: 'Add product used' }));
  fireEvent.change(screen.getByLabelText('Product name'), { target: { value: 'Top coat' } });
  fireEvent.change(screen.getByLabelText('Brand'), { target: { value: 'Brand Demo' } });
  fireEvent.change(screen.getByLabelText('Quantity used'), { target: { value: '2.5' } });
  fireEvent.change(screen.getByLabelText('Unit', { exact: true }), { target: { value: 'ml' } });
  fireEvent.change(screen.getByLabelText('Material cost per selected unit (PHP)'), {
    target: { value: '1.50' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm completion' }));
  await waitFor(async () =>
    assert.equal((await query('SELECT status FROM appointments'))[0].status, 'completed'),
  );
  cleanup();
  actor = C;
  mount(ClientDashboard, {}, '', true);
  await screen.findByRole('heading', { name: 'Recently Completed' });
  const [completedVisit] = await query('SELECT id FROM appointments');
  const details = screen.getByRole('link', { name: 'Visit details' });
  assert.equal(details.getAttribute('href'), '/client/appointments?visit=' + completedVisit.id);
  const rate = screen.getByRole('button', { name: 'Rate visit', expanded: false });
  assert.equal(screen.queryByRole('button', { name: 'Submit review' }), null);
  assert.equal(screen.queryByText(/Top coat.*Brand Demo/), null);
  assert.equal(screen.queryByText(/PHP 1.5 per ml/), null);
  fireEvent.click(rate);
  const stars = screen.getByRole('group', { name: 'Rating' });
  const starRow = stars.querySelector('.review-rating-options');
  starRow.querySelectorAll('.review-rating-star').forEach((star, index) => {
    Object.defineProperty(star, 'getBoundingClientRect', {
      value: () => ({ left: index * 44, width: 44 }),
    });
  });
  fireEvent.pointerDown(starRow, { pointerId: 1, clientX: 20 });
  fireEvent.pointerMove(starRow, { pointerId: 1, clientX: 196 });
  fireEvent.pointerUp(starRow, { pointerId: 1, clientX: 196 });
  assert.equal(screen.getByRole('radio', { name: '5 stars' }).checked, true);
  assert.equal(screen.getByText('5 out of 5 stars').textContent, '5 out of 5 stars');
  fireEvent.change(screen.getByLabelText('Review (optional)'), {
    target: { value: 'Loved the booked look' },
  });
  fireEvent.click(rate);
  assert.equal(rate.getAttribute('aria-expanded'), 'false');
  fireEvent.click(rate);
  assert.equal(screen.getByLabelText('Review (optional)').value, 'Loved the booked look');
  assert.equal(screen.getByRole('radio', { name: '5 stars' }).checked, true);
  fireEvent.click(screen.getByRole('button', { name: 'Submit review' }));
  await screen.findByText('Client rating: 5/5');
  assert.ok(screen.getByRole('button', { name: 'Your review · 5/5', expanded: true }));
  assert.equal(screen.queryByRole('button', { name: 'Submit review' }), null);
  cleanup();
  window.history.replaceState(null, '', details.getAttribute('href'));
  const clientResponse = await (await transport('/api/appointments')).json();
  const clientVisit = clientResponse.appointments.find((row) => row.id === completedVisit.id);
  assert.ok(clientVisit.activity.length > 0);
  assert.equal(JSON.stringify(clientVisit.activity).includes('actor_id'), false);
  assert.equal(JSON.stringify(clientVisit).includes('completedBy'), false);
  mount(ClientAppointments);
  const popup = await screen.findByRole('dialog', { name: 'Gel Manicure' });
  assert.ok(popup);
  assert.ok(await screen.findByText(/Top coat.*Brand Demo/));
  assert.equal(popup.textContent.includes('Staff/account'), false);
  assert.equal(popup.textContent.includes(S), false);
  assert.ok(await screen.findByAltText('Requested Nude Pink Gloss'));
  await screen.findByText('Loved the booked look');
  cleanup();
  actor = A;
  mount(StylistPerformance);
  fireEvent.change(screen.getByLabelText('Performance from'), { target: { value: serviceDay } });
  fireEvent.change(screen.getByLabelText('Performance through'), {
    target: { value: serviceDay },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
  const row = (await screen.findByText('Stylist One', { selector: 'td' })).closest('tr');
  await waitFor(() => assert.match(row.textContent, /5.00 \/ 5/));
  assert.match(row.textContent, /₱350/);
  assert.equal((await query('SELECT count(*)::int AS n FROM appointment_reviews'))[0].n, 1);
  assert.equal((await query('SELECT count(*)::int AS n FROM appointment_product_usage'))[0].n, 1);
});

test('service deep links select the correct menu on arrival and on browser history navigation',async()=>{
 for(const [id,label] of [['hair-design','Hair Design'],['nail-studio','Nail Studio'],['face-laser','Face & Laser']]){
  window.history.replaceState(null,'','/services#'+id);
  mount(PublicServices);
  await screen.findByRole('heading',{level:2,name:label});
  const category=screen.getByRole('link',{name:new RegExp('^'+label)});
  assert.equal(category.getAttribute('aria-current'),'page');
  assert.equal(category.getAttribute('href'),'#'+id);
  assert.equal(screen.getByRole('link',{name:'Book '+label}).getAttribute('href'),'/booking?service='+id);
  cleanup();
 }
 window.history.replaceState(null,'','/services#hair-design');
 mount(PublicServices);
 await screen.findByRole('heading',{level:2,name:'Hair Design'});
 window.history.replaceState(null,'','/services#nail-studio');
 fireEvent(window,new Event('hashchange'));
 await screen.findByRole('heading',{level:2,name:'Nail Studio'});
 window.history.replaceState(null,'','/');
});

test('public treatment booking preselects its category and service and auto-selects a qualified aesthetician',async()=>{
 mount(PublicServices);
 const card=screen.getByRole('heading',{name:'Classic Facial'}).closest('article');
 const href=card.querySelector('a').getAttribute('href');
 assert.equal(href,'/booking?service=face-laser&treatment=Classic%20Facial%20(60%20min)');
 cleanup();mount(BookingForm,{},href.split('?')[1],true);
 await waitFor(()=>assert.equal(screen.getByLabelText('Service',{exact:true}).value,'Classic Facial (60 min)'));
 await waitFor(()=>assert.equal(screen.getByLabelText(/Preferred Aesthetician/).value,S));
 fireEvent.click(screen.getByRole('button',{name:'Continue to appointment time'}));
 assert.ok(screen.getByRole('heading',{name:'Choose your appointment time'}));
});

test('admin booking details save notes, reschedule with Philippine time, and cancel while preserving history',async()=>{
 actor=A;await transport('/api/appointments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientId:C,serviceName:'Makeup Application',serviceType:'makeup',appointmentDate:'2030-10-17T02:00:00Z'})});
 actor=A;mount(AdminAppointments);
 fireEvent.click(await screen.findByRole('button',{name:'View details for Makeup Application, Client One'}));
 fireEvent.change(screen.getByLabelText('Appointment notes'),{target:{value:'Discuss warm colours before starting.'}});
 fireEvent.click(screen.getByRole('button',{name:'Save notes'}));
 await waitFor(async()=>assert.equal((await query('SELECT notes FROM appointments'))[0].notes,'Discuss warm colours before starting.'));
 fireEvent.click(screen.getByText('Reschedule booking'));
 fireEvent.change(screen.getByLabelText('New appointment date'),{target:{value:'2030-10-18'}});
 fireEvent.change(screen.getByLabelText('New appointment time'),{target:{value:'11:30'}});
 await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Save new schedule'}).disabled,false));
 fireEvent.click(screen.getByRole('button',{name:'Save new schedule'}));
 await waitFor(async()=>assert.equal((await query("SELECT to_char(appointment_date,'YYYY-MM-DD HH24:MI') AS scheduled FROM appointments"))[0].scheduled,'2030-10-18 03:30'));
 await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Cancel appointment'}).disabled,false));
 fireEvent.click(screen.getByRole('button',{name:'Cancel appointment'}));
 assert.equal((await query('SELECT status FROM appointments'))[0].status,'pending');
 fireEvent.click(screen.getByRole('button',{name:'Keep appointment'}));
 assert.equal(screen.queryByRole('button',{name:'Confirm cancellation'}),null);
 fireEvent.click(screen.getByRole('button',{name:'Cancel appointment'}));
 fireEvent.click(screen.getByRole('button',{name:'Confirm cancellation'}));
 await screen.findByRole('heading',{name:'Cancelled booking'});
 assert.equal((await query('SELECT count(*)::int AS n FROM appointments'))[0].n,1);
 assert.equal(screen.queryByRole('button',{name:'Mark as Completed'}),null);
 assert.equal(screen.queryByRole('button',{name:'Save assignment / amount'}),null);
});

test('finance report navigation keeps receipts, service activity and team reports separate',async()=>{
 actor=A;mount(AdminFinance);
 await screen.findByRole('heading',{name:'Daily financial and sales report'});
 fireEvent.click(screen.getByRole('button',{name:'Payments & Balances'}));
 await screen.findByRole('heading',{name:'Services awaiting payment'});
 fireEvent.click(screen.getByRole('button',{name:'Payments Received'}));
 await screen.findByRole('heading',{name:'Payments received'});
 await waitFor(()=>assert.ok(calls.some(call=>call.path==='/api/admin/payments')));
 assert.equal(screen.queryByRole('heading',{name:'Total Revenue'}),null);
 fireEvent.click(screen.getByRole('button',{name:'Daily services'}));
 await waitFor(()=>assert.ok(calls.some(call=>call.path==='/api/admin/daily-services')));
 fireEvent.click(screen.getByRole('button',{name:'Team performance'}));
 await waitFor(()=>assert.ok(calls.some(call=>call.path==='/api/admin/stylist-performance'&&!call.search.includes('period='))));
 assert.equal(calls.filter(call=>call.method!=='GET').length,0);
});

test('stylist client directory derives searchable summaries only from their own assigned bookings',async()=>{
 await transport('/api/appointments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({serviceName:'Gel Manicure',serviceType:'nail',appointmentDate:'2030-10-17T02:00:00Z',stylistId:S})});
 const outsider='77777777-7777-4777-8777-777777777777';
 await query("INSERT INTO users(id,email,name,password_hash,role) VALUES($1,'private@example.invalid','Other Client','unused','client')",[outsider]);
 await query("INSERT INTO appointments(client_id,service_name,service_type,appointment_date,status) VALUES($1,'Private service','hair','2030-10-18 10:00','pending')",[outsider]);
 actor=S;mount(StylistClients);
 await screen.findByText('Client One');
 assert.equal(screen.queryByText('Other Client'),null);
 fireEvent.change(screen.getByLabelText('Search clients'),{target:{value:'missing'}});
 await screen.findByText('No clients found');
 fireEvent.change(screen.getByLabelText('Search clients'),{target:{value:'client@example.invalid'}});
 await screen.findByText('Client One');
 const clientCard=screen.getByRole('button',{name:'View client: Client One'});
 clientCard.focus();fireEvent.click(clientCard);
 const clientDialog=await screen.findByRole('dialog',{name:'Client One'});
 assert.match(clientDialog.textContent,/client@example.invalid/);
 assert.match(clientDialog.textContent,/Your appointment history with this client/);
 assert.equal(clientDialog.textContent.includes('Other Client'),false);
 assert.equal(document.body.style.overflow,'hidden');
 fireEvent(clientDialog,new dom.window.Event('cancel',{cancelable:true}));
 await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 assert.ok(document.activeElement===clientCard);
 assert.equal(screen.getByLabelText('Search clients').value,'client@example.invalid');
 assert.equal(document.body.style.overflow,'');
 fireEvent.click(clientCard);await screen.findByRole('dialog',{name:'Client One'});
 fireEvent.click(screen.getByRole('button',{name:'Close details'}));
 await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 assert.equal(calls.filter(call=>call.path.startsWith('/api/admin/clients')).length,0);
});

test('public service menu and booking catalog retain the current mens cut',async()=>{
 window.history.replaceState(null,'','/services#hair-design');mount(PublicServices);
 await screen.findByRole('heading',{name:'Hair Design',level:2});
 assert.ok(screen.getByText("Women's Cut & Blowdry"));assert.ok(screen.getByRole('heading',{name:"Men's Cut"}));
 cleanup();mount(BookingForm,{},'service=hair-design',true);
 const service=await screen.findByLabelText('Service',{exact:true});
 await waitFor(()=>assert.ok([...service.options].some(option=>option.value==="Men's Cut")));
 assert.equal(calls.filter(call=>call.method==='POST').length,0);
});

for(const [label,Component] of [['Hair',HairPage],['Makeup',MakeupPage],['Nail',NailsPage]]){
 test(label+' studio reuses a private existing image without sending a generation request',async()=>{
  await transport('/api/saved-looks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({feature:'nails',styleId:result.style.id,image:result.image.data_url,status:'completed',sourceKind:'manual'})});
  mount(Component);fireEvent.click(screen.getByRole('button',{name:'Choose an existing image'}));
  fireEvent.click(await screen.findByRole('button',{name:/AI-generated look/}));
  fireEvent.click(screen.getByRole('button',{name:'Use this image'}));
  await waitFor(()=>assert.ok(screen.queryByRole('button',{name:'Remove'})));
  assert.equal(screen.queryByRole('button',{name:'Use this image'}),null);
  assert.equal(calls.filter(call=>call.method==='POST'&&(call.path.endsWith('/generate')||call.path.endsWith('/generation'))).length,0);
  assert.ok(calls.some(call=>call.path.endsWith('/image')&&call.method==='GET'));
 });
}

test('client and stylist booking alerts remain visible, link to a booking, and keep read state per account',async()=>{
 await transport('/api/appointments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({serviceName:'Gel Manicure',serviceType:'nail',appointmentDate:'2030-10-17T02:00:00Z',stylistId:S})});
 const first=(await query('SELECT id FROM appointments'))[0].id;
 mount(BookingNotifications,{},'',true);
 await screen.findByRole('button',{name:'Booking notifications, 1 unread'});
 const link=screen.getByRole('link',{name:/1 unread booking update/});assert.equal(link.getAttribute('href'),'/client/appointments#booking-'+first);
 let opened=null;const capture=event=>{opened=event.detail;};window.addEventListener('booking-notification-open',capture,{once:true});
 fireEvent.click(link);await waitFor(()=>assert.equal(opened,first));
 assert.ok(JSON.parse(window.localStorage.getItem('beautycore:booking-alerts:v1:client:'+C)).length===1);
 await screen.findByRole('button',{name:'Booking notifications',exact:true});
 await transport('/api/appointments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({serviceName:'Makeup Application',serviceType:'makeup',appointmentDate:'2030-10-18T02:00:00Z',stylistId:S})});
 fireEvent(window,new Event('appointments-updated'));
 await screen.findByRole('button',{name:'Booking notifications, 1 unread'});
 fireEvent.click(screen.getByRole('button',{name:'Booking notifications, 1 unread'}));
 assert.ok(await screen.findByRole('heading',{name:'Booking updates'}));
 assert.ok(screen.getAllByRole('link',{name:/Makeup Application/}).length>=1);
 cleanup();actor=S;mount(BookingNotifications,{},'',true);
 await screen.findByRole('button',{name:'Booking notifications, 2 unread'});
 assert.match(screen.getByRole('link',{name:/2 unread booking updates/}).getAttribute('href'),/^\/stylist\/appointments#booking-/);
});

test('admin opens a stylist to inspect completed services and filter their history',async()=>{
 await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,'Completed cut','hair','2030-10-17 02:00:00','completed',350),($1,$2,'Pending cut','hair','2030-10-18 02:00:00','pending',350)",[C,S]);
 actor=A;mount(AdminStylists);
 fireEvent.click(await screen.findByRole('button',{name:'View services by Stylist One'}));
 await screen.findByRole('dialog',{name:'Stylist One'});
 assert.ok(await screen.findByText('Completed cut'));
 assert.equal(screen.queryByText('Pending cut'),null);
 fireEvent.change(screen.getByLabelText('Aesthetician services from'),{target:{value:'2030-10-18'}});
 await screen.findByText('No completed services in this period');
 fireEvent.click(screen.getByRole('button',{name:'All dates'}));
 await screen.findByText('Completed cut');
});

test('consultation history applies combined filters, keeps them through paging and clears them',async()=>{
 for(let n=0;n<13;n++)await query("INSERT INTO client_consultations(client_id,source_key,feature,snapshot,created_at) VALUES($1,$2,'hairstyle',$3::jsonb,$4::timestamptz)",[C,'history-'+n,JSON.stringify({messages:[{content:'Wedding preparation'}]}),'2030-10-17T02:'+String(n).padStart(2,'0')+':00Z']);
 await query("INSERT INTO client_consultations(client_id,source_key,feature,created_at) VALUES($1,'other','nails','2030-10-18T02:00:00Z')",[C]);
 mount(ConsultationHistory);
 await screen.findByText('14 archived consultations',{exact:false});
 fireEvent.click(screen.getByRole('button',{name:'Next',exact:true}));
 await waitFor(()=>assert.match(screen.getByRole('navigation',{name:'Consultation history pagination'}).textContent,/Page 2 of 2/));
 fireEvent.change(screen.getByLabelText('Search consultations'),{target:{value:' wedding '}});
 fireEvent.change(screen.getByLabelText('Feature',{exact:true}),{target:{value:'hairstyle'}});
 fireEvent.change(screen.getByLabelText('Consulted from'),{target:{value:'2030-10-17'}});
 fireEvent.change(screen.getByLabelText('Consulted through'),{target:{value:'2030-10-17'}});
 fireEvent.click(screen.getByRole('button',{name:'Apply filters'}));
 await screen.findByText('13 matching consultations',{exact:false});
 assert.match(screen.getByRole('navigation',{name:'Consultation history pagination'}).textContent,/Page 1 of 2/);
 fireEvent.click(screen.getByRole('button',{name:'Next',exact:true}));
 await waitFor(()=>assert.match(screen.getByRole('navigation',{name:'Consultation history pagination'}).textContent,/Page 2 of 2/));
 const link=screen.getByRole('link',{name:/Hair consultation/});const detailUrl=link.getAttribute('href');const params=new URL(detailUrl,'http://localhost:3000').searchParams;
 assert.equal(params.get('q'),'wedding');assert.equal(params.get('from'),'2030-10-17');assert.equal(params.get('to'),'2030-10-17');assert.equal(params.get('feature'),'hairstyle');assert.equal(params.get('page'),'2');
 fireEvent.click(screen.getByRole('button',{name:'Clear filters'}));
 await screen.findByText('14 archived consultations',{exact:false});assert.equal(screen.getByLabelText('Search consultations').value,'');assert.equal(screen.getByLabelText('Consulted from').value,'');
 cleanup();window.history.replaceState(null,'',detailUrl);
 mount(ConsultationHistory,{sessionId:detailUrl.split('/').at(-1).split('?')[0]});
 const back=await screen.findByRole('link',{name:/All consultations/});
 await waitFor(()=>assert.equal(new URL(back.getAttribute('href'),'http://localhost:3000').searchParams.get('page'),'2'));
 assert.equal(new URL(back.getAttribute('href'),'http://localhost:3000').searchParams.get('q'),'wedding');
 assert.equal(screen.queryByRole('form',{name:'Filter consultation history'}),null);
});

test('history restores URL filters, shows no matches and rejects reversed dates',async()=>{
 window.history.replaceState(null,'','/client/consultation-history?q=missing&feature=makeup&from=2030-10-17&to=2030-10-17');
 mount(ConsultationHistory);await screen.findByText('No matching consultations');
 assert.equal(screen.getByLabelText('Search consultations').value,'missing');assert.equal(screen.getByLabelText('Feature',{exact:true}).value,'makeup');
 fireEvent.change(screen.getByLabelText('Consulted from'),{target:{value:'2030-10-18'}});fireEvent.click(screen.getByRole('button',{name:'Apply filters'}));
 await screen.findByText('The start date must be on or before the end date.');
 fireEvent.click(screen.getByRole('button',{name:'Clear filters'}));await screen.findByText('No consultation history yet');
});

test('history shows a retriable request failure without pretending the archive is empty',async()=>{
 let fail=true;globalThis.fetch=async(input,init)=>String(input).startsWith('/api/consultation-history?')&&fail?Response.json({error:'History temporarily unavailable.'},{status:503}):transport(input,init);
 try{
  mount(ConsultationHistory);await screen.findByText('History temporarily unavailable.',{exact:false});
  assert.equal(screen.queryByText('No consultation history yet'),null);
  fail=false;fireEvent.click(screen.getByRole('button',{name:'Retry',exact:true}));await screen.findByText('No consultation history yet');
 }finally{globalThis.fetch=transport;}
});

test('consultation history offers an owner-bound download for an unsaved archived generated look',async()=>{
 const {signConsultationHandle}=await import('../lib/ai/consultation-handle.ts');const {randomUUID}=await import('node:crypto');const secret='archive-download-test-secret-'.repeat(3);
 const handle=await signConsultationHandle(C,randomUUID(),new Date(Date.now()+3600000).toISOString(),secret);
 await archiveConsultationResponse(new Request('http://localhost:3000/api/ai/consultations',{method:'POST'}),Response.json({...consultationState,handle}),['consultations'],C,query,secret,134217728);
 const session=(await query('SELECT id FROM client_consultations'))[0].id;
 await archiveConsultationResponse(new Request('http://localhost:3000/api/ai/consultations/recommendations/rec-1/generation',{method:'POST',headers:{'x-ai-consultation-handle':handle}}),Response.json({generation:{recommendation_id:'rec-1',status:'completed'},result}),['consultations','recommendations','rec-1','generation'],C,query,secret,134217728);
 mount(ConsultationHistory,{sessionId:session});const download=await screen.findByRole('link',{name:'Download Nude Pink Gloss'});
 assert.match(download.getAttribute('href'),/\/api\/saved-looks\/.*\/image\?download=1$/);
 const response=await transport(download.getAttribute('href'));assert.equal(response.status,200);assert.match(response.headers.get('Content-Disposition'),/^attachment/);assert.deepEqual(Buffer.from(await response.arrayBuffer()),png);
 assert.equal((await query('SELECT saved_at FROM ai_generations'))[0].saved_at,null);
 assert.equal(calls.filter(call=>call.path.endsWith('/generation')&&call.method==='POST').length,0);
});

test('a stylist booking link opens the requested visit even when it is on a later page',async()=>{
 let target='';for(let index=0;index<12;index++){
  const rows=await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,$3,'hair',$4::timestamp,'confirmed',350) RETURNING id",[C,S,'Scheduled visit '+(index+1),'2030-10-'+String(17+index)+' 02:00:00']);
  if(index===11)target=rows[0].id;
 }
 actor=S;window.history.replaceState(null,'','/stylist/appointments#booking-'+target);mount(StylistPage);
 await screen.findByRole('heading',{name:'Scheduled visit 12',level:2});
 await screen.findByRole('dialog',{name:'Scheduled visit 12'});
 assert.equal(document.getElementById('booking-'+target).tagName,'BUTTON');
 fireEvent.click(screen.getByRole('button',{name:'Close details'}));
 await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 fireEvent.click(screen.getByRole('button',{name:'View visit: Scheduled visit 12, Client One'}));
 await screen.findByRole('dialog',{name:'Scheduled visit 12'});
 assert.match(screen.getByRole('navigation',{name:'Pagination'}).textContent,/Page 2 of 2/);
});


test('Book This Look recovers a lost save response with one saved record and no generation',async()=>{
 let saves=0;globalThis.fetch=async(input,init)=>{
  if(String(input)==='/api/saved-looks'&&init?.method==='POST'){
   saves++;const response=await transport(input,init);if(saves===1)throw new TypeError('connection lost after commit');return response;
  }
  return transport(input,init);
 };
 try{
  mount(SavedLookActions,{feature:'nails',result});
  fireEvent.click(screen.getByRole('button',{name:'Book This Look'}));
  await waitFor(()=>assert.equal(pushes.length,1),{timeout:4000});
  assert.equal(saves,2);assert.match(pushes[0],/^\/booking\?look=/);
  assert.equal((await query('SELECT count(*)::int AS n FROM ai_generations'))[0].n,1);
  assert.equal(calls.some(c=>c.path.endsWith('/generate')),false);
 }finally{globalThis.fetch=transport;}
});

test('booking category fills service and exact time automatically selects an available stylist',async()=>{
 mount(BookingForm,{},'service=hair-design',true);
 await waitFor(()=>assert.notEqual(screen.getByLabelText('Service',{exact:true}).value,''));
 await waitFor(()=>assert.equal(screen.getByLabelText(/Preferred Aesthetician/).value,S));
 fireEvent.click(screen.getByRole('button',{name:'Face & Laser'}));
 await waitFor(()=>assert.equal(screen.getByLabelText('Service',{exact:true}).value!=='',true));
 await waitFor(()=>assert.equal(screen.getByLabelText(/Preferred Aesthetician/).value,S));
 fireEvent.click(screen.getByRole('button',{name:'Continue to appointment time'}));
 fireEvent.change(screen.getByLabelText(/Date \(Philippine time\)/),{target:{value:'2030-10-17'}});
 await waitFor(()=>assert.equal(screen.getByLabelText('Time',{exact:true}).disabled,false));
 fireEvent.change(screen.getByLabelText('Time',{exact:true}),{target:{value:'10:30'}});
 await waitFor(()=>assert.ok(screen.getByText(/Aesthetician: Stylist One/)));
 assert.ok(calls.some(call=>call.path==='/api/stylists'&&call.search.includes('appointmentDate=')));
});

test('calendar disables overlapping times and keeps the selected stylist',async()=>{
 await transport('/api/appointments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({serviceName:"Women's Cut & Blowdry",serviceType:'hair',appointmentDate:'2030-10-17T01:00:00Z',stylistId:S})});
 mount(BookingForm,{},'service=hair-design',true);await screen.findByLabelText('Service',{exact:true});
 fireEvent.change(screen.getByLabelText('Service',{exact:true}),{target:{value:"Women's Cut & Blowdry"}});
 await waitFor(()=>assert.equal(screen.getByLabelText(/Preferred Aesthetician/).value,S));
 fireEvent.change(screen.getByLabelText(/Preferred Aesthetician/),{target:{value:S}});
 fireEvent.click(screen.getByRole('button', { name: 'Continue to appointment time' }));
 fireEvent.change(screen.getByLabelText(/Date \(Philippine time\)/),{target:{value:'2030-10-17'}});
 await waitFor(()=>assert.equal(screen.getByLabelText('Time',{exact:true}).disabled,false));
 const select=screen.getByLabelText('Time',{exact:true});
 for(const time of ['09:00','09:30','10:00'])assert.notEqual([...select.options].find(o=>o.value===time)?.disabled,false);
 assert.equal([...select.options].find(o=>o.value==='10:30')?.disabled,false);
 assert.equal(screen.getByLabelText(/Preferred Aesthetician/).value,S);
 fireEvent.change(select,{target:{value:'10:30'}});
 fireEvent.click(screen.getByRole('button',{name:'← Back'}));
 assert.equal(screen.getByLabelText('Service',{exact:true}).value,"Women's Cut & Blowdry");
 assert.equal(screen.getByLabelText(/Preferred Aesthetician/).value,S);
 fireEvent.click(screen.getByRole('button', { name: 'Continue to appointment time' }));
 assert.equal(screen.getByLabelText(/Date \(Philippine time\)/).value,'2030-10-17');
 assert.equal(screen.getByRole('combobox',{name:'Time',exact:true}).value,'10:30');
 fireEvent.click(screen.getByRole('button',{name:'Confirm Booking'}));
 await screen.findByText('Appointment confirmed');assert.equal((await query('SELECT count(*)::int AS n FROM appointments'))[0].n,2);
});


test('look-aware booking can reload a temporarily unavailable saved look',async()=>{
 const response=await transport('/api/saved-looks',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({feature:'nails',styleId:result.style.id,image:result.image.data_url,status:'completed',sourceKind:'manual'})});
 const id=(await response.json()).look.id;let reads=0;
 globalThis.fetch=async(input,init)=>{
  if(String(input)==='/api/saved-looks/'+id&&++reads===1)return Response.json({error:'Temporary saved look failure'},{status:503});
  return transport(input,init);
 };
 try{
  mount(BookingForm,{},'look='+id,true);await screen.findByText('Temporary saved look failure');
  fireEvent.click(screen.getByRole('button',{name:'Retry loading look'}));
  await screen.findByText('Booking with Nude Pink Gloss');assert.equal(reads,2);
  assert.equal(screen.getByLabelText('Service',{exact:true}).value,'Classic Manicure');
 }finally{globalThis.fetch=transport;}
});


let oversizedSavePng, compactSaveJpeg;
for(const feature of ['nails','hairstyle','makeup'])test(feature+' oversized generated look saves and books using one bounded copy',async()=>{
 if(!oversizedSavePng){
  oversizedSavePng=await sharp({create:{width:2048,height:2048,channels:3,background:'#c09090'}}).png({compressionLevel:0}).toBuffer();
  compactSaveJpeg='data:image/jpeg;base64,'+(await sharp(oversizedSavePng).jpeg({quality:92}).toBuffer()).toString('base64');
 }
 assert.ok(oversizedSavePng.length>8*1024*1024);
 const original='data:image/png;base64,'+oversizedSavePng.toString('base64'),styleId=Object.keys(catalog[feature])[0];
 const generated={status:'completed',style:{id:styleId,name:catalog[feature][styleId].name,status:'available'},image:{data_url:original,content_type:'image/png',width:2048,height:2048}};
 const tooLarge=await transport('/api/saved-looks',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({feature,styleId,image:original,status:'completed',sourceKind:'manual'})});
 assert.equal(tooLarge.status,413);assert.equal((await tooLarge.json()).error,'Request is too large.');calls=[];
 const imageDescriptor=Object.getOwnPropertyDescriptor(globalThis,'Image'),proto=window.HTMLCanvasElement.prototype;
 const getContext=proto.getContext,toDataURL=proto.toDataURL;let encodes=0;
 class Preview {naturalWidth=2048;naturalHeight=2048;onload=null;onerror=null;set src(value){if(value)queueMicrotask(()=>this.onload?.());}}
 Object.defineProperty(globalThis,'Image',{configurable:true,value:Preview});
 proto.getContext=function(){return {fillStyle:'',fillRect(){},drawImage(){}};};
 proto.toDataURL=function(type){assert.equal(type,'image/jpeg');encodes++;return compactSaveJpeg;};
 try{
  mount(SavedLookActions,{feature,result:generated});
  await screen.findByText('Large previews use a smaller saved copy. Download keeps the original image.');
  fireEvent.click(screen.getByRole('button',{name:'Save Look'}));
  await screen.findByRole('button',{name:'Saved to My Looks'});
  fireEvent.click(screen.getByRole('button',{name:'Book This Look'}));
  await waitFor(()=>assert.equal(pushes.length,1));assert.match(pushes[0],/^\/booking\?look=/);
  const [row]=await query('SELECT id,generated_image_url AS image,image_bytes AS bytes FROM ai_generations');
  assert.equal(row.image,compactSaveJpeg);assert.ok(row.bytes<=2*1024*1024);assert.equal(generated.image.data_url,original);assert.equal(encodes,1);
  const posts=calls.filter(c=>c.path==='/api/saved-looks'&&c.method==='POST');assert.equal(posts.length,1);assert.ok(posts[0].body.length<3*1024*1024);
  assert.equal(calls.some(c=>c.path.includes('/generate')),false);
  cleanup();mount(BookingForm,{},'look='+row.id,true);await screen.findByText('Booking with '+generated.style.name);
  const service=feature==='nails'?'Gel Manicure':feature==='hairstyle'?"Women's Cut & Blowdry":'Makeup Application';
  fireEvent.change(screen.getByLabelText('Service',{exact:true}),{target:{value:service}});
  await waitFor(()=>assert.equal(screen.getByLabelText(/Preferred Aesthetician/).disabled,false));
  fireEvent.change(screen.getByLabelText(/Preferred Aesthetician/),{target:{value:S}});
  fireEvent.click(screen.getByRole('button', { name: 'Continue to appointment time' }));
  fireEvent.change(screen.getByLabelText(/Date \(Philippine time\)/),{target:{value:'2030-10-17'}});
  await waitFor(()=>assert.equal(screen.getByLabelText('Time',{exact:true}).disabled,false));
  fireEvent.change(screen.getByLabelText('Time',{exact:true}),{target:{value:'10:30'}});
  fireEvent.click(screen.getByRole('button',{name:'Confirm Booking'}));await screen.findByText('Appointment confirmed');
  assert.equal((await query('SELECT ai_generation_id FROM appointments'))[0].ai_generation_id,row.id);
 }finally{
  proto.getContext=getContext;proto.toDataURL=toDataURL;
  if(imageDescriptor)Object.defineProperty(globalThis,'Image',imageDescriptor);else Reflect.deleteProperty(globalThis,'Image');
 }
});


test('saved preset preselects its database service and preserves manual choice on date changes',async()=>{
 const response=await transport('/api/saved-looks',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({feature:'nails',styleId:result.style.id,image:result.image.data_url,status:'completed',sourceKind:'manual'})});
 const id=(await response.json()).look.id;mount(BookingForm,{},'look='+id,true);await screen.findByText('Booking with Nude Pink Gloss');
 await waitFor(()=>assert.equal(screen.getByLabelText('Service',{exact:true}).value,'Classic Manicure'));
 fireEvent.change(screen.getByLabelText('Service',{exact:true}),{target:{value:'Gel Manicure'}});
 fireEvent.change(screen.getByLabelText(/Date \(Philippine time\)/),{target:{value:'2030-10-17'}});
 await waitFor(()=>assert.equal(screen.getByLabelText('Time',{exact:true}).disabled,false));
 assert.equal(screen.getByLabelText('Service',{exact:true}).value,'Gel Manicure');
 fireEvent.change(screen.getByLabelText(/Date \(Philippine time\)/),{target:{value:'2030-10-18'}});
 await waitFor(()=>assert.equal(screen.getByLabelText('Time',{exact:true}).disabled,false));assert.equal(screen.getByLabelText('Service',{exact:true}).value,'Gel Manicure');
});


// Lifecycle tests need an admitted booking, independent of the current closing time.
function lifecycleClock(t) {
 const clock=new Date();clock.setUTCDate(clock.getUTCDate()-1);clock.setUTCHours(4,0,0,0);
 const stamp=clock.getTime();t.mock.method(Date,'now',()=>stamp);deps.now=()=>stamp;
 t.mock.method(deps.store,'processNoShows',()=>query('SELECT beautycore_process_no_shows($1::timestamptz) AS processed',[clock.toISOString()]));
 t.after(()=>{delete deps.now;});
}

test('service controls start work, request a stop reason and confirm completion with actual timing',async(t)=>{
 lifecycleClock(t);
 const scheduled=new Date(Date.now()+60000).toISOString();
 const response=await transport('/api/appointments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({serviceName:"Women's Cut & Blowdry",serviceType:'hair',appointmentDate:scheduled,stylistId:S})});assert.equal(response.status,201);const id=(await response.json()).appointment.id;actor=S;
 function Harness(){const [row,setRow]=React.useState({id,status:'confirmed',appointmentDate:scheduled});const load=async()=>setRow((await(await transport('/api/appointments/'+id)).json()).appointment);return React.createElement(React.Fragment,null,React.createElement(ServiceControls,{id,status:row.status,appointmentDate:row.appointmentDate,record:row,onUpdated:load}),React.createElement(ServiceCompletion,{id,status:row.status,onCompleted:load}));}
 mount(Harness);
 assert.equal(screen.getByRole('button',{name:'Mark as Completed'}).disabled,true);
 const premature=await transport('/api/appointments/'+id+'/complete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({products:[]})});
 assert.equal(premature.status,409);
 assert.match((await premature.json()).error,/Start Service/);
 assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[id]))[0].status,'confirmed');
 fireEvent.click(screen.getByRole('button',{name:'Start Service'}));
 await waitFor(async()=>assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[id]))[0].status,'in_progress'));
 await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Mark as Completed'}).disabled,false));
 await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Start Service'}).disabled,true));
 fireEvent.click(screen.getByRole('button',{name:'Stop Service'}));fireEvent.change(screen.getByLabelText('Stop reason'),{target:{value:'completed'}});fireEvent.click(screen.getByRole('button',{name:'Record completion'}));
 assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[id]))[0].status,'in_progress');
 fireEvent.click(await screen.findByRole('button',{name:'Confirm completion'}));
 await waitFor(async()=>assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[id]))[0].status,'completed'));
 const [tracking]=await query('SELECT started_at,ended_at FROM appointment_service_tracking WHERE appointment_id=$1',[id]);assert.ok(tracking.started_at);assert.ok(tracking.ended_at);
});

test('manual no-show is confirmed before it changes status and the client sees the retained record',async(t)=>{
 lifecycleClock(t);
 const response=await transport('/api/appointments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({serviceName:"Women's Cut & Blowdry",serviceType:'hair',appointmentDate:new Date(Date.now()+60000).toISOString(),stylistId:S})});const id=(await response.json()).appointment.id;
 const scheduled=new Date(Date.now()-300000).toISOString();await query("UPDATE appointments SET appointment_date=$2::timestamptz AT TIME ZONE 'UTC' WHERE id=$1",[id,scheduled]);actor=S;
 mount(ServiceControls,{id,status:'confirmed',appointmentDate:scheduled,record:{},onUpdated:()=>{}});
 fireEvent.click(screen.getByRole('button',{name:'Stop Service'}));fireEvent.change(screen.getByLabelText('Stop reason'),{target:{value:'no_show'}});fireEvent.change(screen.getByLabelText('Service outcome explanation'),{target:{value:'Customer confirmed they cannot attend'}});fireEvent.click(screen.getByRole('button',{name:'Review outcome'}));
 assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[id]))[0].status,'confirmed');
 fireEvent.click(screen.getByRole('button',{name:'Confirm outcome'}));await waitFor(async()=>assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[id]))[0].status,'no_show'));
 cleanup();actor=C;mount(ClientAppointments);fireEvent.click(screen.getByRole('button',{name:/All/}));await screen.findByText('No-Show');assert.equal((await query('SELECT count(*)::int AS n FROM appointments'))[0].n,1);
});


test('inventory dialog keeps keyboard focus, preserves stock input when help toggles and restores focus on close',async()=>{
 actor=A;
 await query("INSERT INTO inventory(product_name,category,current_stock) VALUES('Focus test product','Hair Care',100)");
 mount(InventoryWorkspace);
 const opener=await screen.findByRole('button',{name:'Stock transaction'});
 opener.focus();fireEvent.click(opener);
 const stockDialog=screen.getByRole('dialog');
 const closeStock=within(stockDialog).getByRole('button',{name:'Close inventory dialog'});
 assert.ok(document.activeElement===closeStock,'Expected focus on Close, got '+document.activeElement?.tagName);
 fireEvent.keyDown(closeStock,{key:'Tab',shiftKey:true});
 assert.ok(document.activeElement===within(stockDialog).getByLabelText('Reason (optional)'),'Expected focus on the last enabled field');
 fireEvent.keyDown(document.activeElement,{key:'Tab'});assert.ok(document.activeElement===closeStock,'Expected focus on Close, got '+document.activeElement?.tagName);
 const explain=within(stockDialog).getByRole('button',{name:'How this works'});
 assert.equal(explain.getAttribute('aria-expanded'),'false');fireEvent.click(explain);
 assert.equal(explain.getAttribute('aria-expanded'),'true');
 assert.ok(within(stockDialog).getByRole('heading',{name:'Transaction types explained'}));
 fireEvent.click(explain);assert.equal(explain.getAttribute('aria-expanded'),'false');
 const quantity=screen.getByLabelText(/Quantity \(/);fireEvent.change(quantity,{target:{value:'4'}});
 fireEvent.click(explain);fireEvent.click(explain);assert.equal(quantity.value,'4');
 fireEvent.keyDown(stockDialog,{key:'Escape'});
 assert.ok(!screen.queryByRole('dialog'),'Inventory dialog should close');assert.ok(document.activeElement===opener,'Expected focus returned to opener');
 assert.equal(document.body.style.overflow,'');
 assert.equal((await query('SELECT count(*)::int AS n FROM inventory_transactions'))[0].n,0);
});

test('inventory UI adds a real product, records a purchase, configures a service and deducts actual completion usage',async()=>{
 actor=A;await query("UPDATE inventory_policy SET shortage_policy='block',expiry_warning_days=30");mount(InventoryWorkspace);
 await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Add product',exact:true}).disabled,false));
 fireEvent.click(screen.getByRole('button',{name:'Add product',exact:true}));
 fireEvent.change(screen.getByLabelText('Product name',{exact:true}),{target:{value:'Salon Shampoo'}});
 fireEvent.change(screen.getByLabelText('Brand — required'),{target:{value:'Salon Brand'}});
 fireEvent.change(screen.getByLabelText('Category',{exact:true}),{target:{value:'Hair Care and Hair Treatment Products'}});
 fireEvent.change(screen.getByLabelText('Stock unit'),{target:{value:'ml'}});
 fireEvent.change(screen.getByLabelText('Quantity to add (ml)'),{target:{value:'100'}});
 fireEvent.change(screen.getByLabelText('Purchase cost per stock unit (PHP)'),{target:{value:'2'}});
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Add product',exact:true}));
 await screen.findByRole('button',{name:'Salon Shampoo'});
 const item=(await query("SELECT id FROM inventory WHERE product_name='Salon Shampoo'"))[0].id;
 fireEvent.click(screen.getByRole('button',{name:'Stock transaction'}));
 fireEvent.change(screen.getByLabelText('Quantity (ml)'),{target:{value:'5'}});fireEvent.change(screen.getByLabelText('Receipt / reference (optional)'),{target:{value:'P-01'}});
 fireEvent.click(screen.getByRole('button',{name:'Confirm transaction'}));await screen.findByText('Stock transaction recorded.');
 assert.equal(Number((await query('SELECT current_stock FROM inventory WHERE id=$1',[item]))[0].current_stock),105);
 fireEvent.click(screen.getByRole('button',{name:'service supplies',exact:true}));
 const service=(await query('SELECT id FROM salon_services WHERE name=$1',["Women's Cut & Blowdry"]))[0].id;
 fireEvent.change(screen.getByLabelText('Salon service'),{target:{value:service}});
 await waitFor(()=>assert.ok([...screen.getByLabelText('Required product',{exact:true}).options].some(o=>o.value===item)),{timeout:3000});
 fireEvent.change(screen.getByLabelText('Required product',{exact:true}),{target:{value:item}});
 fireEvent.change(screen.getByLabelText('Estimated quantity (ml)'),{target:{value:'10'}});fireEvent.click(screen.getByRole('button',{name:'Add requirement'}));fireEvent.click(screen.getByRole('button',{name:'Save service requirements'}));
 await waitFor(async()=>assert.equal((await query('SELECT count(*)::int AS n FROM service_inventory_requirements WHERE service_id=$1',[service]))[0].n,1));
 cleanup();actor=C;const response=await transport('/api/appointments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({serviceId:service,stylistId:S,appointmentDate:'2030-10-17T02:00:00Z'})});assert.equal(response.status,201);const id=(await response.json()).appointment.id;
 await query("SELECT set_config('beautycore.lifecycle_action','start',false)");await query("UPDATE appointments SET status='in_progress' WHERE id=$1",[id]);
 actor=S;mount(ServiceCompletion,{id,status:'in_progress',onCompleted:()=>{}});fireEvent.click(screen.getByRole('button',{name:'Mark as Completed'}));
 await waitFor(()=>assert.equal(screen.getByLabelText('Quantity used').value,'10'));
 const [selectedBatch]=await query('SELECT id FROM inventory_batches WHERE inventory_id=$1 ORDER BY created_at LIMIT 1',[item]);fireEvent.change(await screen.findByLabelText('Batch number for product 1'),{target:{value:selectedBatch.id}});
 fireEvent.change(screen.getByLabelText('Quantity used'),{target:{value:'8'}});fireEvent.change(screen.getByLabelText(/Reason for actual quantity change/),{target:{value:'Less required for this treatment'}});
 fireEvent.click(screen.getByRole('button',{name:'Confirm completion'}));await waitFor(async()=>assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[id]))[0].status,'completed'));
 assert.equal(Number((await query('SELECT current_stock FROM inventory WHERE id=$1',[item]))[0].current_stock),97);
 assert.equal((await query("SELECT count(*)::int AS n FROM inventory_transaction_details WHERE kind='service_consumption'"))[0].n,1);
});

test('inventory category form saves expiration rules and immediately applies them to Add Product',async()=>{
 actor=A;mount(InventoryWorkspace);
 fireEvent.click(screen.getByRole('button',{name:'Add product category'}));
 const dialog=within(screen.getByRole('dialog'));
 fireEvent.change(dialog.getByLabelText('Category name'),{target:{value:'Nail Polish UI Test'}});
 fireEvent.change(dialog.getByLabelText('Product type'),{target:{value:'consumable'}});
 fireEvent.click(dialog.getByRole('radio',{name:'Yes'}));
 fireEvent.click(dialog.getByRole('button',{name:'Save category'}));
 const expiry=await dialog.findByLabelText('Expiration date — required for a batch');
 assert.equal(dialog.getByLabelText('Category',{exact:true}).value,'Nail Polish UI Test');
 assert.equal(dialog.getByLabelText('Category',{exact:true}).value,'Nail Polish UI Test');
 fireEvent.change(dialog.getByLabelText('Product name',{exact:true}),{target:{value:'Salon Polish'}});
 fireEvent.change(dialog.getByLabelText('Brand — required'),{target:{value:'Salon Brand'}});
 fireEvent.change(dialog.getByLabelText('Quantity to add (piece)'),{target:{value:'3'}});
 assert.equal(expiry.required,true);
 fireEvent.change(expiry,{target:{value:'2099-06-01'}});
 fireEvent.click(dialog.getByRole('button',{name:'Add product',exact:true}));
 await screen.findByRole('button',{name:'Salon Polish'});
 const stored=await query(`SELECT c.requires_expiration,b.expiration_date::text AS expiry
   FROM inventory_categories c JOIN inventory i ON lower(i.category)=lower(c.name)
   JOIN inventory_batches b ON b.inventory_id=i.id WHERE i.product_name='Salon Polish'`);
 assert.equal(stored[0].requires_expiration,true);
 assert.equal(stored[0].expiry,'2099-06-01');
 fireEvent.click(screen.getByRole('button',{name:'Add product category'}));
 const noExpiryDialog=within(screen.getByRole('dialog'));
 fireEvent.change(noExpiryDialog.getByLabelText('Category name'),{target:{value:'Salon Tools UI Test'}});
 fireEvent.change(noExpiryDialog.getByLabelText('Product type'),{target:{value:'equipment'}});
 fireEvent.click(noExpiryDialog.getByRole('radio',{name:'No'}));
 fireEvent.click(noExpiryDialog.getByRole('button',{name:'Save category'}));
 await noExpiryDialog.findByLabelText('Brand — required');
 assert.equal(noExpiryDialog.queryByLabelText('Expiration date — required for a batch'),null);
 assert.equal(noExpiryDialog.getByLabelText('Product type — from category').value,'Reusable equipment');
 fireEvent.change(noExpiryDialog.getByLabelText('Product name',{exact:true}),{target:{value:'Salon Brush UI'}});
 fireEvent.change(noExpiryDialog.getByLabelText('Brand — required'),{target:{value:'Salon Brand'}});
 fireEvent.change(noExpiryDialog.getByLabelText('Quantity to add (piece)'),{target:{value:'1'}});
 fireEvent.click(noExpiryDialog.getByRole('button',{name:'Add product',exact:true}));
 await screen.findByRole('button',{name:'Salon Brush UI'});
 const noExpiryStored=await query(`SELECT c.requires_expiration,d.item_type AS type,b.expiration_date
   FROM inventory_categories c JOIN inventory i ON lower(i.category)=lower(c.name)
   JOIN inventory_details d ON d.inventory_id=i.id JOIN inventory_batches b ON b.inventory_id=i.id
   WHERE i.product_name='Salon Brush UI'`);
 assert.equal(noExpiryStored[0].requires_expiration,false);
 assert.equal(noExpiryStored[0].type,'equipment');
 assert.equal(noExpiryStored[0].expiration_date,null);
});

test('inventory suppliers, history and reports expose real records while staff have read-only controls',async()=>{
 actor=A;mount(InventoryWorkspace);fireEvent.click(screen.getByRole('button',{name:'suppliers',exact:true}));fireEvent.click(screen.getByRole('button',{name:'Add supplier'}));
 fireEvent.change(screen.getByLabelText('Supplier name'),{target:{value:'Salon Supplier'}});fireEvent.change(screen.getByLabelText('email',{exact:true}),{target:{value:'supplier@example.invalid'}});fireEvent.click(screen.getByRole('button',{name:'Save supplier'}));
 await screen.findByRole('button',{name:/Salon Supplier/});assert.equal((await query('SELECT count(*)::int AS n FROM inventory_suppliers'))[0].n,1);
 fireEvent.click(screen.getByRole('button',{name:'transactions',exact:true}));await screen.findByRole('heading',{name:'Stock and purchase history'});
 fireEvent.click(screen.getByRole('button',{name:'reports',exact:true}));await screen.findByRole('heading',{name:'Inventory reports & controls'});
 cleanup();actor=S;mount(InventoryWorkspace,{readOnly:true});await screen.findByRole('heading',{name:'Salon Supplies'});assert.equal(screen.queryByRole('button',{name:'Add product',exact:true}),null);assert.equal(screen.queryByRole('button',{name:'suppliers',exact:true}),null);
});
test('financial preview defaults to daily, reflects staff totals, filters dates and exports the same rows',async(t)=>{
 actor=A;
 const [first]=await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price,completed_at) VALUES($1,$2,'Paid haircut','hair',clock_timestamp(),'completed',999,clock_timestamp()) RETURNING id",[C,S]);
 await query("SELECT beautycore_record_payment($1,$2,$3,999,'cash',NULL,gen_random_uuid())",[C,first.id,A]);
 await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price,completed_at) VALUES($1,$2,'Unpaid manicure','nail',clock_timestamp(),'completed',500,clock_timestamp())",[C,S]);
 mount(CommissionReport,{scope:'admin',financial:true});await screen.findByRole('heading',{name:'Totals for each stylist'});
 assert.equal(screen.getByLabelText('Report period').value,'day');
 assert.match(screen.getByText('Total completed service sales',{exact:true}).parentElement.textContent,/₱1,499/);
 assert.match(screen.getByText('Staff commissions (30%)',{exact:true}).parentElement.textContent,/₱449.70/);
 assert.match(screen.getByText('Company service share (70%)',{exact:true}).parentElement.textContent,/₱1,049.30/);
 const dailyTable=screen.getByRole('heading',{name:'Daily totals'}).closest('section');
 assert.ok(within(dailyTable).getByRole('columnheader',{name:'Earned commission · 30% (₱)'}));
 assert.match(dailyTable.textContent,/Aesthetician earnings = completed service sales × 30%/);
 assert.equal(dailyTable.querySelector('tbody tr').cells[3].textContent,'₱449.70');
 assert.ok(within(dailyTable).getByText('₱449.70'));
 let savedBlob;const nativeCreate=URL.createObjectURL,nativeRevoke=URL.revokeObjectURL;
 Object.defineProperty(URL,'createObjectURL',{configurable:true,value:b=>{savedBlob=b;return 'blob:test';}});Object.defineProperty(URL,'revokeObjectURL',{configurable:true,value:()=>{}});
 t.mock.method(dom.window.HTMLAnchorElement.prototype,'click',()=>{});
 try{fireEvent.click(screen.getByRole('button',{name:'Export Excel (.xlsx)'}));await waitFor(()=>assert.ok(savedBlob));assert.equal(savedBlob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');const bytes=await savedBlob.text();assert.ok(bytes.includes('Paid haircut'));assert.ok(bytes.includes('<v>449.7</v>'));}finally{Object.defineProperty(URL,'createObjectURL',{configurable:true,value:nativeCreate});Object.defineProperty(URL,'revokeObjectURL',{configurable:true,value:nativeRevoke});}
 fireEvent.change(screen.getByLabelText('Service category'),{target:{value:'nail'}});fireEvent.click(screen.getByRole('button',{name:'Generate report'}));
 await waitFor(()=>assert.match(screen.getByText('Total completed service sales',{exact:true}).parentElement.textContent,/₱500/));
 assert.match(screen.getByText('Staff commissions (30%)',{exact:true}).parentElement.textContent,/₱150/);
 cleanup();actor=S;mount(CommissionReport,{scope:'stylist'});await screen.findByRole('heading',{name:'Daily totals'});assert.equal(screen.queryByLabelText('Stylist'),null);assert.equal(screen.queryByText('Company service share (70%)'),null);assert.match(screen.getByText('My commission (30%)').parentElement.textContent,/₱449.70/);
 const earnedService=screen.getByText('Paid haircut').closest('button');
 assert.match(earnedService.textContent,/₱299\.70/);
 assert.match(earnedService.textContent,/Service total ₱999\.00/);
 fireEvent.click(earnedService);
 assert.ok(await screen.findByRole('dialog',{name:'Paid haircut'}));
 fireEvent.click(screen.getByRole('button',{name:'Close details'}));
 const stylistDaily=screen.getByRole('heading',{name:'Daily totals'}).closest('section');
 assert.equal(within(stylistDaily).queryByRole('columnheader',{name:'Paid eligible sales (₱)'}),null);
 assert.ok(within(stylistDaily).getByText('₱1,499.00'));
 assert.ok(within(stylistDaily).getByText('₱449.70'));
 fireEvent.change(screen.getByLabelText('Service category'),{target:{value:'nail'}});
 fireEvent.change(screen.getByLabelText('Payment status'),{target:{value:'Unpaid'}});
 fireEvent.click(screen.getByRole('button',{name:'Apply filters'}));
 await waitFor(()=>assert.match(screen.getByText('My commission (30%)').parentElement.textContent,/₱150\.00/));
 assert.match(screen.getByRole('group',{name:'Current report filters'}).textContent,/Category: nail.*Payment: Unpaid/);
 fireEvent.click(screen.getByRole('button',{name:'Reset filters'}));
 assert.equal(screen.getByLabelText('Report period').value,'month');
 assert.equal(screen.getByLabelText('Service category').value,'');
 assert.equal(screen.getByLabelText('Payment status').value,'');
 await waitFor(()=>assert.match(screen.getByText('My commission (30%)').parentElement.textContent,/₱449\.70/),{timeout:7000,interval:30});
});


test('Finance balances lists only completed services, records partial and final receipts and enforces admin access',async()=>{
 const [visit]=await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,'Unpaid service','hair','2030-10-17 02:00','in_progress',100) RETURNING id",[C,S]);
 await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,'Cancelled service','hair','2030-10-18 02:00','cancelled',200),($1,$2,'Unpriced service','hair','2030-10-19 02:00','pending',NULL),($1,$2,'Free service','hair','2030-10-20 02:00','confirmed',0)",[C,S]);
 await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,'Pending service','hair','2030-10-21 02:00','pending',120),($1,$2,'Confirmed service','hair','2030-10-22 02:00','confirmed',130),($1,$2,'In-progress service','hair','2030-10-23 02:00','in_progress',140),($1,$2,'No-show service','hair','2030-10-24 02:00','no_show',150)",[C,S]);
 actor=A;assert.equal((await (await transport('/api/admin/payment-balances')).json()).total,0);
 actor=S;assert.equal((await transport('/api/appointments/'+visit.id+'/complete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({products:[]})})).status,200);
 for(const role of [null,C,S]) { actor=role;assert.equal((await transport('/api/admin/payment-balances')).status,role===null?401:403); }
 actor=A;const initial=await (await transport('/api/admin/payment-balances')).json();assert.equal(initial.total,1);assert.equal(initial.outstandingTotal,100);
 actor=A;mount(AdminFinance);
 fireEvent.click(screen.getByRole('button',{name:'Payments & Balances'}));
 await screen.findByText('Unpaid service');assert.equal(screen.queryByText('Cancelled service'),null);assert.equal(screen.queryByText('Unpriced service'),null);assert.equal(screen.queryByText('Free service'),null);
 fireEvent.change(screen.getByRole('searchbox',{name:'Search payments and balances'}),{target:{value:'no matching service'}});
 fireEvent.click(screen.getByRole('button',{name:'Apply filters'}));
 await screen.findByText('No services awaiting payment');
 fireEvent.click(screen.getByRole('button',{name:'Reset filters'}));
 await screen.findByText('Unpaid service');
 const pay=async(amount,ref)=>{
   fireEvent.click(await screen.findByRole('button',{name:'Record payment for Client One, Unpaid service'}));
   await screen.findByRole('dialog',{name:'Record payment · Client One'});
   fireEvent.change(screen.getByLabelText('Amount received (whole pesos)'),{target:{value:String(amount)}});
   fireEvent.change(screen.getByLabelText('Receipt/reference (optional)'),{target:{value:ref}});
   fireEvent.click(screen.getByLabelText('I have verified that this payment was received.'));
   fireEvent.click(screen.getByRole('button',{name:'Save payment receipt'}));
   await waitFor(()=>assert.ok(!screen.queryByRole('dialog'),'Payment dialog should close after confirmed save'));
 };
 await pay(40,'Partial receipt');await screen.findByText('Partially paid');
 const partial=await (await transport('/api/admin/payment-balances?status=partial&q=Unpaid')).json();assert.equal(partial.total,1);assert.equal(partial.outstandingTotal,60);assert.equal(partial.appointments[0].paidAmount,40);
 await pay(60,'Balance receipt');await screen.findByText('No services awaiting payment');
 assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[visit.id]))[0].status,'completed');
 assert.equal(Number((await query('SELECT commission_amount FROM appointment_commissions WHERE appointment_id=$1',[visit.id]))[0].commission_amount),30);
 assert.equal((await query('SELECT count(*)::int AS n,sum(amount)::int AS amount FROM appointment_payments'))[0].amount,100);
 fireEvent.click(screen.getByRole('button',{name:'Payments Received'}));await screen.findByText('Balance receipt');assert.ok(screen.getByText('Partial receipt'));
 fireEvent.change(screen.getByRole('searchbox',{name:'Search payments'}),{target:{value:'no matching receipt'}});
 fireEvent.click(screen.getByRole('button',{name:'Apply filters'}));
 await screen.findByText('No matching payment receipts');
 fireEvent.click(screen.getByRole('button',{name:'Reset filters'}));
 await screen.findByText('Balance receipt');
});

test('admin and aesthetician sessions refresh commission at completion and payments never duplicate it',async()=>{
 const [visit]=await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,'Sync test manicure','nail','2030-10-17T02:00:00','in_progress',100) RETURNING id",[C,S]);
 const adminSession=mount(CommissionReport,{scope:'admin',financial:true});
 const stylistSession=mount(CommissionReport,{scope:'stylist'});
 await screen.findByText('My commission (30%)');
 await waitFor(()=>assert.match(screen.getByText('My commission (30%)').parentElement.textContent,/₱0\.00/));
 const reportFilters=calls.filter(call=>call.path==='/api/stylist/earnings').at(-1).search;
 actor=S;
 const started=performance.now();
 const completed=await transport('/api/appointments/'+visit.id+'/complete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({products:[]})});
 assert.equal(completed.status,200);
 await waitFor(()=>assert.match(screen.getByText('My commission (30%)').parentElement.textContent,/₱30\.00/),{timeout:7000,interval:30});
 await waitFor(()=>assert.match(screen.getByText('Staff commissions (30%)').parentElement.textContent,/₱30\.00/),{timeout:7000,interval:30});
 const before=await query('SELECT * FROM appointment_commissions WHERE appointment_id=$1',[visit.id]);
 for(const amount of [40,60]){
  actor=A;
  const response=await transport('/api/admin/clients/'+C+'/payments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({appointmentId:visit.id,requestId:crypto.randomUUID(),amount,method:'cash',reference:'Confirmed payment'})});
  assert.equal(response.status,201);
  assert.deepEqual(await query('SELECT * FROM appointment_commissions WHERE appointment_id=$1',[visit.id]),before);
 }
 assert.equal(calls.filter(call=>call.path==='/api/stylist/earnings'&&call.search===reportFilters).length>1,true);
 assert.equal(before.length,1);
 assert.ok(adminSession.container.isConnected&&stylistSession.container.isConnected);
 console.log('Completion commission refreshed in '+Math.round(performance.now()-started)+'ms; partial/final receipts retained one commission.');
 cleanup();
});

test('aesthetician reported-consumption form searches products and deducts only the selected batch',async()=>{
 actor=A;
 await query("UPDATE inventory_policy SET consumption_mode='reported_only',shortage_policy='block'");
 const [category]=await query("SELECT name,requires_expiration FROM inventory_categories WHERE name ILIKE '%nail%' ORDER BY name LIMIT 1");
 const created=await transport('/api/inventory/products',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({productName:'Searchable Nail Polish',brand:'Studio Brand',category:category.name,unit:'piece',currentStock:0,active:true})});
 assert.equal(created.status,201);
 const item=(await created.json()).item.id;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date());
 const expiration=category.requires_expiration?`${Number(today.slice(0,4))+1}${today.slice(4)}`:null;
 const received=await transport('/api/inventory/batches',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({inventoryId:item,quantity:20,unit:'piece',dateReceived:today,expirationDate:expiration,requestId:crypto.randomUUID(),unitCost:10})});
 assert.equal(received.status,201);
 const batch=(await received.json()).batch;
 const [visit]=await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,'Reported use test','nail','2030-10-17T02:00:00','in_progress',100) RETURNING id",[C,S]);
 actor=S;mount(ServiceCompletion,{id:visit.id,status:'in_progress',onCompleted:()=>{},initiallyOpen:true});
 await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Add another product'}).disabled,false));
 fireEvent.click(screen.getByRole('button',{name:'Add another product'}));
 fireEvent.change(screen.getByLabelText('Product name for product 1'),{target:{value:`Searchable Nail Polish · Studio Brand (${(await query('SELECT product_code FROM inventory_details WHERE inventory_id=$1',[item]))[0].product_code})`}});
 await screen.findByDisplayValue(category.name);
 assert.equal(screen.getByLabelText('Quantity consumed').getAttribute('step'),'1');
 assert.equal(screen.getByLabelText('Quantity consumed').value,'1');
 const batchSelect=await screen.findByLabelText('Batch number for product 1');
 assert.ok([...batchSelect.options].some(option=>option.textContent.includes(batch.batch_code)&&option.textContent.includes('20 piece available')));
 fireEvent.change(batchSelect,{target:{value:batch.batch_id}});
 fireEvent.change(screen.getByLabelText('Quantity consumed'),{target:{value:'3'}});
 fireEvent.click(screen.getByRole('button',{name:'Confirm completion'}));
 await waitFor(async()=>assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[visit.id]))[0].status,'completed'));
 assert.equal(Number((await query('SELECT remaining_quantity FROM inventory_batches WHERE id=$1',[batch.batch_id]))[0].remaining_quantity),17);
 actor=S;
 const retry=await transport('/api/appointments/'+visit.id+'/complete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({products:[{inventoryId:item,batchId:batch.batch_id,consumeStock:true,productName:'Searchable Nail Polish',brand:'Studio Brand',quantity:3,unit:'piece'}]})});
 assert.equal(retry.status,200);
 assert.equal(Number((await query('SELECT remaining_quantity FROM inventory_batches WHERE id=$1',[batch.batch_id]))[0].remaining_quantity),17);
 assert.equal((await query('SELECT count(*)::int AS n FROM inventory_service_consumption WHERE appointment_id=$1',[visit.id]))[0].n,1);
});
