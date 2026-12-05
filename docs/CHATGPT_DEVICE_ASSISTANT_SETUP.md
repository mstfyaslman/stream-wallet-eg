# MyMusic ChatGPT Device Assistant — Activation

## What is implemented in this branch

- `/api/openai` is a Cloudflare Pages Function using the OpenAI Responses API.
- The OpenAI key is read only from the server-side `OPENAI_API_KEY` secret; it is never sent to the browser.
- `GET /api/openai` reports whether the server secret is configured without exposing it.
- The device-care panel sends the selected device make/model/task to ChatGPT and displays its guidance.
- The UI distinguishes device discovery from a real maintenance connection. Bluetooth GATT can show a browser-level connection; USB selection and serial-port selection are discovery only until a supported device protocol is implemented.
- The interface reports the receiver as unknown/disconnected until a trusted MyMusic Bridge agent reports a live device session.

## Required Cloudflare setup

In the Cloudflare Pages project for `mymusic-3k6.pages.dev`:

1. Open **Settings → Variables and Secrets**.
2. Add `OPENAI_API_KEY` as an encrypted **Secret** using an OpenAI API key created for the project.
3. Optionally add `OPENAI_MODEL` as a plain variable. The default is `gpt-6.2-astra`; choose a model enabled for the API project.
4. Save and redeploy the Pages project so the function receives the secret.
5. Open `https://mymusic-3k6.pages.dev/api/openai`. It should return JSON with `configured: true` (never a key).
6. In the site, use **اختبار اتصال ChatGPT** and then ask the assistant for a device-care plan.

ChatGPT Plus/Free subscription is not an API key and does not pay for API usage. API billing/limits are managed separately in the OpenAI API project. Never paste the key into chat, HTML, JavaScript, GitHub, or browser storage.

## Receiver/phone connection status

A browser cannot universally access every receiver or phone protocol. The current Web APIs are capability-limited:
- Web Bluetooth can connect only to supported Bluetooth GATT devices/services after user selection and permission.
- WebUSB device selection is not equivalent to a maintenance session.
- Web Serial port selection is not equivalent to opening a port or speaking the correct vendor protocol.
- Many receiver service ports need a vendor-specific serial protocol or a dedicated signed desktop/mobile companion.

A real **MyMusic Bridge** companion is still required for broad receiver/phone support. It must be installed by the user on a supported computer or Android device, paired securely with a one-time code/QR, and send authenticated heartbeats and device identity/protocol capability reports. The website must mark the receiver connected only while a recent authenticated heartbeat and live device session are present. It must never infer connection from a selected USB device or a stale status.

## Firmware and subscriptions

Firmware writing must remain disabled until the exact hardware model and board revision are known, the vendor-approved image is obtained, its signature/checksum is verified, a recovery path is available, and the user explicitly approves the operation. Use official licensed subscription/payment providers only. No unauthorized sharing servers, decryption keys, or subscription bypass.

## Current limitations

This branch does not include a signed native Bridge installer, vendor-specific receiver protocol drivers, firmware flashing, or automatic subscription activation. The API endpoint cannot become active until the Cloudflare secret is configured and the branch is deployed. A GitHub pull request alone does not publish the feature to the live website.


## General ChatGPT site assistant

The reusable floating assistant is implemented in `/chatgpt-assistant.js` and loaded by the main wallet, services, AI lab, and repair pages. It calls the same server-only `/api/openai` endpoint. The browser does not receive the API secret. The widget is a text assistant; it does not scan the server, remove malware, or execute GitHub/Cloudflare administration actions.

After the branch is deployed, configure the `OPENAI_API_KEY` encrypted Secret in the Cloudflare Pages project that serves this domain, then redeploy. Open `/api/openai` and confirm `configured: true`. Without this secret the chat interface appears but clearly reports that API activation is still required. API billing is separate from a ChatGPT consumer subscription.
