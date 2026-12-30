import { demoApi } from './api.js';
import { initLayout } from './layout.js';
import {
  escapeHtml,
  formatProductCount,
  getQueryParam,
  hasPartnerPrice,
  isOutOfStock,
  renderAlert,
  skeletonProductGrid,
  sortProducts,
} from './utils.js';
import { renderProductCard } from './product-cards.js';
import { addToCart } from './cart.js';
import { initImageFadeIn, renderBreadcrumbs, setButtonLoading } from './ui.js';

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

function mountBreadcrumbs() {
  const intro = document.querySelector('.page-intro');
  if (!intro || intro.querySelector('.breadcrumb')) return;
  const cat = getQueryParam('category');
  const crumbs = [{ label: 'Home', href: '/' }, { label: 'Shop', href: '/shop' }];
  if (cat) crumbs.push({ label: cat });
  intro.insertAdjacentHTML('afterbegin', renderBreadcrumbs(crumbs));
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
      grid.insertAdjacentHTML('beforeend', products.map((p) => renderProductCard(p, { quickAdd: true })).join(''));
    } else {
      grid.innerHTML = products.map((p) => renderProductCard(p, { quickAdd: true })).join('');
    }

    initImageFadeIn(grid);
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
    setButtonLoading(btn, true, 'Adding…');
    try {
      const detail = await demoApi(`/api/catalog/products/${encodeURIComponent(target.dataset.add)}`);
      const product = detail.product;
      const sellable = product.variants?.length === 1 ? product.variants[0] : product;
      if (isOutOfStock(sellable.availability || product.availability)) {
        renderAlert(alerts, { title: 'Out of stock', body: 'This item is not available to order right now.', hints: [] });
        setButtonLoading(btn, false);
        btn.disabled = true;
        return;
      }
      if (!hasPartnerPrice(sellable)) {
        renderAlert(alerts, {
          title: 'Price on request',
          body: 'This item does not have a listed price yet. Contact us to order.',
          hints: [],
        });
        setButtonLoading(btn, false);
        return;
      }
      await addToCart(sellable, 1);
      setButtonLoading(btn, false);
      btn.textContent = 'Added';
      setTimeout(() => { btn.textContent = 'Quick add'; btn.disabled = isOutOfStock(product.availability); }, 1200);
    } catch (err) {
      setButtonLoading(btn, false);
      renderAlert(alerts, err.details || { title: 'Could not add', body: err.message, hints: [] });
    }
  }
});

paginationEl?.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.dataset.page) return;
  const page = Number(target.dataset.page);
  if (target instanceof HTMLButtonElement && target.id === 'load-more') {
    setButtonLoading(target, true, 'Loading…');
    loadPage(page, { append: true }).finally(() => setButtonLoading(target, false));
    return;
  }
  loadPage(page);
});

document.querySelector('#search-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
  const submitBtn = event.target.querySelector('button[type="submit"]');
  if (submitBtn instanceof HTMLButtonElement) setButtonLoading(submitBtn, true, 'Searching…');
  loadPage(1).finally(() => {
    if (submitBtn instanceof HTMLButtonElement) setButtonLoading(submitBtn, false);
  });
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
  mountBreadcrumbs();
  await loadCategoryFilter();
  loadPage(Number(getQueryParam('page')) || 1);
});