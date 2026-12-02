import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users, clientProfiles } from '@/db/schema';
import { getSession } from '@/lib/auth';
import { normalizePhilippineMobile, validBirthday } from '@/lib/client-registration';

/** GET /api/profile — the signed-in user plus their client profile. */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
    }

    const user = await db.query.users.findFirst({
      where: eq(users.id, session.userId),
      columns: { id: true, name: true, email: true, role: true, avatar: true, phone: true, createdAt: true },
      with: { profile: true },
    });

    if (!user) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    }

    return NextResponse.json({ user }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[api/profile GET]', error);
    return NextResponse.json({ error: 'Could not load profile.' }, { status: 500 });
  }
}

/** PATCH /api/profile — update this account's personal and contact details. */
export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
    }

    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return NextResponse.json({ error: 'Invalid profile details.' }, { status: 400 });
    const { name, avatar, phone, birthday, address, smsPromoConsent, hairPreferences, nailPreferences } = body;
    const isClient = session.role === 'client';
    if (isClient && typeof birthday === 'string' && birthday && !validBirthday(birthday))
      return NextResponse.json({ error: 'Enter a valid birthday that is not in the future.' }, { status: 400 });
    if (isClient && typeof address === 'string' && address.trim().length > 500)
      return NextResponse.json({ error: 'Address is too long.' }, { status: 400 });
    if (smsPromoConsent != null && typeof smsPromoConsent !== 'boolean')
      return NextResponse.json({ error: 'Invalid SMS preference.' }, { status: 400 });
    if (smsPromoConsent === true)
      return NextResponse.json({ error: 'Text messages are no longer available.' }, { status: 400 });
    const existingUser = isClient && (typeof phone === 'string' || smsPromoConsent === true)
      ? await db.query.users.findFirst({ where: eq(users.id, session.userId), columns: { phone: true } }) : null;
    const submittedPhone = typeof phone === 'string' ? phone.trim() : '';
    if (isClient && smsPromoConsent === true && !normalizePhilippineMobile(submittedPhone || existingUser?.phone || ''))
      return NextResponse.json({ error: 'Add a Philippine mobile number before enabling SMS updates.' }, { status: 400 });
    let phoneChanged = false;

    // Email and role are deliberately not editable here — changing email would
    // need re-verification, and role escalation must go through an admin.
    if (typeof name === 'string' || typeof avatar === 'string' || typeof phone === 'string') {
      const updates: Partial<typeof users.$inferInsert> = {};
      if (typeof name === 'string') {
        const trimmed = name.trim();
        if (!trimmed) {
          return NextResponse.json({ error: 'Name cannot be empty.' }, { status: 400 });
        }
        updates.name = trimmed.slice(0, 255);
      }
      if (typeof avatar === 'string') {
        if (avatar && (!/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar) || avatar.length > 550000))
          return NextResponse.json({ error: 'Choose a PNG or JPEG profile image up to 400 KB.' }, { status: 400 });
        updates.avatar = avatar || null;
      }
      if (typeof phone === 'string') {
        const trimmed = phone.trim();
        if (isClient) {
          if (!trimmed && existingUser?.phone)
            return NextResponse.json({ error: 'Your mobile number cannot be empty.' }, { status: 400 });
          if (trimmed) {
            const normalized = normalizePhilippineMobile(trimmed);
            if (!normalized) return NextResponse.json({ error: 'Enter a Philippine mobile number such as 0917 123 4567.' }, { status: 400 });
            updates.phone = normalized;
            phoneChanged = normalized !== normalizePhilippineMobile(existingUser?.phone ?? '');
          }
        } else {
          if (trimmed.length > 40 || (trimmed && !/^[+0-9(). -]{7,40}$/.test(trimmed)))
            return NextResponse.json({ error: 'Enter a valid contact number.' }, { status: 400 });
          updates.phone = trimmed || null;
        }
      }

      if (Object.keys(updates).length)
        await db.update(users).set(updates).where(eq(users.id, session.userId));
    }

    if (isClient && (typeof hairPreferences === 'string' || typeof nailPreferences === 'string' ||
      typeof birthday === 'string' || typeof address === 'string' || typeof smsPromoConsent === 'boolean' || phoneChanged)) {
      const prefs: Partial<typeof clientProfiles.$inferInsert> = {};
      if (typeof hairPreferences === 'string') prefs.hairPreferences = hairPreferences.slice(0, 2000);
      if (typeof nailPreferences === 'string') prefs.nailPreferences = nailPreferences.slice(0, 2000);
      if (typeof birthday === 'string') {
        prefs.birthday = birthday || null;
      }
      if (typeof address === 'string') {
        const trimmed = address.trim();
        prefs.address = trimmed || null;
      }

      const existing = await db.query.clientProfiles.findFirst({
        where: eq(clientProfiles.userId, session.userId),
      });
      if (phoneChanged) {
        // Consent for an old number does not carry over to a replacement number.
        prefs.smsPromoConsent = false;
        prefs.smsPromoConsentAt = null;
      } else if (typeof smsPromoConsent === 'boolean') {
        prefs.smsPromoConsent = smsPromoConsent;
        prefs.smsPromoConsentAt = smsPromoConsent
          ? existing?.smsPromoConsentAt ?? new Date() : null;
      }

      if (existing) {
        await db
          .update(clientProfiles)
          .set(prefs)
          .where(eq(clientProfiles.userId, session.userId));
      } else {
        await db.insert(clientProfiles).values({ userId: session.userId, ...prefs });
      }
    }

    const updated = await db.query.users.findFirst({
      where: eq(users.id, session.userId),
      columns: { id: true, name: true, email: true, role: true, avatar: true, phone: true },
      with: { profile: true },
    });

    return NextResponse.json({ user: updated }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[api/profile PATCH]', error);
    return NextResponse.json({ error: 'Could not save changes.' }, { status: 500 });
  }
}
