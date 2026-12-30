import { demoApi } from './api.js';
import { initLayout } from './layout.js';
import {
  escapeHtml,
  formatMoney,
  getQueryParam,
  packagingLabel,
  renderAlert,
  skeletonProductGrid,
  sortProducts,
  stockBadge,
} from './utils.js';
import { addToCart } from './cart.js';

const grid = document.querySelector('#product-grid');
const alerts = document.querySelector('#alerts');
const categorySelect = document.querySelector('#category-filter');
const searchInput = document.querySelector('#search-input');
const sortSelect = document.querySelector('#sort-select');
const paginationEl = document.querySelector('#pagination');

let cachedCategories = new Map();
let currentPage = 1;
let lastPagination = null;

function rememberCategories(products) {
  (products || []).forEach((product) => {
    const cat = product.category || (product.categories && product.categories[0]);
    if (cat?.slug) cachedCategories.set(cat.slug, cat.name || cat.slug);
  });
  if (!categorySelect) return;
  const current = categorySelect.value || getQueryParam('category') || '';
  categorySelect.innerHTML = '<option value="">All categories</option>'
    + [...cachedCategories.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([slug, name]) => `<option value="${escapeHtml(slug)}">${escapeHtml(name)}</option>`)
      .join('');
  if (current) categorySelect.value = current;
}

function variantSummary(product) {
  const variants = product.variants || [];
  if (!variants.length) {
    const pack = packagingLabel(product.packaging);
    return pack || '';
  }
  const labels = variants
    .map((v) => packagingLabel(v.packaging) || v.name)
    .filter(Boolean)
    .slice(0, 2);
  const suffix = variants.length > labels.length ? ` +${variants.length - labels.length} more` : '';
  return labels.length ? `${labels.join(' · ')}${suffix}` : `${variants.length} option(s)`;
}

function productCard(product) {
  const img = product.images?.[0] || '';
  const partner = product.partnerPrice;
  const href = `/product.html?slug=${encodeURIComponent(product.slug || product.id)}`;

  return `
    <article class="card">
      <a href="${href}" class="card-media-link">
        ${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" onerror="this.classList.add('img-fallback')">` : '<div class="img-placeholder"></div>'}
      </a>
      <div class="card-body">
        <h3><a href="${href}">${escapeHtml(product.name)}</a></h3>
        <p class="meta">${escapeHtml(variantSummary(product))}</p>
        <div>${stockBadge(product.availability)}</div>
        <div class="price-row">
          ${partner ? `<div class="price">${formatMoney(partner.amount, partner.currency)}</div>` : '<p class="meta">Price (pricing:read)</p>'}
        </div>
        <div class="card-actions">
          <a class="btn btn-small secondary" href="${href}">Details</a>
          <button type="button" class="btn btn-small" data-add="${escapeHtml(product.slug || product.id)}">Quick add</button>
        </div>
      </div>
    </article>
  `;
}

function renderPagination(pg, loadMore = false) {
  if (!paginationEl) return;
  const page = pg.page || 1;
  const totalPages = pg.totalPages || 1;
  const prev = page > 1 ? `<button type="button" class="secondary" data-page="${page - 1}">Previous</button>` : '';
  const next = page < totalPages ? `<button type="button" data-page="${page + 1}">Next</button>` : '';
  const loadMoreBtn = loadMore && page < totalPages
    ? `<button type="button" id="load-more" data-page="${page + 1}">Load more</button>`
  : '';

  paginationEl.innerHTML = `
    <div class="pagination-bar">
      ${prev}
      <span class="meta">Page ${page} of ${totalPages} (${pg.total ?? '—'} products)</span>
      ${next}
      ${loadMoreBtn}
    </div>`;
}

async function loadPage(page = 1, { append = false } = {}) {
  if (!grid) return;
  if (!append) {
    grid.innerHTML = skeletonProductGrid(8);
    alerts.innerHTML = '';
  }
  currentPage = page;

  const params = new URLSearchParams({ page: String(page), limit: '24' });
  const category = categorySelect?.value || getQueryParam('category') || '';
  const search = searchInput?.value?.trim() || getQueryParam('search') || '';
  const sort = sortSelect?.value || '';
  if (category) params.set('category', category);
  if (search) params.set('search', search);
  if (sort && !sort.includes('price') && sort !== 'name') params.set('sort', sort);

  try {
    const data = await demoApi(`/api/catalog/products?${params}`);
    rememberCategories(data.products);

    let products = data.products || [];
    if (sort) products = sortProducts(products, sort);

    if (!products.length && !append) {
      grid.innerHTML = '<div class="empty-state">No products matched your filters. <button type="button" class="secondary" id="clear-filters">Clear filters</button></div>';
    } else if (append) {
      grid.insertAdjacentHTML('beforeend', products.map((p) => productCard(p)).join(''));
    } else {
      grid.innerHTML = products.map((p) => productCard(p)).join('');
    }

    lastPagination = data.pagination || {};
    renderPagination(lastPagination, true);

    document.querySelector('#clear-filters')?.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      if (categorySelect) categorySelect.value = '';
      if (sortSelect) sortSelect.value = '';
      loadPage(1);
    });
  } catch (err) {
    if (!append) grid.innerHTML = '';
    renderAlert(alerts, err.details || { title: 'Catalog error', body: err.message, hints: [] }, {
      onRetry: () => loadPage(page, { append }),
    });
  }
}

grid?.addEventListener('click', async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.dataset.add) {
    const btn = target;
    btn.disabled = true;
    try {
      const detail = await demoApi(`/api/catalog/products/${encodeURIComponent(target.dataset.add)}`);
      const product = detail.product;
      const variant = product.variants?.length === 1 ? product.variants[0] : product;
      await addToCart(variant, 1);
      btn.textContent = 'Added';
      setTimeout(() => { btn.textContent = 'Quick add'; btn.disabled = false; }, 1200);
    } catch (err) {
      btn.disabled = false;
      renderAlert(alerts, err.details || { title: 'Could not add', body: err.message, hints: [] });
    }
  }
});

paginationEl?.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.dataset.page) return;
  const page = Number(target.dataset.page);
  if (target.id === 'load-more') loadPage(page, { append: true });
  else loadPage(page);
});

document.querySelector('#search-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
  loadPage(1);
});

categorySelect?.addEventListener('change', () => loadPage(1));
sortSelect?.addEventListener('change', () => loadPage(1));

const initialCategory = getQueryParam('category');
const initialSearch = getQueryParam('search');
if (initialCategory && categorySelect) categorySelect.value = initialCategory;
if (initialSearch && searchInput) searchInput.value = initialSearch;

initLayout({ pageTitle: 'Shop' }).then(() => {
  loadPage(Number(getQueryParam('page')) || 1);
});