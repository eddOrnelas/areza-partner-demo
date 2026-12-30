import { demoApi, loadDemoConfig, applyMarkup } from './api.js';
import {
  escapeHtml,
  formatMoney,
  getQueryParam,
  packagingLabel,
  renderAlert,
  setActiveNav,
  stockBadge,
} from './utils.js';
import { addToCart } from './cart.js';

const grid = document.querySelector('#product-grid');
const alerts = document.querySelector('#alerts');
const categorySelect = document.querySelector('#category-filter');
const searchInput = document.querySelector('#search-input');
const paginationEl = document.querySelector('#pagination');
const markupNote = document.querySelector('#markup-note');

let cachedCategories = new Map();

function rememberCategories(products) {
  (products || []).forEach((product) => {
  const cat = product.category || (product.categories && product.categories[0]);
    if (cat?.slug) cachedCategories.set(cat.slug, cat.name || cat.slug);
  });
  if (!categorySelect) return;
  const current = categorySelect.value;
  categorySelect.innerHTML = '<option value="">All categories</option>'
    + [...cachedCategories.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([slug, name]) => `<option value="${escapeHtml(slug)}">${escapeHtml(name)}</option>`)
      .join('');
  if (current) categorySelect.value = current;
}

function variantSummary(product) {
  const variants = product.variants || [];
  if (!variants.length) return '';
  const labels = variants
    .map((v) => packagingLabel(v.packaging) || v.name)
    .filter(Boolean)
    .slice(0, 3);
  const suffix = variants.length > labels.length ? ` +${variants.length - labels.length} more` : '';
  return labels.length ? `${labels.join('; ')}${suffix}` : `${variants.length} variation(s)`;
}

function productCard(product, markupPercent) {
  const img = product.images?.[0] || '';
  const partner = product.partnerPrice;
  const retail = partner ? applyMarkup(partner.amount, markupPercent) : null;
  const href = `/product.html?slug=${encodeURIComponent(product.slug || product.id)}`;
  const identifier = product.slug || product.id;

  return `
    <article class="card">
      <a href="${href}"><img src="${escapeHtml(img)}" alt="" loading="lazy" onerror="this.style.display='none'"></a>
      <div class="card-body">
        <h3><a href="${href}">${escapeHtml(product.name)}</a></h3>
        <div class="meta">Identifier: <code>${escapeHtml(identifier)}</code></div>
        <div class="meta">${escapeHtml(variantSummary(product))}</div>
        <div>${stockBadge(product.availability)}</div>
        <div class="price-row">
          ${partner ? `<div>Partner: <strong>${formatMoney(partner.amount, partner.currency)}</strong></div>` : '<div class="meta">Partner price (pricing:read scope)</div>'}
          ${retail != null ? `<div>Your shopper price (+${markupPercent}%): <strong>${formatMoney(retail, partner.currency)}</strong></div>` : ''}
        </div>
        <button type="button" data-add="${escapeHtml(product.slug || product.id)}">Add main SKU to cart</button>
      </div>
    </article>
  `;
}

async function loadPage(page = 1) {
  if (!grid) return;
  grid.innerHTML = '<p class="meta">Loading catalog…</p>';
  alerts.innerHTML = '';

  const params = new URLSearchParams({ page: String(page), limit: '24' });
  const category = categorySelect?.value || getQueryParam('category') || '';
  const search = searchInput?.value?.trim() || getQueryParam('search') || '';
  if (category) params.set('category', category);
  if (search) params.set('search', search);

  try {
    const config = await loadDemoConfig();
    if (markupNote) {
      markupNote.textContent = `Transparent pricing: Areza partner wholesale + ${config.markupPercent}% markup to your customer (configurable via MARKUP_PERCENT).`;
    }

    const data = await demoApi(`/api/catalog/products?${params}`);
    rememberCategories(data.products);

    if (!data.products?.length) {
      grid.innerHTML = '<div class="empty-state">No products matched your filters.</div>';
    } else {
      grid.innerHTML = data.products.map((p) => productCard(p, config.markupPercent)).join('');
    }

    const pg = data.pagination || {};
    if (paginationEl) {
      const prev = pg.page > 1 ? `<button type="button" data-page="${pg.page - 1}">Previous</button>` : '';
      const next = pg.page < pg.totalPages ? `<button type="button" data-page="${pg.page + 1}">Next</button>` : '';
      paginationEl.innerHTML = `
        <div style="display:flex;gap:0.5rem;align-items:center;justify-content:center;margin:1rem 0;">
          ${prev}
          <span class="meta">Page ${pg.page || 1} of ${pg.totalPages || 1} (${pg.total ?? 0} products)</span>
          ${next}
        </div>`;
    }
  } catch (err) {
    grid.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Catalog error', body: err.message, hints: [] });
  }
}

grid?.addEventListener('click', async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.dataset.add) {
    try {
      const detail = await demoApi(`/api/catalog/products/${encodeURIComponent(target.dataset.add)}`);
      await addToCart(detail.product, 1);
      target.textContent = 'Added';
      setTimeout(() => { target.textContent = 'Add main SKU to cart'; }, 1200);
    } catch (err) {
      renderAlert(alerts, err.details || { title: 'Could not add', body: err.message, hints: [] });
    }
  }
});

paginationEl?.addEventListener('click', (event) => {
  const target = event.target;
  if (target instanceof HTMLElement && target.dataset.page) {
    loadPage(Number(target.dataset.page));
  }
});

document.querySelector('#search-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
  loadPage(1);
});

categorySelect?.addEventListener('change', () => loadPage(1));

setActiveNav();
loadPage(Number(getQueryParam('page')) || 1);