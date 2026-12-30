require('dotenv').config();

const path = require('path');
const express = require('express');
const { createArezaClient } = require('./lib/arezaClient');
const {
  normalizeListResponse,
  normalizeDetailResponse,
  collectCategoriesFromProducts,
} = require('./lib/catalogNormalize');
const {
  clearAdminCookie,
  getAdminPassword,
  isAdminEnabled,
  isRequestAuthenticated,
  maskPartnerKey,
  setAdminCookie,
  verifyAdminCredentials,
} = require('./lib/adminSession');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const areza = createArezaClient();

app.use(express.json({ limit: '256kb' }));

const ADMIN_SCOPES = [
  { scope: 'catalog:read', usedFor: 'Product list and detail' },
  { scope: 'pricing:read', usedFor: 'partnerPrice on catalog' },
  { scope: 'inventory:read', usedFor: 'availability.inStock / expectedRestockAt' },
  { scope: 'orders:write', usedFor: 'POST /orders and Stripe checkoutUrl' },
  { scope: 'orders:read', usedFor: 'Orders list and detail pages' },
];

const DEVELOPER_PORTAL_URL = 'https://developers.arezaportal.com';

function storeConfigPayload() {
  return {
    storeName: String(process.env.STORE_NAME || 'Partner Store').trim() || 'Partner Store',
    storeTagline: String(process.env.STORE_TAGLINE || 'Curated catalog · Areza fulfills and ships').trim(),
    fulfillmentMessage: String(
      process.env.STORE_FULFILLMENT_MESSAGE
        || 'Payment and fulfillment are handled by Areza — your partner backend for catalog, orders, and Stripe checkout.',
    ).trim(),
    checkoutSuccessPath: process.env.CHECKOUT_SUCCESS_PATH || '/checkout-success.html',
    checkoutCancelPath: process.env.CHECKOUT_CANCEL_PATH || '/checkout-cancel.html',
  };
}

function adminUnauthorized(res) {
  return res.status(401).json({ success: false, error: 'Admin authentication required' });
}

function requireAdmin(req, res, next) {
  if (!isAdminEnabled()) {
    return res.status(503).json({
      success: false,
      error: 'Demo admin is disabled',
      guidance: 'Set DEMO_ADMIN_PASSWORD in the server environment and restart.',
    });
  }
  if (!isRequestAuthenticated(req)) {
    return adminUnauthorized(res);
  }
  return next();
}

const CLEAN_PAGE_ROUTES = {
  '/shop': 'catalog.html',
  '/catalog': 'catalog.html',
  '/cart': 'cart.html',
  '/checkout': 'checkout.html',
  '/product': 'product.html',
};

function redirectOrdersToAdmin(req, res) {
  const id = req.query.id || req.query.orderId;
  if (id) {
    return res.redirect(302, `/admin?orderId=${encodeURIComponent(String(id))}`);
  }
  return res.redirect(302, '/admin?tab=orders');
}

app.get(['/orders', '/orders.html'], redirectOrdersToAdmin);

Object.entries(CLEAN_PAGE_ROUTES).forEach(([route, file]) => {
  app.get(route, (_req, res) => {
    res.sendFile(path.join(__dirname, 'public', file));
  });
});

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/api/admin/session', (req, res) => {
  res.json({
    success: true,
    enabled: isAdminEnabled(),
    authenticated: isAdminEnabled() && isRequestAuthenticated(req),
  });
});

app.post('/api/admin/login', (req, res) => {
  if (!isAdminEnabled()) {
    return res.status(503).json({
      success: false,
      error: 'Demo admin is disabled',
      guidance: 'Set DEMO_ADMIN_PASSWORD in the server environment and restart.',
    });
  }
  const username = String(req.body?.username || '');
  const password = String(req.body?.password || '');
  if (!verifyAdminCredentials(username, password)) {
    return res.status(401).json({ success: false, error: 'Invalid admin credentials' });
  }
  setAdminCookie(res, getAdminPassword());
  return res.json({ success: true });
});

app.post('/api/admin/logout', (req, res) => {
  clearAdminCookie(res);
  return res.json({ success: true, authenticated: false });
});

app.get('/api/admin/dashboard', requireAdmin, async (_req, res) => {
  const keyMeta = maskPartnerKey(process.env.AREZA_PARTNER_API_KEY);
  let catalogTest = {
    success: false,
    httpStatus: null,
    latencyMs: null,
    error: null,
    guidance: null,
    message: null,
  };

  if (!areza.hasApiKey) {
    catalogTest.error = 'AREZA_PARTNER_API_KEY is not configured';
    catalogTest.guidance = 'Set the partner key in .env to probe the catalog.';
  } else {
    const started = Date.now();
    try {
      const upstream = await areza.listProducts({ page: 1, limit: 1 });
      catalogTest.latencyMs = Date.now() - started;
      catalogTest.httpStatus = upstream.status;
      catalogTest.success = upstream.ok;
      if (upstream.ok) {
        catalogTest.message = 'GET /catalog/products responded successfully.';
      } else {
        catalogTest.error = upstream.data?.error || 'Catalog request failed';
        catalogTest.guidance = upstream.data?.guidance || 'Check API key scopes and developer approval.';
      }
    } catch (err) {
      catalogTest.latencyMs = Date.now() - started;
      catalogTest.error = 'Could not reach Areza API';
      catalogTest.guidance = err.message;
    }
  }

  let catalog = { total: null, sample: [], syncStatus: 'unknown', lastCheckedAt: new Date().toISOString() };
  let orders = { items: [], totalCount: null, revenue: null, currency: 'USD' };

  if (areza.hasApiKey) {
    try {
      const list = await areza.listProducts({ page: 1, limit: 5 });
      if (list.ok && list.data) {
        const products = list.data.products || list.data.items || [];
        catalog.total = list.data.total ?? list.data.pagination?.total ?? products.length;
        catalog.sample = products.slice(0, 5).map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          inStock: p.availability?.inStock,
        }));
        catalog.syncStatus = catalogTest.success ? 'live' : 'error';
      } else {
        catalog.syncStatus = 'error';
      }
    } catch {
      catalog.syncStatus = 'error';
    }
    try {
      const orderList = await areza.listOrders({ page: 1, limit: 50 });
      if (orderList.ok && orderList.data?.orders) {
        orders.items = orderList.data.orders;
        orders.totalCount = orderList.data.pagination?.total ?? orderList.data.orders.length;
        let revenue = 0;
        let currency = 'USD';
        orderList.data.orders.forEach((o) => {
          if (o.paymentStatus === 'paid' && Number.isFinite(Number(o.subtotal))) {
            revenue += Number(o.subtotal);
            currency = o.currency || currency;
          }
        });
        orders.revenue = Math.round(revenue * 100) / 100;
        orders.currency = currency;
      }
    } catch {
      /* dashboard degrades gracefully */
    }
  }

  const store = storeConfigPayload();

  const openApiJson = `${areza.baseUrl}/openapi.json`;

  return res.json({
    success: true,
    connection: {
      apiBase: areza.baseUrl,
      key: keyMeta,
      catalogTest,
    },
    catalog,
    orders,
    scopes: ADMIN_SCOPES,
    links: {
      developerPortal: DEVELOPER_PORTAL_URL,
      openApiJson,
    },
    store,
  });
});

/**
 * Map Areza API failures to a consistent BFF envelope for the demo UI.
 */
function proxyResponse(res, upstream, options = {}) {
  let payload = upstream.data || { success: false, error: 'Empty response from Areza API' };
  if (options.normalize === 'list' && upstream.ok) {
    payload = normalizeListResponse(payload);
  } else if (options.normalize === 'detail' && upstream.ok) {
    payload = normalizeDetailResponse(payload);
  }
  if (upstream.rateLimit.limit) {
    res.set({
      'X-RateLimit-Limit': upstream.rateLimit.limit,
      'X-RateLimit-Remaining': upstream.rateLimit.remaining || '0',
      'X-RateLimit-Reset': upstream.rateLimit.reset || '',
    });
  }
  return res.status(upstream.status).json({
    ...payload,
    _demo: {
      upstreamStatus: upstream.status,
      apiBase: areza.baseUrl,
    },
  });
}

function configurationError(res) {
  return res.status(503).json({
    success: false,
    error: 'Server is not configured with AREZA_PARTNER_API_KEY',
    guidance:
      'Copy .env.example to .env and set AREZA_PARTNER_API_KEY from developers.arezaportal.com after approval.',
  });
}

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    hasApiKey: areza.hasApiKey,
    apiBase: areza.baseUrl,
  });
});

app.get('/api/config', (req, res) => {
  const store = storeConfigPayload();
  const origin = `${req.protocol}://${req.get('host')}`;
  res.json({
    success: true,
    apiBase: areza.baseUrl,
    hasApiKey: areza.hasApiKey,
    ...store,
    checkoutSuccessUrl: `${origin}${store.checkoutSuccessPath}`,
    checkoutCancelUrl: `${origin}${store.checkoutCancelPath}`,
  });
});

app.get('/api/catalog/products', async (req, res) => {
  if (!areza.hasApiKey) return configurationError(res);
  try {
    const upstream = await areza.listProducts({
      page: req.query.page,
      limit: req.query.limit,
      category: req.query.category,
      search: req.query.search,
      sort: req.query.sort,
    });
    return proxyResponse(res, upstream, { normalize: 'list' });
  } catch (err) {
    console.error('[demo] catalog list failed:', err.message);
    return res.status(502).json({ success: false, error: 'Could not reach Areza API', guidance: 'Check AREZA_API_BASE_URL and network connectivity.' });
  }
});

app.get('/api/catalog/categories', async (_req, res) => {
  if (!areza.hasApiKey) return configurationError(res);
  const categoryMap = new Map();
  try {
    let page = 1;
    let totalPages = 1;
    const maxPages = 25;
    while (page <= totalPages && page <= maxPages) {
      const upstream = await areza.listProducts({ page, limit: 100 });
      if (!upstream.ok) {
        return proxyResponse(res, upstream, { normalize: 'list' });
      }
      const payload = normalizeListResponse(upstream.data || {});
      const products = payload.products || [];
      collectCategoriesFromProducts(products).forEach((cat, slug) => {
        categoryMap.set(slug, cat);
      });
      const pg = payload.pagination || {};
      totalPages = Number(pg.totalPages) || 1;
      if (!products.length) break;
      page += 1;
    }
    const categories = [...categoryMap.values()].sort((a, b) => a.name.localeCompare(b.name));
    return res.json({ success: true, categories });
  } catch (err) {
    console.error('[demo] categories failed:', err.message);
    return res.status(502).json({ success: false, error: 'Could not reach Areza API' });
  }
});

app.get('/api/catalog/products/:slugOrId', async (req, res) => {
  if (!areza.hasApiKey) return configurationError(res);
  try {
    const upstream = await areza.getProduct(req.params.slugOrId);
    return proxyResponse(res, upstream, { normalize: 'detail' });
  } catch (err) {
    console.error('[demo] catalog detail failed:', err.message);
    return res.status(502).json({ success: false, error: 'Could not reach Areza API' });
  }
});

app.post('/api/orders', async (req, res) => {
  if (!areza.hasApiKey) return configurationError(res);
  const idempotencyKey = String(req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || '').trim() || undefined;
  try {
    const upstream = await areza.createOrder(req.body || {}, idempotencyKey);
    return proxyResponse(res, upstream);
  } catch (err) {
    console.error('[demo] create order failed:', err.message);
    return res.status(502).json({ success: false, error: 'Could not reach Areza API' });
  }
});

app.get('/api/orders', async (req, res) => {
  if (!areza.hasApiKey) return configurationError(res);
  try {
    const upstream = await areza.listOrders({ page: req.query.page, limit: req.query.limit });
    return proxyResponse(res, upstream);
  } catch (err) {
    console.error('[demo] list orders failed:', err.message);
    return res.status(502).json({ success: false, error: 'Could not reach Areza API' });
  }
});

app.get('/api/orders/:orderId', async (req, res) => {
  if (!areza.hasApiKey) return configurationError(res);
  try {
    const upstream = await areza.getOrder(req.params.orderId);
    return proxyResponse(res, upstream);
  } catch (err) {
    console.error('[demo] get order failed:', err.message);
    return res.status(502).json({ success: false, error: 'Could not reach Areza API' });
  }
});

app.use((req, res, next) => {
  if (req.path === '/admin.html') {
    return res.status(404).json({ success: false, error: 'Not found' });
  }
  return next();
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('*', (req, res, next) => {
  if (req.method !== 'GET') return next();
  if (req.path.startsWith('/api/')) return next();
  if (req.path.includes('.')) return next();
  return res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

app.listen(PORT, () => {
  console.log(`Areza Partner Demo listening on http://localhost:${PORT}`);
  console.log(`Partner API base: ${areza.baseUrl}`);
  if (!areza.hasApiKey) {
    console.warn('Warning: AREZA_PARTNER_API_KEY is missing — catalog calls will return configuration errors.');
  }
});