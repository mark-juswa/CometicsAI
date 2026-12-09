import type { Query } from './store';
import { fail } from './core';
import { serviceGroups, serviceDurationMinutes } from '../services';

export async function bookingStaff(query: Query, params: URLSearchParams, manage = false) {
  let serviceType = params.get('serviceType');
  let serviceName = params.get('serviceName') ?? '';
  const serviceId = params.get('serviceId');
  if (serviceId || serviceName) {
    const [service] = await query('SELECT name,service_type AS "serviceType" FROM salon_services WHERE active AND (($1::text IS NOT NULL AND id=$1) OR ($1::text IS NULL AND name=$2 AND ($3::text IS NULL OR service_type=$3)))', [serviceId, serviceName, serviceType]);
    if (!service) fail('Choose an active service from the salon catalog.');
    serviceType = String(service.serviceType);
    serviceName = String(service.name);
  }
  if (serviceType && !serviceGroups.some(group => group.serviceType === serviceType)) fail('Choose a valid service category.');
  const date = params.get('appointmentDate');
  if (date && (!/(?:Z|[+-]\d{2}:\d{2})$/.test(date) || !Number.isFinite(Date.parse(date)))) fail('Invalid appointment time.');
  return query(`SELECT u.id,u.name,u.avatar,u.is_active AS "isActive",CASE WHEN $1::boolean THEN u.email ELSE NULL END AS email,
    (SELECT round(avg(r.rating)::numeric,2)::float8 FROM appointment_reviews r WHERE r.stylist_id=u.id) AS rating,
    (SELECT count(*)::int FROM appointment_reviews r WHERE r.stylist_id=u.id) AS "reviewCount",
    EXISTS(SELECT 1 FROM stylist_work_settings w WHERE w.stylist_id=u.id AND w.available) AS "workAvailable",
    ARRAY(SELECT ss.service_type FROM stylist_specialties ss WHERE ss.stylist_id=u.id ORDER BY ss.service_type) AS specialties
    FROM users u WHERE u.role='stylist' AND ($1::boolean OR u.is_active)
    AND ($2::text IS NULL OR EXISTS(SELECT 1 FROM stylist_specialties ss WHERE ss.stylist_id=u.id AND ss.service_type=$2))
    AND ($1::boolean OR EXISTS(SELECT 1 FROM stylist_work_settings w WHERE w.stylist_id=u.id AND w.available))
    AND ($1::boolean OR $3::timestamptz IS NULL OR beautycore_work_available(u.id,$3::timestamptz,$4))
    AND ($3::timestamptz IS NULL OR NOT EXISTS(SELECT 1 FROM appointments a WHERE a.stylist_id=u.id AND a.status IN ('pending','confirmed','in_progress')
      AND ($3::timestamptz AT TIME ZONE 'UTC') < CASE WHEN a.status='in_progress' THEN greatest(a.appointment_date+make_interval(mins=>90),(date_trunc('minute',clock_timestamp())+interval '91 minutes') AT TIME ZONE 'UTC') ELSE a.appointment_date+make_interval(mins=>90) END
      AND a.appointment_date < ($3::timestamptz AT TIME ZONE 'UTC')+make_interval(mins=>$4)))
    ORDER BY u.name,u.id`, [manage,serviceType,date,serviceDurationMinutes(serviceName,serviceType ?? '')]);
}
