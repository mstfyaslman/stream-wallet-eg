# Security Policy

## Supported versions

Security fixes are applied to the default branch, `main`.

## Reporting a vulnerability

Please do not publish exploit details, payment credentials, API keys, webhook signing secrets,
customer information, or production logs in public issues.

Use GitHub's private vulnerability reporting / Security Advisories for this repository when
available. If private reporting is not enabled, contact the repository owner privately through
the GitHub profile and include:
- affected path or component;
- impact and prerequisites;
- safe reproduction steps without real credentials or customer data.

Do not test against live payment accounts or submit real charges as proof of concept.

## Payment and secret handling

- Never commit provider secrets, webhook signing secrets, OAuth tokens, or Cloudflare API tokens.
- Store runtime credentials only in Cloudflare Secrets.
- Webhook receipt alone must never credit balances, mark an order paid, or fulfill a service.
- Report suspected credential exposure immediately and rotate the affected credential at its provider.
