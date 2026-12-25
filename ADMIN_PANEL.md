# Platform admin console

The platform admin console lives at `/admin` (for example
`http://localhost:5173/admin`). It uses the existing Firebase sign-in and the
backend verifies every admin request with the Firebase ID token.

## 1. Configure admin accounts

Add at least one admin email or Firebase UID to `backend/.env`:

```env
# Comma-separated. Matching is case-insensitive for emails, exact for UIDs.
ADMIN_EMAILS=owner@example.com,operations@example.com
ADMIN_UIDS=
```

Restart the backend after changing the values. Any Firebase account
(email/password or Google) whose email or UID is listed can sign in at
`/admin`. Accounts that are not listed receive a 403 response even if they
are signed in.

> The sign-in account must exist in Firebase Authentication. Creating a vendor
> account through the main site is not required for an admin.

## 2. What the console provides

- **Overview & profit** — date-range reporting for net collected, refunds,
  platform fee revenue, Paystack costs, net profit, vendor payout
  balances, top vendors and latest payment activity.
- **Users & vendors** — searchable vendor and client lists. Vendor records can
  edit profile details, booking mode, services, payment requirement/default
  amount, minimum booking notice (days ahead), notifications, availability, and
  payout bank details. Client records
  can edit name, email, phone and picture; linked appointments are updated to
  match.
- **Payments** — searchable/filterable ledger of every checkout transaction
  with its stored fee breakdown, payout state and refund state. Admins can
  inspect a record, refund a paid transaction, or retry a failed vendor payout.
- **Email users** — rich-text composer for sending custom emails to all users,
  vendors, clients, or individually selected accounts. Supports `{{name}}` and
  `{{email}}` personalization, a live preview, send confirmation, and a
  per-recipient delivery report. Sending uses the existing Cloudflare Email
  Service configuration (`CF_API_TOKEN` and `CF_FROM`); each send is capped at
  500 unique recipients.

## 3. Profit calculation

Payments store this breakdown at checkout:

```
client total = vendor base amount + Paystack transaction fee
             + Paystack transfer fee
vendor payout = vendor base amount − 1.5% platform fee
```

Paystack Nigeria pricing used (checked December 2026):

- Local transactions: `1.5% + ₦100`, with the ₦100 waived below ₦2,500 and the
  total fee capped at ₦2,000.
- Transfers: ₦10 up to ₦5,000; ₦25 for ₦5,001–₦50,000; ₦50 above ₦50,000;
  plus ₦50 stamp duty for transfers of ₦10,000 and above.

For payments collected in the selected period:

```
gross collected        = sum of all successful charges
refunds                = charges with a pending or completed refund
net collected          = gross collected − refunds
vendor obligation      = vendor base amounts on non-refunded charges
platform fees earned   = 1.5% platform fee on non-refunded charges
                         (deducted from vendor payout)
processing costs       = Paystack transaction + transfer fees
net profit             = platform fees earned − processing costs
```

Refunds are applied against the period in which the payment was collected.
All amounts are in NGN from Paystack transactions.

## 4. Admin API

All routes are under `/api/admin` and require
`Authorization: Bearer <Firebase ID token>` from an allow-listed admin.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/me` | Verify admin access and return the admin profile |
| GET | `/overview` | Profit summary, time series, top vendors, recent payments |
| GET | `/users?role=vendor\|client&q=&page=` | Searchable user lists with activity stats |
| GET | `/vendors/:id` | Vendor profile, full settings, stats, recent appointments |
| PATCH | `/vendors/:id` | Edit vendor name, email and phone |
| PUT | `/vendors/:id/settings` | Edit booking mode, services, payments, notifications, availability, payout details |
| PATCH | `/clients/:id` | Edit client name, email, phone and picture |
| GET | `/payments?q=&status=&payoutStatus=&refundStatus=&from=&to=&page=` | Payment ledger with filtered totals |
| POST | `/payments/:recordId/refund` | Refund a paid transaction via Paystack |
| POST | `/payments/:recordId/retry-payout` | Retry a failed payout |
| GET | `/emails/recipients?role=vendor\|client&q=&page=` | Searchable recipient picker with audience counts |
| POST | `/emails/send` | Send a custom email to all, vendors, clients, or selected users |
