# Booking email and SMS

BeautyCore queues a booking-received notice when a new appointment is saved. The message reports whether it is confirmed or awaiting salon assignment. A reminder is due one hour before a confirmed appointment. The worker checks the current appointment time, status, and contact details before sending. Appointments made or moved less than one hour ahead receive no one-hour reminder. Existing bookings are not backfilled by migration 0017.

Email is sent to the client's account address. Appointment SMS requires the client's existing SMS opt-in in Profile and a valid Philippine mobile number. Welcome texts still use their separate registration flow.

## Set up EmailJS

1. Connect the salon's sending mailbox in **Email Services**.
2. Enable API requests from non-browser apps and private-key authorization in **Account → Security**.
3. Create two templates. For both, set **To Email** to {{to_email}}. Use double braces for template variables.

| Template | Subject | Example body |
| --- | --- | --- |
| Booking received | Andrea’s received your booking | Hi {{client_name}}, we received your booking for {{service_name}} on {{appointment_time}}. Status: {{booking_status}}. |
| Appointment reminder | Your appointment at Andrea’s | Hi {{client_name}}, this is a reminder for your confirmed {{service_name}} appointment on {{appointment_time}}. |

The app formats appointment times in Philippine time. The [free plan](https://www.emailjs.com/pricing/) has two templates and 200 requests per month. See [server access and credentials](https://github.com/emailjs-com/emailjs-nodejs) and [send API limits](https://www.emailjs.com/docs/rest-api/send/).

## Enable delivery

Set the following in the BeautyCore server environment (Render **Environment** or local **.env.local** for a development database). Keep keys out of Git and the browser.

- **Booking messages:** BOOKING_MESSAGES_ENABLED=true
- **EmailJS:** EMAILJS_SERVICE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY, EMAILJS_BOOKING_TEMPLATE_ID, EMAILJS_REMINDER_TEMPLATE_ID
- **ClickSend:** CLICKSEND_USERNAME, CLICKSEND_API_KEY. These are the same credentials used for welcome SMS. See [trial credits](https://help.clicksend.com/en/articles/43838-adding-credit-to-your-account).

Use a test client and the test client's email and mobile to validate the templates and delivery. A provider's accepted response means the request was accepted, not that the recipient received it. The worker retries explicit rate limits up to three attempts and does not automatically resend after an ambiguous timeout or server error. The booking record remains independent of delivery.

## Keep reminders running

Migration 0017 runs during the existing Render prebuild. To apply it explicitly to a development database, run **npm run db:apply:booking-messages** from **beautycore** with that database configured. The normal portal startup processes the queue every 10 seconds while running.

[Render Free web services sleep when idle](https://render.com/docs/free#spinning-down-on-idle). For reminders during idle periods, run **npm run worker:booking-messages** on an always-on host with the same production database and server settings. The worker sends a delayed reminder only while the appointment is still in the future, and drops booking notices that have been waiting more than 30 minutes.
