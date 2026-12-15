# Noon Product Offers — Stream Sales

## API route
`GET /api/noon/product-offers?partner_sku=YOUR_PARTNER_SKU`

Optional country filter:
`GET /api/noon/product-offers?partner_sku=YOUR_PARTNER_SKU&country_code=ae`

The endpoint calls Noon:
`GET /offer/v1/product/{partner_sku}`

It uses the same Cloudflare secret as the Noon categories endpoint:
`NOON_SERVICE_ACCOUNT_JSON`

The secret must contain the service-account JSON fields `key_id`, `private_key`, and `project_code`. Never put credentials in browser code, query parameters, or Git.

## Response handling
The endpoint returns product identifiers and descriptive fields (`partner_sku`, `sku`, `title`, `brand`) plus normalized offers:
- `offer_code`, `country_code`, `business_model`
- `price.amount` and `price.currency`, or null when no price is configured
- `is_active`, `active_net_stock`, `live_status`, `offer_issues`
- `availability`, a conservative display flag true only when the offer is active, live, priced, and has positive stock

This availability flag is a UI safeguard derived from the returned fields. Noon remains authoritative for actual order acceptance and stock at checkout.

## Examples
- All offers: `/api/noon/product-offers?partner_sku=MYSKU-001`
- AE offers only: `/api/noon/product-offers?partner_sku=MYSKU-001&country_code=ae`
- SA offers only: `/api/noon/product-offers?partner_sku=MYSKU-001&country_code=sa`

## Scope and limitations
Read-only product-offer lookup only. It does not create/update offers, place orders, reserve inventory, calculate shipping/tax, collect payment, or register webhooks. A successful response must be verified with a real partner SKU and the Noon account's assigned API permissions. The documentation example SKU is not proof of a real product.
