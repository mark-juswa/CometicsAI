# Email verification for client sign-up

The Client sign-up form can verify the email address with a six-digit code before creating an account. Codes expire after 10 minutes, have a one-minute resend cooldown and five attempts, and are consumed when registration succeeds. The mobile number remains a required contact field but is **not** verified by this email flow.

## EmailJS template

Keep the existing EmailJS service, public key, and private key on the server. Create an **Account verification** template with **To Email** set to `{{to_email}}`, subject `Your Andrea's verification code`, and body `Your verification code is {{verification_code}}. It expires in {{expires_in}}. Do not share this code.` Set its template ID as `EMAILJS_VERIFICATION_TEMPLATE_ID`.

EmailJS's [free plan](https://www.emailjs.com/pricing/) currently allows two templates and 200 requests per month. If both slots are used by booking and reminder templates, one template can serve verification and reminders using [conditional sections](https://www.emailjs.com/docs/user-guide/dynamic-variables-templates/). Set `EMAILJS_VERIFICATION_TEMPLATE_ID` to the reminder template's ID and edit that template:

- **Subject:** `{{#verification_code}}Your Andrea's verification code{{/verification_code}}{{^verification_code}}Your appointment at Andrea's{{/verification_code}}`
- **Body:** `{{#verification_code}}Your code is {{verification_code}}. It expires in {{expires_in}}. Do not share this code.{{/verification_code}}{{^verification_code}}Hi {{client_name}}, your confirmed {{service_name}} appointment is on {{appointment_time}}.{{/verification_code}}`

Send one test of **each** case before enabling registration verification. The booking-received template stays separate and unchanged.

## Server settings and deployment

In Render **Environment**, set `EMAIL_VERIFY_REGISTRATION=true`. Keep `EMAILJS_SERVICE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY`, `EMAILJS_BOOKING_TEMPLATE_ID`, and `EMAILJS_REMINDER_TEMPLATE_ID` as already configured. Add `EMAILJS_VERIFICATION_TEMPLATE_ID` as described above. Keep `BOOKING_MESSAGES_ENABLED=true` for booking and reminder emails. Remove any old UniSMS, PhilSMS, ClickSend, and SMS enablement settings from Render; this application no longer sends texts.

Migration `0020_registration_email_verification.sql` runs in Render's prebuild before the new route is served. For a development database, run `npm run db:apply:email-verification` from `beautycore` with `DATABASE_URL` set. Deploy the code and test registration using an email address and number you control. A verification email is one EmailJS request; booking and reminder emails each use another request.

Active promotions already appear on the public homepage and Client Dashboard. This change does **not** send marketing email. A separate email marketing opt-in and delivery flow would be needed. Appointment reminders depend on the booking message worker running near the one-hour mark; [see its hosting and timing notes](booking-messages.md).
