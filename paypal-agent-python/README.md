# Optional PayPal Agent Toolkit (Python)

This folder is an **optional, isolated Python agent-toolkit environment** for Stream Wallet. It does not replace or modify the existing Cloudflare Pages Functions integration in `functions/api/payments/paypal.js` or `functions/api/payments/paypal-sandbox/`.

## Requirements

- Python 3.11 or newer
- pip
- PayPal Developer account for separate Sandbox credentials if you later build an agent workflow

## Install

Run these commands from this folder:

### macOS / Linux

```bash
python3 -m venv venv
source venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
python check_install.py
```

### Windows PowerShell

```powershell
py -3.11 -m venv venv
.\\venv\\Scripts\\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python check_install.py
```

## Security and runtime boundaries

- Keep PayPal Client ID and Secret in a local environment or approved secret manager; never commit `.env`, credentials, access tokens, or test tokens.
- Use PayPal Sandbox credentials only while developing and testing.
- The install check verifies package metadata only. It does not contact PayPal, create orders, capture payments, credit a wallet, or prove that a payment integration works.
- This Python toolkit is not deployed by Cloudflare Pages Functions. Cloudflare Pages currently runs the existing JavaScript server-side endpoints; installing Python dependencies does not make them available in that runtime.
- Do not connect agent tools to customer payments or Live credentials until authentication, server-side price validation, idempotency, webhook signature verification, ledger reconciliation, and the required PayPal/commercial approvals are completed.

## Official package

The pinned dependency is `paypal-agent-toolkit==1.11.0`. Review the upstream PayPal documentation before enabling any payment-capable agent tools.
