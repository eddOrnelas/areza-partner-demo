import { demoApi } from './api.js';
import { initLayout } from './layout.js';
import {
  escapeHtml,
  formatProductCount,
  getQueryParam,
  hasPartnerPrice,
  isOutOfStock,
  packagingLabel,
  PRICE_ON_REQUEST,
  productHref,
  renderAlert,
  skeletonProductGrid,
  sortProducts,
  stockBadge,
  displayUnitPrice,
} from './utils.js';
import { addToCart } from './cart.js';

const grid = document.querySelector('#product-grid');
const alerts = document.querySelector('#alerts');
const categorySelect = document.querySelector('#category-filter');
const searchInput = document.querySelector('#search-input');
const sortSelect = document.querySelector('#sort-select');
const paginationEl = document.querySelector('#pagination');

let currentPage = 1;
let lastPagination = null;

function renderCategoryOptions(categories) {
  if (!categorySelect) return;
  const current = categorySelect.value || getQueryParam('category') || '';
  categorySelect.innerHTML = '<option value="">All categories</option>'
    + (categories || [])
      .map((cat) => `<option value="${escapeHtml(cat.slug)}">${escapeHtml(cat.name || cat.slug)}</option>`)
      .join('');
  if (current) categorySelect.value = current;
}

async function loadCategoryFilter() {
  try {
    const data = await demoApi('/api/catalog/categories');
    renderCategoryOptions(data.categories || []);
  } catch {
    /* filled from product pages as fallback */
  }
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
  const href = productHref(product);
  const outOfStock = isOutOfStock(product.availability);
  const priceHtml = hasPartnerPrice(product)
    ? `<div class="price">${displayUnitPrice(product)}</div>`
    : `<p class="meta price-on-request">${PRICE_ON_REQUEST}</p>`;

  return `
    <article class="card">
      <a href="${href}" class="card-media-link">
        ${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" class="card-img" onerror="this.classList.add('img-fallback')">` : '<div class="img-placeholder" aria-hidden="true"></div>'}
      </a>
      <div class="card-body">
        <h3><a href="${href}">${escapeHtml(product.name)}</a></h3>
        <p class="meta">${escapeHtml(variantSummary(product))}</p>
        <div>${stockBadge(product.availability)}</div>
        <div class="price-row">${priceHtml}</div>
        <div class="card-actions">
          <a class="btn btn-small secondary" href="${href}">Details</a>
          <button type="button" class="btn btn-small" data-add="${escapeHtml(product.slug || product.id)}" ${outOfStock ? 'disabled title="Out of stock"' : ''}>Quick add</button>
        </div>
      </div>
    </article>
  `;
}

function renderPagination(pg, loadMore = false) {
  if (!paginationEl) return;
  const page = pg.page || 1;
  const totalPages = pg.totalPages || 1;
  const totalLabel = pg.total != null ? formatProductCount(pg.total) : '— products';
  const prev = page > 1 ? `<button type="button" class="secondary" data-page="${page - 1}">Previous</button>` : '';
  const next = page < totalPages ? `<button type="button" data-page="${page + 1}">Next</button>` : '';
  const loadMoreBtn = loadMore && page < totalPages
    ? `<button type="button" id="load-more" data-page="${page + 1}">Load more</button>`
    : '';

  paginationEl.innerHTML = `
    <div class="pagination-bar">
      ${prev}
      <span class="meta">Page ${page} of ${totalPages} (${totalLabel})</span>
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
    if (!categorySelect?.options?.length || categorySelect.options.length <= 1) {
      const fromProducts = new Map();
      (data.products || []).forEach((product) => {
        const cat = product.category || product.categories?.[0];
        if (cat?.slug) fromProducts.set(cat.slug, { slug: cat.slug, name: cat.name || cat.slug });
      });
      if (fromProducts.size) {
        renderCategoryOptions([...fromProducts.values()].sort((a, b) => a.name.localeCompare(b.name)));
      }
    }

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
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const detail = await demoApi(`/api/catalog/products/${encodeURIComponent(target.dataset.add)}`);
      const product = detail.product;
      const sellable = product.variants?.length === 1 ? product.variants[0] : product;
      if (isOutOfStock(sellable.availability || product.availability)) {
        renderAlert(alerts, { title: 'Out of stock', body: 'This item is not available to order right now.', hints: [] });
        btn.disabled = true;
        return;
      }
      if (!hasPartnerPrice(sellable)) {
        renderAlert(alerts, {
          title: 'Price on request',
          body: 'This item does not have a listed price yet. Contact us to order.',
          hints: [],
        });
        btn.disabled = false;
        return;
      }
      await addToCart(sellable, 1);
      btn.textContent = 'Added';
      setTimeout(() => { btn.textContent = 'Quick add'; btn.disabled = isOutOfStock(product.availability); }, 1200);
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

initLayout({ pageTitle: 'Shop' }).then(async () => {
  const note = document.querySelector('#catalog-note');
  if (note) note.textContent = 'Browse our catalog with live pricing and availability.';
  await loadCategoryFilter();
  loadPage(Number(getQueryParam('page')) || 1);
});