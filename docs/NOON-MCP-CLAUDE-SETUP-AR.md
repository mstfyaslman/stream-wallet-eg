# Noon MCP for Stream Wallet / Stream Sales

## Purpose
Use the Noon Partner MCP gateway as an operator/developer assistant integration. This is separate from the website's server-side REST endpoints in `functions/api/noon/`. Registering MCP in Claude Code does not connect the deployed website automatically.

## Official gateway
`https://noon-mcp-gateway.noon.partners/mcp`

## Add it to Claude Code
Run this command in a terminal on the computer where Claude Code is installed:

```bash
claude mcp add --transport http --scope user noon-partners https://noon-mcp-gateway.noon.partners/mcp
claude
```

At the Claude Code prompt, run:

```text
/mcp
```

Choose `noon-partners`, then Authenticate. Sign in to noon Partners in the browser. No Noon API key or service-account private key is needed for this MCP OAuth connection.

## Required authorization choices
1. Keep **Read your seller data** enabled.
2. Leave **Change your seller data** disabled for the initial integration.
3. Confirm the selected project is the intended Stream Wallet project (the project code expected by the owner is `PRJ675239`; verify the project name/code in the Noon consent screen before authorizing).
4. Complete authorization and confirm the MCP server shows connected.

Do not grant write permission for the initial test. Noon documents write access as capable of creating, updating, or deleting seller data, including prices and stock. If write access is later required, request explicit owner approval and review each write operation before execution.

## Initial read-only validation
After connection, ask Claude Code to:
- list available Noon services;
- list APIs for Content, Pricing, Stock, Reports, and Event Notifications, identifying each as Read or Write;
- call only read APIs to inspect categories, product content, current pricing, stock, warehouses, and event destinations;
- report the exact project selected and any missing permissions;
- never call `execute_api_write`, create/update/delete products, change prices, change stock, or create/update notification destinations.

No live product lookup should be claimed until an actual read API response is returned from the authorized Noon project.

## Product-offer response handling
The sample `MYSKU-001` response previously supplied is illustrative, not verified live seller data. For Stream Sales, treat an offer as display-eligible only after checking the actual live response. A conservative display rule is:
- `is_active === true`;
- `live_status === true`;
- `price.amount` is a valid positive number and currency is present;
- `active_net_stock` is a positive number;
- `offer_issues` is empty.

If any condition fails, show the offer as unavailable or requiring attention; do not allow checkout against it. This is a Stream-side display safeguard, not a Noon guarantee of order acceptance.

## Website integration and secrets
- MCP is a Claude Code operator connection; it is not embedded in the public Stream Wallet website.
- The website's Noon API integration remains server-side under `functions/api/noon/`.
- Keep service-account JSON/private keys in Cloudflare Secrets only; never commit them to Git or place them in browser code.
- Do not put OAuth tokens, cookies, private keys, or credentials in issues, pull requests, logs, screenshots, or chat messages.
- Keep the existing website endpoints and services intact; review and test changes before merging or deploying.

## Official Noon documentation
- MCP overview: https://noon-docs.noonpartners.dev/docs/mcp/overview
- Quick start / API authentication: https://noon-docs.noonpartners.dev/docs/getting-started/quick-start
