export const CART_STORAGE_KEY = 'areza-partner-demo-cart';

export function formatMoney(amount, currency = 'USD') {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function roundMoney(amount) {
  return Math.round(Number(amount) * 100) / 100;
}

export function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

export const PRICE_ON_REQUEST = 'Price on request';

export function formatProductCount(count) {
  const n = Number(count);
  if (!Number.isFinite(n)) return '— products';
  if (n === 1) return '1 product';
  return `${n} products`;
}

export function productHref(product) {
  const slug = product?.slug || product?.id;
  return `/product?slug=${encodeURIComponent(slug || '')}`;
}

export function isOutOfStock(availability) {
  return Boolean(availability && availability.inStock === false);
}

export function hasPartnerPrice(entity) {
  const amount = entity?.partnerPrice?.amount;
  return Number.isFinite(Number(amount));
}

export function displayUnitPrice(entity) {
  if (!hasPartnerPrice(entity)) return PRICE_ON_REQUEST;
  const { amount, currency } = entity.partnerPrice;
  return formatMoney(amount, currency);
}

export function stripHtmlToParagraphs(html) {
  if (!html) return '';
  const text = String(html)
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (!paragraphs.length) return '';
  return paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
}

const NAV_ALIASES = {
  '/catalog.html': '/shop',
  '/catalog': '/shop',
  '/cart.html': '/cart',
  '/checkout.html': '/checkout',
  '/orders.html': '/orders',
  '/product.html': '/product',
};

export function setActiveNav() {
  let path = window.location.pathname.replace(/\/$/, '') || '/';
  path = NAV_ALIASES[path] || path;
  const shopPaths = new Set(['/shop', '/catalog', '/catalog.html']);
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const target = link.getAttribute('data-nav');
    let active = target === path;
    if (target === '/shop') active = shopPaths.has(path);
    link.classList.toggle('active', active);
  });
}

/**
 * @param {Response} response
 * @param {unknown} body
 */
export function apiErrorMessage(response, body) {
  const status = response.status;
  const error = body && typeof body === 'object' ? body.error : null;
  const requiredScope = body && typeof body === 'object' ? body.requiredScope : null;
  const retryAfter = body && typeof body === 'object' ? body.retryAfter : null;
  const guidance = body && typeof body === 'object' ? body.guidance : null;

  if (status === 401) {
    return {
      title: 'Invalid or missing Partner API key',
      body: error || 'The server could not authenticate with Areza.',
      hints: [
        'Set AREZA_PARTNER_API_KEY in your server .env (never in the browser).',
        'Keys start with arez_pk_ and are issued at developers.arezaportal.com.',
        'Revoked or mistyped keys return HTTP 401.',
      ],
    };
  }
  if (status === 403) {
    return {
      title: 'Insufficient API scope or account restriction',
      body: requiredScope
        ? `${error || 'Forbidden'} (required scope: ${requiredScope})`
        : error || 'Your key or developer account cannot perform this action.',
      hints: [
        'Catalog needs catalog:read; partner prices need pricing:read; stock needs inventory:read.',
        'Creating orders needs orders:write and an approved developer account.',
        'Listing orders needs orders:read and a key linked to your developer user.',
      ],
    };
  }
  if (status === 429) {
    return {
      title: 'Rate limit exceeded',
      body: error || 'Too many Partner API requests for this key.',
      hints: [
        retryAfter ? `Retry after about ${retryAfter} seconds.` : 'Wait until X-RateLimit-Reset before retrying.',
        'Cache catalog pages in your own backend for high-traffic storefronts.',
      ],
    };
  }
  if (status === 503 && guidance) {
    return {
      title: 'Demo server not configured',
      body: error,
      hints: [guidance],
    };
  }
  if (status === 502 && guidance) {
    return {
      title: 'Cannot reach the Partner API',
      body: error || 'Bad gateway from the demo proxy.',
      hints: [guidance],
    };
  }
  return {
    title: `Request failed (${status})`,
    body: error || 'Unexpected error from the demo API proxy.',
    hints: [],
  };
}

export function renderAlert(container, details, { retryLabel, onRetry } = {}) {
  if (!container || !details) return;
  const retryId = onRetry ? `err-retry-${Math.random().toString(36).slice(2, 8)}` : '';
  container.innerHTML = `
    <div class="alert error" role="alert">
      <h2>${escapeHtml(details.title)}</h2>
      <p>${escapeHtml(details.body || '')}</p>
      ${details.hints?.length ? `<ul>${details.hints.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>` : ''}
      ${onRetry ? `<p class="form-actions"><button type="button" class="secondary" id="${retryId}">${escapeHtml(retryLabel || 'Try again')}</button></p>` : ''}
    </div>
  `;
  if (onRetry) {
    document.getElementById(retryId)?.addEventListener('click', () => onRetry());
  }
}

export function skeletonProductGrid(count = 8) {
  return Array.from({ length: count }, () => `
    <article class="card skeleton-card" aria-hidden="true">
      <div class="skeleton skeleton-img"></div>
      <div class="card-body">
        <div class="skeleton skeleton-line w80"></div>
        <div class="skeleton skeleton-line w60"></div>
        <div class="skeleton skeleton-line w40"></div>
      </div>
    </article>
  `).join('');
}

export function sortProducts(products, sortKey) {
  const list = [...(products || [])];
  if (sortKey === 'price-asc') {
    list.sort((a, b) => (a.partnerPrice?.amount ?? Infinity) - (b.partnerPrice?.amount ?? Infinity));
  } else if (sortKey === 'price-desc') {
    list.sort((a, b) => (b.partnerPrice?.amount ?? -Infinity) - (a.partnerPrice?.amount ?? -Infinity));
  } else if (sortKey === 'name') {
    list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  }
  return list;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function packagingLabel(packaging) {
  if (!packaging || typeof packaging !== 'object') return '';
  const bits = [];
  if (packaging.packagingVariation) bits.push(packaging.packagingVariation);
  if (packaging.dressingsPerBox) bits.push(`${packaging.dressingsPerBox} per box`);
  if (packaging.boxesPerPack) bits.push(`${packaging.boxesPerPack} boxes/pack`);
  if (packaging.dressingsPerPack) bits.push(`${packaging.dressingsPerPack} dressings/pack`);
  return bits.join(' · ');
}

export function stockBadge(availability) {
  if (!availability || typeof availability.inStock !== 'boolean') {
    return '<span class="badge unknown">Stock N/A</span>';
  }
  if (availability.inStock) {
    return '<span class="badge in-stock">In stock</span>';
  }
  const restock = availability.expectedRestockAt
    ? ` · restock ${new Date(availability.expectedRestockAt).toLocaleDateString()}`
    : '';
  return `<span class="badge out-stock">Out of stock${escapeHtml(restock)}</span>`;
}