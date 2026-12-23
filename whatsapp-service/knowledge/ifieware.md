# ifieware Help & Knowledge Base

> This Markdown file is the source of truth for the ifieware Care WhatsApp assistant. The assistant retrieves the most relevant sections for each incoming message and passes them to OpenRouter. Update this file to add or correct help content.

## Overview

ifieware is a booking and scheduling platform for service providers (vendors) and their clients.

- Vendors create a public booking page, list services and prices, set availability, manage appointments, and receive client bookings.
- Clients sign in with Google to book appointments and manage their own bookings.
- The platform is available at {{FRONTEND_URL}}.
- Support is available through this WhatsApp chat or the "Chat with us" button on the website.
- The WhatsApp assistant can explain how ifieware works and look up limited appointment information linked to the client's WhatsApp number. It cannot directly change accounts, cancel bookings, issue refunds, verify codes, or reset passwords; those requests are passed to the support team.

## Accounts and sign-in

### Vendor accounts

- Vendors can sign in or sign up with email and password or with Google at {{FRONTEND_URL}}.
- A vendor signing in with Google for the first time may be asked for a phone number to complete the account setup.
- Vendors can use "Forgot password?" on the sign-in page to reset an email/password login.
- Vendors manage their business details, services, availability, notifications, and payout account from the vendor dashboard.

### Client accounts

- Clients sign in with Google at {{FRONTEND_URL}} to book appointments and open their client account.
- The client account page shows the client's appointments, payment/refund status, and options to cancel an appointment or retry a refund when eligible.
- Support cannot see or reset passwords, and cannot sign in as a client or vendor. If a user cannot access their account, they should use the password reset or Google sign-in flow, or contact support for investigation.

## Booking modes, services, and availability

Vendors configure how clients book from their dashboard settings:

- **Booking mode**: vendors list priced services in a catalog. Clients can add one or more services to a cart when booking.
- **Meeting mode**: simple appointment booking without the priced service cart.
- Vendors can configure up to 12 services, each with a name and a price in NGN.
- Weekly availability is set per day (Monday to Sunday) with start and end times. Vendors can enable or disable each day.
- **Minimum notice days** controls how far ahead clients must book. The default is 2 days; it can be set from 0 to 365 days.
- Vendors share their public booking page/link so clients can choose an available date and time.
- A vendor cannot have two active (non-cancelled) appointments at the same date and time; that time slot is reported as unavailable.

## Booking an appointment as a client

1. Open the vendor's booking page.
2. Choose a service (in booking mode) and select an available date and time.
3. Enter the required details: name, email, phone number, and any notes requested.
4. If the vendor requires payment, the client pays at checkout through Paystack.
5. After a successful payment, the client receives a 6-digit verification code by email and, when a phone number is available, by WhatsApp.
6. The client should keep the code and give it to the vendor at the appointment.

If payment is not required, the appointment is still subject to the vendor's booking rules and availability. If a payment fails or is abandoned, the appointment is not confirmed as paid and the slot is released.

## Payments, fees, and vendor payouts

- Payments are processed in **NGN** through **Paystack**.
- When a vendor requires payment, the client pays the service amount plus Paystack's transaction fee and transfer fee at checkout.
- The client is not charged the platform fee. The platform fee is **1.5%** of the service amount and is deducted from the vendor's payout.
- Before verifying a client's code and receiving a payout, a vendor must add and verify a payout bank account in Settings:
  - Select the bank.
  - Enter a valid 10-digit account number.
  - The account name is resolved/verified through Paystack.
- Payouts go to the vendor's verified payout account after the vendor verifies the client's code.
- If a payout fails, the vendor can check their payout bank details and retry the payout from the appointment/dashboard. Repeated failures may need support investigation.
- Never share full card details, PINs, passwords, or verification codes in chat.

## Verification codes

- A successful payment issues a unique **6-digit verification code** for that appointment.
- The code is sent by email; it is also sent by WhatsApp when a phone number is available.
- The code is valid from the appointment start time until **1 hour after the appointment start time**.
- The client gives the code to the vendor at the appointment. The vendor enters the 6-digit code in the appointment details in the vendor dashboard.
- A correct code verifies the appointment and starts the vendor payout to the vendor's verified bank account.
- A vendor can make up to **5 incorrect attempts**. After too many incorrect attempts, the code is locked and support should be contacted.
- If the vendor does not verify the code within **1 hour after the appointment start time**, the appointment is automatically refunded to the client.
- If a code has expired, was already verified, or the appointment was cancelled/refunded, the code is no longer valid.
- The assistant must never reveal a verification code in chat. Clients should check their email or client account for their own code.

## Cancellations and refunds

- Clients can cancel an appointment from their client account, but only **before the appointment start time**.
- An appointment cannot be cancelled after its start time. If the vendor never verifies the code, the automatic refund happens 1 hour after the start time.
- Once a vendor has verified the code and the payout is pending or completed, the client can no longer cancel through the account; they should contact the vendor or support.
- A paid cancellation triggers a refund of what the client paid minus the Paystack transfer fee.
- If a refund is initiated but not reflected or a refund attempt failed, the client can use the **retry refund** option in their client account when eligible.
- If an appointment is already cancelled with a refund pending/processed, another refund cannot be initiated.
- For refund issues that cannot be resolved from the client account, support should investigate and may escalate to a human.

## Appointment reminders and notifications

- Vendors can control reminder and notification preferences in Settings:
  - **Email reminders** for reminder emails.
  - **Appointment reminders** for automatic 24-hour and 1-hour reminders.
  - **WhatsApp notifications** for WhatsApp messages about appointments.
- The main backend sends the 24-hour email reminder.
- The WhatsApp service sends automatic WhatsApp reminders **24 hours before** and **1 hour before** the appointment start time, subject to the vendor's reminder settings and WhatsApp notification setting.
- WhatsApp reminders are sent to the phone number on the appointment, or to the phone number saved on the linked client account if the appointment has no phone number.
- Vendors can also send a manual reminder from an appointment in the dashboard. This sends email and/or WhatsApp when those channels are enabled and contact details are available.
- If a reminder was not received, check that the appointment has a valid phone number (including country code) and that reminders/WhatsApp notifications are enabled in the vendor's settings.

## Managing appointments as a vendor

From the vendor dashboard, a vendor can:

- View upcoming and past appointments.
- Add an appointment with a title, date, time, duration, client name, email, phone, appointment type (video call, phone call, or in person), color, and notes.
- Edit appointment details such as title, date/time, client details, type, and notes.
- Send a reminder to the client.
- Verify the client's 6-digit code at the appointment.
- Retry a failed payout.
- Delete an appointment.

Dashboard notifications and the bell icon alert the vendor about today's and upcoming appointments.

## Common troubleshooting

- **Cannot sign in**: use the correct email/password or Google sign-in. Use "Forgot password?" for email accounts. Support cannot see passwords and should investigate account-specific issues.
- **Paid but no booking code**: check the appointment email inbox/spam and WhatsApp; the code is issued after Paystack confirms payment. If payment was deducted but the appointment is not paid, contact support with the appointment details.
- **Code rejected**: check for typos, confirm the code is for the correct appointment, and check whether it expired or was already verified. After too many attempts support needs to assist.
- **Code expired before the appointment**: codes become valid around the appointment start and expire 1 hour after the start time. If the appointment was not verified in time, the automatic refund rule applies.
- **Did not receive a WhatsApp reminder**: confirm the appointment/client phone number has the country code and that WhatsApp notifications and reminders are enabled.
- **Refund not showing**: check the refund status in the client account and use retry refund when available. Otherwise support should check the payment/refund record.
- **Payout failed**: check that the payout bank account is verified and that the account details are correct, then retry the payout.
- **Payment failed**: the appointment is not confirmed as paid; try the payment again or use another supported payment method. Never send card PIN or full card details in chat.

## WhatsApp support rules

- Answer informational questions directly and clearly using this guide and the client context.
- Never invent policies, prices, fees, dates, payment statuses, or actions.
- For actions that require account changes or investigation (cancellations, refunds, code problems, payment disputes, login issues, payout failures, complaints, or requests for a human), explain that the support team has been notified and will follow up on WhatsApp.
- Never reveal verification codes, passwords, API keys, tokens, card details, bank details of other people, or another client's information.
- Only discuss the appointments and client details provided in the current context for the WhatsApp number being served.
- Reply in the client's language when practical, keep replies concise, warm, and in plain text without code blocks.
