# CPQ Deal Profitability Analyzer

A browser-based tool for real-time deal profitability analysis against Comviva's **quote-management-service v4** API. Supports Keycloak SSO login, bearer token auth, multi-environment switching, what-if scenario modeling, and intelligent cost estimation when pricing catalog cost data is missing.

---

## Features

- **Live quote loading** — fetches quote and profit data directly from Comviva CPQ API
- **Keycloak SSO** — username/password login via proxy (no redirect URI registration needed)
- **Bearer token** — paste a token from Postman or DevTools as an alternative
- **Multi-environment** — switch between Integration, Staging, Production without restarting
- **Profitability dashboard** — revenue, cost, gross profit, margin with onetime/recurring breakdown
- **What-if analysis** — discount %, cost variance, volume adjustment sliders with sensitivity matrix
- **Scenario comparison** — save and compare multiple deal configurations
- **Cost estimation mode** — when cost is missing from pricing catalog, estimate cost = revenue to show 0% margin as a catalog config signal
- **Light / dark theme** — toggle in topbar
- **Raw JSON inspector** — view full API response for debugging

---

## Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| Node.js | ≥ 18 | [nodejs.org](https://nodejs.org) — LTS recommended |
| npm | ≥ 9 | Bundled with Node.js |
| Network access | — | Must be on VPN or corporate network to reach Comviva APIs |

---

## Quick Start

```bash
# 1. Clone or unzip the project
cd cpq-profitability

# 2. Install dependencies
npm install

# 3. Copy and configure environment file
cp .env.example .env
# Edit .env if you need a different port

# 4. Configure your environments
# Edit environments.json with your actual Keycloak realms and API hosts

# 5. Start the proxy server
npm start

# 6. Open in browser
# http://localhost:8765
```

---

## Project Structure

```
cpq-profitability/
├── README.md               ← You are here
├── SETUP.md                ← Step-by-step for non-developers
├── .env                    ← Local config (not committed to git)
├── .env.example            ← Template for .env
├── .gitignore
├── package.json
├── start.js                ← Entry point — starts proxy server
├── proxy_server.js         ← CORS proxy + static file server
├── environments.json       ← Environment definitions (editable)
└── public/
    ├── cpq.html            ← Main application
    └── callback.html       ← OAuth2 callback handler
```

---

## Configuration

### `.env`

```env
PORT=8765
```

Only the port is configured here. All API hosts, Keycloak realms, and client IDs live in `environments.json` so they can be managed independently.

### `environments.json`

```json
[
  {
    "name": "Integration (fall25)",
    "host": "int-fall25.comviva.com",
    "realm": "int-fall25",
    "clientId": "catalog-spa"
  },
  {
    "name": "Staging",
    "host": "stg.comviva.com",
    "realm": "stg",
    "clientId": "catalog-spa"
  }
]
```

Add, remove, or rename environments here. The UI picks them up on next page load. No server restart needed for environment changes.

---

## Authentication

### Option 1 — Keycloak SSO (recommended)

Requires the proxy server (`npm start`) to be running. The proxy forwards your credentials server-side to Keycloak, bypassing browser CORS restrictions. No redirect URI registration in Keycloak is needed.

1. Select your environment from the dropdown
2. Enter your Keycloak username and password
3. Click **Sign in with Keycloak**

### Option 2 — Bearer Token

Useful when SSO is unavailable or for quick testing with a token from Postman.

1. Get a token from:
   - Postman → Auth tab → copy `access_token`
   - Browser DevTools → Network → any request to the API → copy `Authorization` header value (without `Bearer ` prefix)
2. Select the **Bearer Token** tab
3. Paste the token and click **Load Quote**

---

## How the Proxy Works

The local proxy server (`proxy_server.js`) runs on `http://localhost:8765` and:

- Serves static files from `/public/` 
- Forwards `/api/*` requests to the selected Comviva environment, stripping browser CORS headers
- Forwards `/keycloak/*` requests to Keycloak for password-grant token exchange

The target environment is determined by `X-Target-Host`, `X-KC-Realm`, and `X-KC-Client` headers sent by the browser with each request.

```
Browser → POST /keycloak/token (localhost:8765)
Proxy   → POST https://{host}/keycloak/realms/{realm}/protocol/openid-connect/token
Keycloak → { access_token: "eyJ..." }

Browser → GET /api/quote/QU123 (localhost:8765)
Proxy   → GET https://{host}/quote-management-service/v4/quote/QU123
API     → { quoteItem: [...], quoteTotalPrice: [...] }
```

---

## Cost Estimation

Comviva's CPQ system stores cost data in the **pricing catalog**. If a product's cost has not been configured in the catalog, the API returns `cost: 0` for that item.

The analyzer handles three states:

| State | Default behaviour | With "Estimate missing cost" ON |
|---|---|---|
| All costs present | Normal display | No change |
| Partial costs (some items missing) | Real costs shown, missing show `⚠ Not in catalog` | Missing items use cost = revenue (0% margin), shown with `~` prefix |
| No costs at all | Cost / GP / Margin show `—` with amber warning | All items use cost = revenue, shown with `~` prefix |

**Why cost = revenue?** When cost equals revenue, margin is 0%. This is a deliberate signal to the sales manager: *"this item's cost has not been configured in the pricing catalog."* It is not a meaningful profitability figure — it is a data completeness indicator.

---

## API Field Mapping

The analyzer reads from Comviva's quote API response as follows:

| Dashboard field | API source |
|---|---|
| Total Revenue | `quoteTotalPrice[Onetime].price.dutyFreeAmount.value` + `quoteTotalPrice[Recurring].price.dutyFreeAmount.value × contractMonths` |
| Total Cost | `quoteTotalPrice[Onetime].price.cost.value` + `quoteTotalPrice[Recurring].price.cost.value × contractMonths` |
| Gross Profit | Computed: Revenue − Cost |
| Profit Margin | Computed: GP / Revenue × 100 |
| Contract months | `quoteItem[].quoteItem[].itemTerm[0].duration` (e.g. 12 months) |
| Line item name | `quoteItem[].quoteItem[].product.name` |
| Line item qty | `quoteItem[].quoteItem[].quantity` |
| Line item prices | `quoteItem[].quoteItem[].itemTotalPrice[]` |

Recurring charges are annualised by multiplying by the contract term in months, matching the PDF profit report output.

---

## Development

```bash
# Watch for changes (requires nodemon)
npm run dev

# Check proxy server syntax
node --check proxy_server.js
```

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `Failed to fetch` | Not on VPN | Connect to corporate VPN |
| `HTTP 401` | Token expired | Re-authenticate |
| `HTTP 403` | No permission for this quote | Check Keycloak roles |
| Cost shows 0 or `⚠` | Cost not in pricing catalog | Configure cost in catalog, or enable estimate mode |
| Environment not in dropdown | Not in `environments.json` | Add it to `environments.json` |
| Port in use | Another process on 8765 | Change `PORT` in `.env` |

---

## Security Notes

- Credentials are never stored — they are forwarded once to Keycloak and discarded
- Tokens are held in browser memory only (not localStorage or cookies)
- The proxy only accepts connections from `127.0.0.1` (localhost) — it is not exposed to the network
- Do not commit `.env` to version control — it is in `.gitignore`

---

## License

Internal tool — not for distribution.
