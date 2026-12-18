# MyMusic Creator Studio — Product & Security Foundation

Status: planning specification. This document does not claim that social-network integrations, persistent connected accounts, scheduling, or publishing are live.

## Product decision

Build one unified, platform-neutral Creator Studio inside MyMusic. Do not prioritize YouTube, Facebook, Instagram, TikTok, X, or other supported destinations. The same workspace should prepare content for all destinations, while each destination adapter exposes only capabilities actually approved by that provider.

MyMusic must never use disruptive ads that interrupt playback, block content, imitate security warnings, trigger deceptive pop-ups, or force an ad before every song/download. A modest, clearly labeled, frequency-capped ad model may support free access only where it respects user choice and applicable policies. Stream Wallet and Stream Sales remain separate products; this work must not change their code, services, credentials, or deployment configuration.

## Unified workspace

- Account center: connect/disconnect providers, show connected identity, granted permissions, expiry/health state, and last successful sync.
- Asset library: user-uploaded or properly licensed photos, video, audio, artwork, subtitles, logos, fonts, and templates. Record owner, source, license/permission basis, and allowed uses.
- Creative workshop: real media editing, image/post/story/thumbnail layouts, audio visualizers, subtitles, captions, descriptions, translations, and platform-specific safe-area previews. Never fabricate endorsements, metrics, channel ownership, or media rights.
- Content composer: one source draft with per-platform variants; preview every variant before scheduling or publishing.
- Publishing calendar: drafts, scheduled jobs, provider responses, retries, and audit history.
- Creator channels inside MyMusic: public creator profile and channel page; show embedded third-party media only where the source permits embedding. Where embedding is unavailable, show a clear source link or creator-uploaded authorized copy.
- Analytics: display only metrics returned by authorized APIs; label unavailable metrics rather than inventing them.

## Authentication and connected-account persistence

Use each provider's official OAuth authorization-code flow (with PKCE where supported/required), exact registered redirect URIs, state/nonce validation, and least-privilege scopes. Never ask users for, collect, or store their Google/Meta/TikTok/X passwords.

Persistent connection means retaining provider-issued authorization tokens only when the provider permits it and the user has explicitly consented. It does not mean retaining the provider's password or silently keeping a login session alive.

- Exchange authorization codes on the server only.
- Keep client secrets in Cloudflare secrets/environment bindings, never in Git, static files, browser JavaScript, or logs.
- Store provider tokens server-side, encrypted at rest with managed key material; isolate records by MyMusic user and provider account.
- Never return access or refresh tokens to the browser. Use HttpOnly, Secure, SameSite session cookies for MyMusic sessions.
- Request scopes incrementally at the moment a feature needs them. Explain each scope in plain language before redirecting to the provider.
- Refresh tokens only according to provider rules; handle rotation by atomically replacing rotated tokens. Track expiry and revoked/invalid states.
- Provide a clear disconnect/revoke control. On disconnect, stop scheduled jobs, revoke provider authorization when supported, delete stored tokens and associated credentials, and retain only minimal audit data where legally necessary.
- Do not log tokens, authorization codes, secrets, or sensitive media URLs. Redact them from errors and observability.
- Protect OAuth callbacks and publishing endpoints against CSRF, replay, account mix-up, IDOR, and duplicate jobs. Use per-user authorization checks, rate limits, idempotency keys, and audit events.
- Separate provider tokens from MyMusic login sessions. A connected social account must never grant access to another MyMusic user's data.
- Provide privacy notice, consent record, data export/deletion process, retention schedule, and incident response procedure before public launch.

## Provider capability policy

Each provider adapter must declare capabilities independently: account identity, channel/page listing, media read, media upload, draft upload, direct publish, scheduling, comments, insights, and revocation. A capability is enabled only after official API support, app review/permission approval where required, and end-to-end tests.

- YouTube / Google: OAuth scopes limited to required YouTube Data API actions. Respect channel permissions, API quota, embed restrictions, upload policies, and provider branding/player requirements. Never download/rip YouTube videos or hide the official player controls/identity.
- Meta / Facebook / Instagram: use official Meta Login/Graph APIs and approved permissions. Instagram publishing availability depends on eligible professional-account setup and current API requirements. Protect server-side Graph API calls and tokens.
- TikTok: use official Login Kit and Content Posting API. Support direct post or inbox/draft upload only when the app and scopes are approved and the user confirms visibility settings.
- X and other services: do not promise integration until current official API access, pricing, permissions, and publishing rules are verified.
- If direct publishing is unavailable or rejected, provide a compliant export package (caption, media file, thumbnail, hashtags, and destination link) for manual publishing. Never bypass a provider's refusal or automate browser login against its rules.

## Media integrity and rights

Preserve the original source file. Any crop, trim, overlay, color effect, audio change, subtitle burn-in, or re-encoding must be an explicit user-selected derivative, with a non-destructive original retained where possible. Do not remove watermarks or attribution, bypass DRM, extract protected media, or publish third-party material without documented permission. Label AI-generated or synthetic assets where required and do not create deceptive real-person endorsements.

## Release gates

1. Local UI and mock adapter tests, with all unapproved provider actions visibly marked unavailable.
2. Security review of OAuth, token encryption, tenancy isolation, CSRF, upload validation, malware scanning, and scheduled-job authorization.
3. Provider developer-app configuration, verified redirect domains, privacy policy, terms, data deletion callback/process, and provider app review.
4. Test-account end-to-end verification for each platform and each enabled permission.
5. User-facing disclosure of exactly what is connected, what can be read/published, and what remains unavailable.
6. Separate preview deployment and user acceptance. No production deployment or merge without explicit approval.

## Non-goals

- No ads in MyMusic.
- No collection of third-party passwords.
- No claim that all platforms allow direct publishing or persistent tokens.
- No automatic publication without an explicit per-post user confirmation or a clearly configured schedule.
- No changes to Stream Wallet or Stream Sales implementation as part of this MyMusic work.
