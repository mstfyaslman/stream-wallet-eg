# PayPal Checkout Sandbox — Stream Wallet

## Added in this branch
- `POST /api/payments/paypal/orders`: creates an Orders v2 CAPTURE order from a server-side active `payment_catalog` row.
- `POST /api/payments/paypal/capture`: checks the authenticated owner, fetches the PayPal order, validates EGP amount/currency, captures, and stores the capture ID.
- `migrations/0003_paypal_catalog.sql`: adds a server-controlled price catalog.

## Safety gates
Both endpoints are disabled unless `PAYPAL_CHECKOUT_ENABLED=true` and `PAYPAL_ENVIRONMENT=sandbox`. They require the existing signed `mm_auth` session and `AUTH_SESSION_SECRET`. Live is rejected. Client-supplied prices are ignored; only active catalog rows can be purchased. Capture records do not credit wallet balance or activate services. The existing webhook remains signature-verified and event-only.

## Required operator setup
1. Apply migrations `0002_payment_foundation.sql` and `0003_paypal_catalog.sql` to the correct D1 database.
2. Add active catalog rows with reviewed prices. Example:
   `INSERT INTO payment_catalog (service_ref,title,amount_minor,currency,active,created_at,updated_at) VALUES ('test-item','Sandbox test item',100,'EGP',1,datetime('now'),datetime('now'));`
3. Configure Sandbox-only Cloudflare secrets/variables: `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENVIRONMENT=sandbox`, `PAYPAL_CHECKOUT_ENABLED=true`, and existing `AUTH_SESSION_SECRET`.
4. Confirm the deployed auth cookie/session works on the deployed hostname before testing. Existing auth currently restricts OAuth login hosts to the legacy Pages domains; do not widen that allowlist without an explicit domain decision.
5. Add the PayPal v6 JavaScript SDK to the intended checkout UI and call these endpoints. No UI is modified in this PR.

## Limitations
- Sandbox only; no Live credentials or real funds.
- No wallet balance credit, service fulfillment, refund, or settlement behavior.
- No PayPal merchant approval is inferred.
- The auth helper validates the existing signed session cookie; the existing OAuth hostname allowlist still applies.
