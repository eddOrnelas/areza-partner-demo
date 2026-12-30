# Areza Partner Demo Storefront

Public, study-friendly example of an e-commerce storefront that uses **only** the [Areza Partner API](https://areza-backend-sscgh.ondigitalocean.app/api/partner/v1/openapi.json). Third-party developers can clone this repo to learn how catalog, pricing, inventory, orders, and Stripe Checkout fit together before building their own site or catalog integration.

There is **no build step**: Node.js + Express proxy the Partner API, and the browser is plain HTML, CSS, and ES modules.

## What this demonstrates

| Role | Responsibility |
|------|------------------|
| **You (partner developer)** | Show Areza products on your site, collect buyer details, create orders via the API. Display prices from `partnerPrice` as returned for your key (this demo does not apply extra pricing rules). |
| **Areza** | Hosts authoritative catalog/pricing for your assigned profile, creates the order, runs **Stripe Checkout** on Areza’s Stripe account, fulfills and ships physical goods. |

## Prerequisites

1. **Developer account** at [developers.arezaportal.com](https://developers.arezaportal.com) (signup + admin approval).
2. **Partner API key** (`arez_pk_…`) with scopes appropriate to what you test:

| Scope | Used for |
|-------|----------|
| `catalog:read` | Product list & detail |
| `pricing:read` | `partnerPrice` on products |
| `inventory:read` | `availability.inStock` / `expectedRestockAt` |
| `orders:write` | `POST /orders` + Stripe `checkoutUrl` |
| `orders:read` | Orders list & detail pages |

3. **Node.js 20+**

Keys are managed in the developer portal after approval. Plaintext keys are shown once at creation — store them in server environment variables only.

## Quickstart

```bash
git clone <your-fork>
cd areza-partner-demo
cp .env.example .env
# Edit .env: set AREZA_PARTNER_API_KEY to your arez_pk_ key
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000).

For local reloads:

```bash
npm run dev
```

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `AREZA_API_BASE_URL` | `https://areza-backend-sscgh.ondigitalocean.app` | Partner API origin (no path suffix; the app appends `/api/partner/v1`). Use the base URL Areza gives you with your key—Areza may offer a branded API subdomain later. |
| `AREZA_PARTNER_API_KEY` | *(required)* | Server-side partner key. **Never** embed in frontend code or commit to git. |
| `DEMO_ADMIN_USER` | `admin` | Username for the demo admin sign-in form at [`/admin`](http://localhost:3000/admin). |
| `DEMO_ADMIN_PASSWORD` | *(optional)* | Password for demo admin. If unset, admin is disabled (`503` on admin APIs). With both set, sign-in uses an HTTP-only session cookie (24h); does not change the public storefront. |
| `STORE_NAME` | `Partner Store` | Header, hero, and document title branding. |
| `STORE_TAGLINE` | *(see server default)* | Subtitle on home and footer. |
| `STORE_FULFILLMENT_MESSAGE` | *(optional)* | Footer trust line about Areza fulfillment. |
| `CHECKOUT_SUCCESS_PATH` | `/checkout-success.html` | Path Stripe returns to after payment (this app exposes full URLs to the API on checkout). |
| `CHECKOUT_CANCEL_PATH` | `/checkout-cancel.html` | Path when the buyer abandons Stripe Checkout. |
| `PORT` | `3000` | HTTP port for this demo server. |

See `.env.example` for a safe template.

The marketing site at [arezaportal.com](https://arezaportal.com) is not the Partner API host (`/api/partner/v1/*` there returns SPA HTML). Always set `AREZA_API_BASE_URL` to the origin Areza supplies with your key; a branded API subdomain may replace the default backend URL over time.

## Architecture

```
┌─────────────┐     /api/* JSON      ┌──────────────────┐   X-Areza-Partner-Key   ┌─────────────────────┐
│  Browser    │ ◄──────────────────► │ Express (demo)   │ ───────────────────────►│ Areza Partner API   │
│  HTML/JS    │   no secrets           │ server.js        │   HTTPS only            │ Partner API host    │
└─────────────┘                        └──────────────────┘                         └─────────────────────┘
       │                                         │
       │ localStorage cart                       │ dotenv: AREZA_PARTNER_API_KEY
       ▼                                         ▼
  partnerPrice from API                    BFF proxies catalog & orders
```

**Flow**

1. Catalog pages call **this** server’s `/api/catalog/products` (not Areza directly).
2. Cart persists in `localStorage`; line unit prices are `partnerPrice.amount` from the catalog payload.
3. Checkout `POST /api/orders` proxies to Areza with `unitRetailPrice` set to that same partner price per line, then redirects the browser to `order.checkoutUrl` (Stripe).
4. Orders page calls `/api/orders` for the developer linked to your key.
5. After Stripe payment (or cancel), the buyer lands on `checkout-success.html` or `checkout-cancel.html`; order status updates on Areza’s side and appears on **Orders**.

### Rebranding for your partner site

Clone the repo, set `STORE_NAME` and `STORE_TAGLINE` (and optionally `STORE_FULFILLMENT_MESSAGE`) in the app environment, deploy, and point your domain at the Node process. All catalog copy and images still come **only** from the Partner API — never hard-code product descriptions in HTML.

## Partner API endpoints used

| Demo route | Areza Partner API | Notes |
|------------|-------------------|--------|
| *(not proxied)* | `GET /openapi.json` | Fetch from `{AREZA_API_BASE_URL}/api/partner/v1/openapi.json` for schema reference (see env default). |
| `GET /api/catalog/products` | `GET /catalog/products` | Query: `page`, `limit`, `category`, `search`. |
| `GET /api/catalog/products/:slugOrId` | `GET /catalog/products/{slugOrId}` | Detail includes `variants[]` with packaging when applicable. |
| `POST /api/orders` | `POST /orders` | Forwards `Idempotency-Key` header; body: `items`, `customer`, `shippingAddress`, optional `externalRef`. |
| `GET /api/orders` | `GET /orders` | Paginated list for your developer account. |
| `GET /api/orders/:orderId` | `GET /orders/{orderId}` | Payment + shipment fields when available. |

Authentication (server → Areza): header `X-Areza-Partner-Key: arez_pk_…` or `Authorization: Bearer arez_pk_…`.

### Product identifiers

The public catalog does **not** expose internal warehouse SKUs (`arezaSku`). Sellable rows are addressed by **slug** or **Mongo id** — both are valid `slugOrId` values when creating orders. The UI labels these as “identifier” and shows packaging on variants.

### Pricing fields

- **`partnerPrice`** (catalog): your profile wholesale for the key’s MSRP assignment (`pricing:read`). This demo shows and submits that amount as the customer-facing unit price.
- **`unitRetailPrice`** (order item): what the end customer pays; must be ≥ profile wholesale.
- **`unitProfilePrice`** (order response): Areza’s wholesale snapshot per line.

## Adapting this for your own product

- **Catalog-only site**: Keep `GET` catalog routes; drop cart/checkout/orders UI but keep the same proxy pattern.
- **Existing e-commerce**: Replace `public/` with your framework; keep `lib/arezaClient.js` and proxy routes (or reimplement in your language).
- **Caching**: For production traffic, cache catalog responses in your backend; respect Partner API rate limits (`429` + `Retry-After`).
- **Checkout**: You may host your own UX but still must create orders via `POST /orders` and send buyers to Areza’s `checkoutUrl` unless you negotiate a different integration.

## Error handling in the demo

The UI maps common Partner API failures to actionable copy:

| HTTP | Meaning | Demo guidance |
|------|---------|---------------|
| 401 | Missing/invalid key | Fix `AREZA_PARTNER_API_KEY` on the server |
| 403 | Scope or approval | Add scopes in developer portal; orders need approved developer account |
| 429 | Rate limit | Back off until `X-RateLimit-Reset` |
| 409 | Out of stock | Pick another variant or restock window |
| 422 | Price validation | Set `unitRetailPrice` to at least profile wholesale |

## Demo admin (`/admin`)

Optional operator page for people running this repo — not part of the customer storefront.

1. Set `DEMO_ADMIN_PASSWORD` in `.env` (optional `DEMO_ADMIN_USER`, default `admin`; see `.env.example`) and restart the server.
2. Open `/admin` and sign in with that username and password (HTTP-only cookie session, 24h).
3. If `DEMO_ADMIN_PASSWORD` is **not** set, `/admin` loads but shows a clear “admin disabled” message; admin JSON APIs return `503`.

The admin dashboard shows:

- Partner API **base URL**, whether an API key is configured, and a **masked key prefix** only (never the full secret).
- A live **catalog probe** (HTTP status + latency).
- **Dashboard stats**: catalog product count, recent order count, and paid revenue on the current orders page.
- **Orders table** with status filter and links to the public order detail page.
- Catalog **sync status**, last check time, and sample product names.
- **Store settings** (effective `STORE_NAME` / checkout return paths from env).
- **Scope guidance** and links to [developers.arezaportal.com](https://developers.arezaportal.com) and your configured host’s `openapi.json`.

Unauthenticated calls to `GET /api/admin/dashboard` return `401`. Direct access to `/admin.html` is blocked; use `/admin`.

## Deploying (DigitalOcean App Platform)

This app is a single **Web Service** (no build command):

1. Connect this GitHub repo; branch `main`; **Run command** `npm start`.
2. **Build command**: `npm install` (or leave default install).
3. **HTTP port**: match `PORT` (DigitalOcean usually sets `PORT` automatically).
4. Set **encrypted** environment variables in the app dashboard:
   - `AREZA_PARTNER_API_KEY` (required)
   - `AREZA_API_BASE_URL` if not using the default
   - `DEMO_ADMIN_PASSWORD` if you want `/admin` in production
   - `STORE_NAME`, `STORE_TAGLINE`, etc. for branding
5. Do **not** expose the partner key in browser env or static files.

Health check path: `GET /api/health` (returns JSON). Static pages are served from `public/`.

## Security notes

- **API keys stay on the server** — the browser only talks to `/api/*` on this app.
- Do not commit `.env` (listed in `.gitignore`).
- This repo is intended to be **public**; use placeholder keys in docs and CI.
- Use HTTPS in production behind a reverse proxy; restrict admin surfaces on your real site.

## Project layout

```
server.js              # Express app + BFF routes
lib/arezaClient.js     # Server-side Partner API client
lib/adminSession.js    # Demo admin cookie session helpers
public/                # Static storefront (no bundler)
  admin.html           # Demo admin shell (served at GET /admin only)
  index.html           # Home: hero, categories, featured products
  catalog.html         # Shop grid: search, filters, sort, pagination
  product.html         # Detail + variants
  cart.html            # Cart with partner prices
  checkout.html        # Customer form → order + Stripe redirect
  checkout-success.html
  checkout-cancel.html
  orders.html          # List / detail + status timeline
  js/                  # ES modules (layout, store config, pages)
  css/styles.css
```

## License

MIT — see [LICENSE](LICENSE).

## Disclaimer

This is a **reference demo**, not production-hardened commerce software. Areza Medical provides fulfillment and payment rails subject to your partner agreement and developer portal approval.