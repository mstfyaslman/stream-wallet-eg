# MyMusic AI — Device Bridge and Automation Roadmap

This document defines the safe implementation boundary for the requested device and publishing capabilities. A website alone cannot directly install firmware, flash a phone/receiver, or access USB hardware. Those operations require a separately installed, signed local companion application or a supported browser WebUSB/WebSerial flow, plus device-vendor protocols and explicit user confirmation.

## 1. Account and service integrations

All credentials must be stored as Cloudflare Pages/Workers secrets or in a dedicated encrypted server-side secret store. Never put API keys, OAuth refresh tokens, bot tokens, SMTP passwords, or device authorization secrets in HTML, browser JavaScript, localStorage, URLs, or chat messages.

| Service | Official integration path | What remains before it is live |
| --- | --- | --- |
| Gmail / Google Workspace | Google OAuth + Gmail API | Google Cloud OAuth consent, approved scopes, server routes, token encryption, send confirmation |
| Facebook / Instagram | Meta OAuth + Graph API | Meta app configuration, business assets, approved permissions/app review, server publishing routes |
| WhatsApp | WhatsApp Business Platform / Cloud API | Business account, phone number, templates where required, approved permissions |
| Telegram | Telegram Bot API | Bot created by owner, bot token stored as a server secret, webhook route |
| YouTube | Google OAuth + YouTube Data API | OAuth scopes, API enablement/quota, upload/publish workflow |
| Google Drive | Google OAuth + Drive API | OAuth scopes, file permissions, upload/download routes |
| GitHub / GitLab | Existing OAuth flow | Add least-privilege repository actions only after owner consent |
| Cloudflare | Cloudflare API token | Restricted token, server-side project/deployment routes, explicit deploy confirmation |

OAuth login is not the same as permission to send messages, publish posts, upload videos, or modify repositories. Each action must check its specific scopes and account connection on the server.

## 2. Human approval and marketing workflow

The AI may prepare campaign plans, draft email and social copy, generate creative assets, schedule a proposed campaign, and show a preview. Before any external send, post, ad spend, upload, or production change, the interface must show:
- destination account/page/channel and audience;
- exact content and attached media;
- schedule and any estimated cost;
- the platform permissions being used;
- a clear approve/cancel action.

No bulk messaging, unsolicited spam, impersonation, or bypass of platform review is supported. Respect opt-in, unsubscribe, rate limits, platform policies, and applicable law. Ad spend requires a separate explicit confirmation.

## 3. Phone connection and maintenance

### Supported architecture
1. Install a signed MyMusic Device Bridge companion app on the user's computer (Windows/macOS/Linux) or an approved Android companion app.
2. The user opens MyMusic, signs in, and explicitly pairs the local bridge using a one-time expiring pairing code or QR challenge.
3. The bridge reports device model, manufacturer, OS/build, connection type, battery/USB state, and supported operations. It must not expose private device data by default.
4. MyMusic displays a read-only diagnostic report first.
5. Firmware or system updates are offered only when a verified vendor package and exact model/build compatibility are confirmed.
6. Before a destructive operation, show a backup warning, power/battery requirements, package signature/hash, and a final confirmation on the local device.
7. Keep an auditable operation log and allow pairing revocation.

### USB and wireless
- USB access from a browser is limited by browser support, user permission, operating system drivers, and device protocols. It is not universal.
- Wireless control requires a companion app/agent and an authenticated local network channel; a typed code alone cannot create a physical connection.
- Android debugging/ADB must be explicitly enabled by the owner and authorized on the phone. It must never be silently enabled.
- iPhone/iPad restore and firmware workflows require Apple's supported tools and signing rules; a website cannot bypass them.

### Receiver firmware
- Support only identified receiver models and firmware from the manufacturer or a source whose redistribution and integrity are verified.
- Require model/hardware revision detection, checksum/signature validation, recovery instructions, and a backup where supported.
- Do not provide decryption-key extraction, card sharing, pay-TV entitlement bypass, or tools to unlock encrypted channels without the provider's authorization. Legitimate subscription activation and payment must go through the broadcaster/provider.

## 4. Device pairing security requirements

- Pairing codes must be random, single-use, short-lived, rate-limited, and bound to the signed-in user and intended device.
- The local bridge must initiate an outbound TLS connection; do not expose an unauthenticated device-control port to the public internet.
- Use short-lived scoped operation tokens, origin checks, CSRF protection, replay protection, and revocation.
- Never accept arbitrary shell commands or arbitrary firmware URLs from the browser/AI.
- Use an allowlist of vendor tools, device models, operations, and verified firmware manifests.
- Keep diagnostics read-only unless the user separately authorizes a specific operation.

## 5. Offline mode

Offline mode may queue drafts, campaign plans, project files, and signed operation requests for later review. It cannot send email, publish content, call cloud AI, or update connected devices while offline. When connectivity returns, the user must review and approve queued external actions.

## 6. Deployment and secrets checklist

The repository can define routes and UI, but a repository commit cannot create Cloudflare account secrets or approve third-party applications. An account owner/admin must configure secrets in the Cloudflare dashboard or authorized deployment environment. Required values must be entered there, never pasted into this document or chat.

Initial secret inventory:
- Existing auth: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITLAB_CLIENT_ID`, `GITLAB_CLIENT_SECRET`, `AUTH_SESSION_SECRET`.
- Meta: `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI`; KV binding `SOCIAL_KV`.
- Telegram: `TELEGRAM_BOT_TOKEN`.
- Google: OAuth client ID/secret and encryption key for stored refresh tokens.
- Email provider: OAuth client credentials or a transactional email provider API key, according to the chosen provider.
- Cloudflare: restricted `CLOUDFLARE_API_TOKEN`.
- Device bridge: server-side signing/encryption keys and a pairing datastore (KV or Durable Object), provisioned only when the bridge protocol is implemented and reviewed.

Never reuse the MyMusic website's user session as a device-control credential. Never ask the user to share secrets in chat. After configuration, test each integration with a harmless read-only health check before enabling writes.

## 7. Delivery phases

1. Verify and complete server-side account connection status for each provider.
2. Implement Gmail/Workspace and Meta publishing workflows with preview, consent, and audit logs.
3. Implement Telegram and WhatsApp Business messaging using opt-in recipients and platform-compliant templates.
4. Implement Google Drive/YouTube and scoped GitHub/GitLab project actions.
5. Build, sign, distribute, and review the Device Bridge companion app; start with read-only Android/USB diagnostics.
6. Add model-specific, vendor-authorized phone/receiver update workflows only after hardware compatibility and recovery testing.

A card, button, OAuth login, or generated AI plan must never be represented as a working integration until a real server-side health check confirms it.
