require('dotenv').config();

const path = require('path');
const express = require('express');
const { createArezaClient } = require('./lib/arezaClient');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MARKUP_PERCENT = Math.max(0, Number(process.env.MARKUP_PERCENT ?? 10) || 10);

const areza = createArezaClient();

app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public')));

/**
 * Map Areza API failures to a consistent BFF envelope for the demo UI.
 */
function proxyResponse(res, upstream) {
  const payload = upstream.data || { success: false, error: 'Empty response from Areza API' };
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
    markupPercent: MARKUP_PERCENT,
    hasApiKey: areza.hasApiKey,
    apiBase: areza.baseUrl,
  });
});

app.get('/api/config', (_req, res) => {
  res.json({
    success: true,
    markupPercent: MARKUP_PERCENT,
    apiBase: areza.baseUrl,
    hasApiKey: areza.hasApiKey,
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
    });
    return proxyResponse(res, upstream);
  } catch (err) {
    console.error('[demo] catalog list failed:', err.message);
    return res.status(502).json({ success: false, error: 'Could not reach Areza API', guidance: 'Check AREZA_API_BASE_URL and network connectivity.' });
  }
});

app.get('/api/catalog/products/:slugOrId', async (req, res) => {
  if (!areza.hasApiKey) return configurationError(res);
  try {
    const upstream = await areza.getProduct(req.params.slugOrId);
    return proxyResponse(res, upstream);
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

app.listen(PORT, () => {
  console.log(`Areza Partner Demo listening on http://localhost:${PORT}`);
  console.log(`Partner API base: ${areza.baseUrl}`);
  console.log(`Markup shown to shoppers: ${MARKUP_PERCENT}%`);
  if (!areza.hasApiKey) {
    console.warn('Warning: AREZA_PARTNER_API_KEY is missing — catalog calls will return configuration errors.');
  }
});