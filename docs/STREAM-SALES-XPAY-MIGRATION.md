# Stream Sales — XPay activity review and migration plan

## Product identity
Stream is an independently owned software product for sales management. It is not an electronic wallet, money transmitter, payment processor, XPay branch, or XPay partner.

## Scope of the proposed product
- Service catalogue with descriptions and owner-controlled prices.
- Customer orders and order-status tracking.
- Customer/contact records and communication preferences.
- Sales dashboard and reports.
- Subscription/package presentation and manual customer-initiated checkout for Stream's own software/services only.
- Jotform intake for prospective customers and service requests.

## Payment boundary
XPay integration must remain sandbox/test-only until XPay has reviewed and accepted the revised business activity and activated the merchant account for the specific use case. Only collect payment for Stream's own services. Never collect or route funds for third parties.

Do not display or implement:
- Stored wallet balances or top-ups.
- Peer-to-peer transfers.
- Cash withdrawals or ATM codes.
- Collection/settlement on behalf of third parties.
- Automatic recurring subscription charges (XPay says this is currently unavailable).
- Claims that Stream is licensed, approved, partnered with, or affiliated with XPay.

Never expose API keys, webhook signing secrets, or other credentials in client-side code, logs, or UI. Keep secrets in server-side environment secrets.

## Migration safety rules
This document is a proposed migration specification, not confirmation that the application has already been converted. Before changing runtime behavior, audit all routes, pages, APIs, database rules, scheduled jobs, notifications, tests, and service-worker caches. Preserve the pre-migration source in the separate archive branch. Implement removals by disabling/replacing customer-facing money-movement paths only after mapping dependencies and adding regression tests; do not delete unrelated existing features.

## XPay fee schedule — supplied in the merchant message, pending written confirmation
- Egyptian cards: 2.5% + EGP 2.50 per successful transaction.
- International cards: 2.75% + EGP 2.50.
- Apple Pay (registered companies only): 2.75% + EGP 2.50.
- Fawry: 1.5% + EGP 2.50.
- ValU: 4%.
The message states fees include VAT and no activation, subscription, monthly, or transfer fees. Confirm the schedule, eligibility, settlement timing, refunds/chargebacks, and applicable tax treatment directly with XPay before production pricing or launch.

## Launch gates
1. Written XPay acceptance of the revised sales-management software activity and written confirmation of permitted payment use.
2. Merchant account activation and production credentials/webhook verification for Stream's own transactions.
3. Security and privacy review; verify webhook signatures server-side and make event handling idempotent.
4. Automated tests proving wallet/top-up/transfer/withdrawal/third-party collection paths are unavailable.
5. Deployment preview, smoke tests, rollback plan, and owner approval before production release.

## Backup and recovery
The branch `archive/pre-sales-platform-conversion-2026-12-13` was created from `main` before migration work. Keep it unchanged as the recovery point. GitHub can restore files or create a working branch from that ref at any time. This branch is not a downloadable ZIP backup; create and verify a repository ZIP separately before calling an offline archive complete.
