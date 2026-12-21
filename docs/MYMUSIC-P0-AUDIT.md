# MyMusic Egypt — P0 Repository Preservation Audit

**Status:** Preliminary, read-only audit recorded on 2026-12-21  
**Baseline:** `main` in `mstfyaslman/stream-wallet-eg`  
**Purpose:** Establish a safe starting point before separating the public MyMusic experience from the existing Stream Wallet code.

## 1. Confirmed repository facts

- The repository is public and its description identifies the project as MyMusic, despite the repository slug `stream-wallet-eg`.
- The default branch is `main`.
- The repository contains both MyMusic-facing pages and a substantial Stream Wallet / Stream Sales / payment implementation.
- Pull request #121 is still open and marked Draft. It is not merged.
- Issue #122 contains the previously recorded MyMusic × Nogoum FM roadmap and preservation rules.
- No production deployment, merge, file deletion, or service migration is performed by this audit.

## 2. MyMusic entry points found

- `index.html`: current root entry document; its title and metadata describe the MyMusic digital magazine.
- `mymusic.html`: MyMusic music magazine / discovery experience.
- `mymusic-youtube.html`: MyMusic video and YouTube discovery experience.
- `mymusic-nogoum.html`: editorial/radio-style MyMusic page. It contains Nogoum FM naming/co-branding references and must not be presented as an official or licensed Nogoum FM service until written permission and approved assets/content are available.
- `mymusic-theme.css` and `mm-visual-directory.css`: shared visual styling assets.
- `mymusic-pwa-sw.js` and `sw.js`: separate service-worker files exist. Their registration points, scope, caches, and update behavior must be mapped before changing either.

## 3. Stream Wallet / Stream Sales assets found

The repository tree includes, among others:

- `platform-choice.html`, `wallet.html`, `stream-wallet-app.js`
- `stream-sales.html`, `stream-checkout.html`, `payment-center.html`, `payment-plans.html`, `scheduled-payments.html`
- `receipt-center.html`, `revenue-center.html`, `telecom-partners.html`, `shopping.html`
- `functions/api/` payment and assistant endpoints
- `migrations/` SQL migration files and `tests/` payment/webhook tests
- `wrangler.toml` Cloudflare Pages configuration

This inventory is evidence that Wallet-related code and infrastructure are present; it is **not** proof that every provider, payment method, or page is live or approved.

## 4. Preservation risks / blockers before archiving the Wallet UI

1. `platform-choice.html` still exposes a combined STREAM platform selector with both MyMusic and Stream Wallet entry points. The selector must be replaced or bypassed only after a complete route and inbound-link inventory.
2. The Wallet has server functions, database migrations, webhook handling, tests, and service-worker assets. Hiding a card or moving a page without mapping these dependencies could break existing flows.
3. Both `sw.js` and `mymusic-pwa-sw.js` exist. Service-worker registrations and cache invalidation must be checked before any changes; do not delete or rename either file as part of visual separation.
4. Several HTML documents contain inline CSS, while shared CSS files also exist. A shared stylesheet change alone cannot be assumed to update every page.
5. The existing `mymusic-nogoum.html` contains station/co-branding and broadcast/editorial claims. Replace these with clearly labelled concept/demo content or approved official links/assets only after a content-rights review.

## 5. PR #121 review note

PR #121 is a Draft and remains unmerged. Its stated scope is a palette-only update, but its `mm-visual-directory.css` patch removes a substantial amount of existing CSS while consolidating rules. That may be intentional deduplication, but it is broader than a strictly minimal color-token replacement and needs visual/regression verification before approval. Do not merge it as a substitute for the P0 audit.

## 6. Safe execution decision

- Keep `main` unchanged.
- Keep all existing Wallet files, routes, functions, migrations, tests, secrets configuration, and integrations intact.
- Do not archive, delete, rename, or relocate Wallet code until a full inbound-reference and runtime-dependency map is complete and a restorable backup is verified.
- Do not claim Nogoum FM partnership, official status, permission to stream, or permission to use station trademarks/media without written authorization.
- Do not present nonfunctional social, upload, messaging, live-streaming, advertising, or revenue concepts as working features.
- Continue only through isolated branches and reviewable pull requests. No merge or production deployment without the owner's explicit approval.

## 7. Next P0 checks required

- Enumerate every HTML/JS/CSS reference to Wallet routes and APIs, including dynamic links and service-worker registrations.
- Trace Cloudflare Pages Functions, D1 bindings/migrations, webhook endpoints, and test coverage.
- Identify which public deployment currently serves `mymusic-egypt.pages.dev` and verify its deployed commit before changing the root route.
- Build a restorable repository snapshot and verify restore instructions before any UI separation.
- Produce a route-by-route status matrix: working, partially wired, placeholder, disabled, or approval-dependent.

**Audit limitation:** This document records confirmed repository observations and risks. It is not a completed runtime, security, legal, or deployment audit.
