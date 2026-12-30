/**
 * Server-side HTTP client for the Areza Partner API.
 * Never import this module from browser code.
 */

const DEFAULT_BASE = 'https://areza-backend-sscgh.ondigitalocean.app';

function normalizeBaseUrl(raw) {
  const trimmed = String(raw || DEFAULT_BASE).trim().replace(/\/$/, '');
  if (trimmed.endsWith('/api/partner/v1')) return trimmed;
  return `${trimmed}/api/partner/v1`;
}

function createArezaClient(options = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl || process.env.AREZA_API_BASE_URL);
  const apiKey = String(options.apiKey || process.env.AREZA_PARTNER_API_KEY || '').trim();

  /**
   * @param {string} path - e.g. /catalog/products
   * @param {RequestInit & { query?: Record<string, string|number|undefined> }} init
   */
  async function request(path, init = {}) {
    const url = new URL(`${baseUrl}${path.startsWith('/') ? path : `/${path}`}`);
    if (init.query) {
      Object.entries(init.query).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim() !== '') {
          url.searchParams.set(key, String(value));
        }
      });
    }

    const headers = {
      Accept: 'application/json',
      'X-Areza-Partner-Key': apiKey,
      ...(init.headers || {}),
    };

    if (init.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(url.toString(), {
      method: init.method || 'GET',
      headers,
      body: init.body,
    });

    const text = await response.text();
    const rateLimit = {
      limit: response.headers.get('x-ratelimit-limit'),
      remaining: response.headers.get('x-ratelimit-remaining'),
      reset: response.headers.get('x-ratelimit-reset'),
    };

    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        return {
          ok: false,
          status: 502,
          data: {
            success: false,
            error: 'Areza API returned a non-JSON response',
            guidance:
              'Verify AREZA_API_BASE_URL serves the Partner API at /api/partner/v1 (try GET /api/partner/v1/openapi.json). A single-page-app HTML response usually means the API path is not deployed on that host yet.',
          },
          rateLimit,
        };
      }
    }

    return {
      ok: response.ok,
      status: response.status,
      data,
      rateLimit,
    };
  }

  return {
    baseUrl,
    hasApiKey: Boolean(apiKey),
    request,
    listProducts: (query) => request('/catalog/products', { query }),
    getProduct: (slugOrId) => request(`/catalog/products/${encodeURIComponent(slugOrId)}`),
    createOrder: (body, idempotencyKey) => request('/orders', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
    listOrders: (query) => request('/orders', { query }),
    getOrder: (orderId) => request(`/orders/${encodeURIComponent(orderId)}`),
  };
}

module.exports = {
  createArezaClient,
  normalizeBaseUrl,
};